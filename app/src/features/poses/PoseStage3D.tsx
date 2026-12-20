import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Pose, PoseDisplayMode, PoseView } from './catalog';
import {
  applyFigurePose,
  collectBoneIndex,
  getRigSceneSpec,
  presetCameraAngles,
  solveTwoBoneIK,
  type BoneMap,
  type BoneShortName,
  type IKTargetSpec,
  type RigSceneSpec,
} from './poseRig';

export interface PoseStage3DHandle {
  exportPng: (mirror: boolean) => Promise<Blob | null>;
  resetCamera: () => void;
}

export type PoseGizmoMode = 'off' | 'drag' | 'rotate';

export interface PoseStage3DProps {
  pose?: Pose;
  customSpec?: RigSceneSpec;
  view: PoseView;
  mode: PoseDisplayMode;
  mirror: boolean;
  showGrid: boolean;
  extraBones?: BoneMap;
  extraYaw?: number;
  activeFigureIndex?: number;
  preserveCamera?: boolean;
  enableDragIK?: boolean;
  gizmoMode?: PoseGizmoMode;
  onLimbIKChange?: (figureIndex: number, ik: IKTargetSpec) => void;
  onBoneChange?: (figureIndex: number, bone: BoneShortName, degs: [number, number, number]) => void;
  onPositionChange?: (figureIndex: number, pos: [number, number, number], disableAutoGround: boolean) => void;
  onYawChange?: (figureIndex: number, yaw: number) => void;
}

type LimbId = IKTargetSpec['limb'];
type DragHandleId = LimbId | 'head' | 'chest' | 'hips' | 'yawRing';

const ROTATE_JOINT_BONES: BoneShortName[] = [
  'Hips',
  'Spine',
  'Spine1',
  'Neck',
  'Head',
  'LeftArm',
  'LeftForeArm',
  'RightArm',
  'RightForeArm',
  'LeftUpLeg',
  'LeftLeg',
  'RightUpLeg',
  'RightLeg',
];

const DRAG_LIMB_DEFS: {
  limb: LimbId;
  chain: [BoneShortName, BoneShortName, BoneShortName];
  poleLocal: [number, number, number];
}[] = [
  { limb: 'leftArm', chain: ['LeftArm', 'LeftForeArm', 'LeftHand'], poleLocal: [0.35, -0.04, -0.22] },
  { limb: 'rightArm', chain: ['RightArm', 'RightForeArm', 'RightHand'], poleLocal: [-0.35, -0.04, -0.22] },
  { limb: 'leftLeg', chain: ['LeftUpLeg', 'LeftLeg', 'LeftFoot'], poleLocal: [0.10, 0.0, 0.45] },
  { limb: 'rightLeg', chain: ['RightUpLeg', 'RightLeg', 'RightFoot'], poleLocal: [-0.10, 0.0, 0.45] },
];

const BODY_HANDLE_DEFS: { id: 'head' | 'chest' | 'hips'; bone: BoneShortName; color: number; hoverColor: number; dragColor: number; yOffset: number }[] = [
  { id: 'head', bone: 'Head', color: 0xd97706, hoverColor: 0xf59e0b, dragColor: 0xfbbf24, yOffset: 0.12 },
  { id: 'chest', bone: 'Spine1', color: 0xd97706, hoverColor: 0xf59e0b, dragColor: 0xfbbf24, yOffset: 0.04 },
  { id: 'hips', bone: 'Hips', color: 0x6366f1, hoverColor: 0x818cf8, dragColor: 0xa5b4fc, yOffset: 0 },
];

let cachedGltfPromise: Promise<GLTF> | null = null;
function loadMannequin(): Promise<GLTF> {
  if (!cachedGltfPromise) {
    const loader = new GLTFLoader();
    cachedGltfPromise = loader.loadAsync('/models/mannequin.glb');
  }
  return cachedGltfPromise;
}

// Subtle procedural plaster/clay micro-grain texture (zero external image files)
let cachedGrainTexture: THREE.CanvasTexture | null = null;
function getClayGrainTexture(): THREE.CanvasTexture {
  if (cachedGrainTexture) return cachedGrainTexture;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let seed = 1337;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const v = 118 + ((seed % 21) - 10);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  cachedGrainTexture = tex;
  return tex;
}

// Custom full-range linear ControlNet Depth Material
function createDepthShaderMaterial(nearUniform: { value: number }, farUniform: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uNearDepth: nearUniform,
      uFarDepth: farUniform,
    },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      varying float vViewDepth;
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        vViewDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uNearDepth;
      uniform float uFarDepth;
      varying float vViewDepth;
      void main() {
        float span = max(0.15, uFarDepth - uNearDepth);
        float t = clamp((uFarDepth - vViewDepth) / span, 0.0, 1.0);
        float g = mix(0.16, 0.98, pow(t, 0.92));
        gl_FragColor = vec4(vec3(g), 1.0);
      }
    `,
  });
}

// Original 3D-derived technical line-art shader (Fresnel rim ink + subtle crease tone)
function createLineArtMaterial(personIndex: number): THREE.ShaderMaterial {
  const paper = personIndex === 0 ? new THREE.Color(0xfcfbf9) : new THREE.Color(0xf1efe9);
  const ink = personIndex === 0 ? new THREE.Color(0x1b1a17) : new THREE.Color(0x3a3731);
  return new THREE.ShaderMaterial({
    uniforms: {
      uPaper: { value: paper },
      uInk: { value: ink },
      uLightDir: { value: new THREE.Vector3(-0.45, 0.72, 0.55).normalize() },
    },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        vNormalView = normalize(normalMatrix * objectNormal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uPaper;
      uniform vec3 uInk;
      uniform vec3 uLightDir;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewDir);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        float ndl = dot(n, uLightDir);
        // Clean silhouette outline via view-angle threshold
        float outline = 1.0 - smoothstep(0.24, 0.36, ndv);
        // Subtle architectural shading band for muscle volume
        float shade = smoothstep(-0.15, 0.25, ndl);
        vec3 base = mix(uPaper * 0.91, uPaper, shade);
        vec3 col = mix(base, uInk, outline);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

const CLAY_PALETTE = [0xdfd8cc, 0xcac4b9, 0xd7cfc1, 0xc1bbb1];
const SILHOUETTE_PALETTE = [0x1a1917, 0x57534e, 0x3b3834, 0x736e68];

function makeMaterial(
  mode: PoseDisplayMode,
  personIndex: number,
  depthNear: { value: number },
  depthFar: { value: number },
  highlightActive = false,
): THREE.Material {
  if (mode === 'depth') return createDepthShaderMaterial(depthNear, depthFar);
  if (mode === 'normal') return new THREE.MeshNormalMaterial();
  if (mode === 'line') return createLineArtMaterial(personIndex);
  if (mode === 'silhouette') {
    return new THREE.MeshBasicMaterial({
      color: SILHOUETTE_PALETTE[personIndex % SILHOUETTE_PALETTE.length],
    });
  }
  // Original Matte Warm-Ivory Clay Sculpture Maquette with procedural micro-grain
  return new THREE.MeshStandardMaterial({
    color: CLAY_PALETTE[personIndex % CLAY_PALETTE.length],
    emissive: highlightActive ? 0x0f766e : 0x000000,
    emissiveIntensity: highlightActive ? 0.08 : 0,
    roughness: 0.86,
    metalness: 0.02,
    bumpMap: getClayGrainTexture(),
    bumpScale: 0.0028,
    envMapIntensity: 0.28,
  });
}

// Standard ControlNet OpenPose COCO-18 limb definitions & official colors
const OPENPOSE_LIMBS: [string, string, string][] = [
  ['Head', 'Neck', '#ff0055'],
  ['Neck', 'RightShoulder', '#ff5500'],
  ['RightShoulder', 'RightArm', '#ffaa00'],
  ['RightArm', 'RightForeArm', '#ffff00'],
  ['RightForeArm', 'RightHand', '#aaff00'],
  ['Neck', 'LeftShoulder', '#55ff00'],
  ['LeftShoulder', 'LeftArm', '#00ff00'],
  ['LeftArm', 'LeftForeArm', '#00ff55'],
  ['LeftForeArm', 'LeftHand', '#00ffaa'],
  ['Neck', 'RightUpLeg', '#00ffff'],
  ['RightUpLeg', 'RightLeg', '#00aaff'],
  ['RightLeg', 'RightFoot', '#0055ff'],
  ['Neck', 'LeftUpLeg', '#0000ff'],
  ['LeftUpLeg', 'LeftLeg', '#5500ff'],
  ['LeftLeg', 'LeftFoot', '#aa00ff'],
];

const OPENPOSE_JOINTS = [
  'Head',
  'Neck',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
];

function drawOpenPoseOverlay(
  canvas: HTMLCanvasElement,
  figures: THREE.Object3D[],
  camera: THREE.PerspectiveCamera,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  const v = new THREE.Vector3();
  const projectJoint = (obj: THREE.Object3D | undefined): [number, number] | null => {
    if (!obj) return null;
    obj.getWorldPosition(v);
    v.project(camera);
    if (v.z > 1) return null;
    return [(v.x * 0.5 + 0.5) * width, (-v.y * 0.5 + 0.5) * height];
  };

  for (const fig of figures) {
    fig.updateMatrixWorld(true);
    const bones = collectBoneIndex(fig);
    const pts = new Map<string, [number, number]>();
    for (const key of ['Head', 'Neck', 'LeftShoulder', 'RightShoulder', ...OPENPOSE_JOINTS]) {
      const p = projectJoint(bones.get(key));
      if (p) pts.set(key, p);
    }

    const lineW = Math.max(4, Math.round(width * 0.009));
    ctx.lineCap = 'round';
    ctx.lineWidth = lineW;
    for (const [a, b, color] of OPENPOSE_LIMBS) {
      const pA = pts.get(a);
      const pB = pts.get(b);
      if (!pA || !pB) continue;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(pB[0], pB[1]);
      ctx.stroke();
    }

    const dotR = Math.max(4.5, width * 0.0085);
    for (const key of OPENPOSE_JOINTS) {
      const p = pts.get(key);
      if (!p) continue;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p[0], p[1], dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

const PoseStage3D = forwardRef<PoseStage3DHandle, PoseStage3DProps>(function PoseStage3D(
  {
    pose,
    customSpec,
    view,
    mode,
    mirror,
    showGrid,
    extraBones,
    extraYaw = 0,
    activeFigureIndex,
    preserveCamera = false,
    enableDragIK = false,
    gizmoMode,
    onLimbIKChange,
    onBoneChange,
    onPositionChange,
    onYawChange,
  },
  ref,
) {
  const effectiveGizmoMode: PoseGizmoMode = gizmoMode ?? (enableDragIK ? 'drag' : 'off');
  const containerRef = useRef<HTMLDivElement>(null);
  const openposeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformControlsRef = useRef<TransformControls | null>(null);
  const stageGroupRef = useRef<THREE.Group | null>(null);
  const handlesGroupRef = useRef<THREE.Group | null>(null);
  const jointDotsGroupRef = useRef<THREE.Group | null>(null);
  const handleMeshesRef = useRef<Map<DragHandleId, THREE.Mesh>>(new Map());
  const selectedRotateBoneRef = useRef<BoneShortName>('Spine1');
  const figuresRef = useRef<THREE.Object3D[]>([]);
  const shadowFloorRef = useRef<THREE.Mesh | null>(null);
  const modeRef = useRef<PoseDisplayMode>(mode);
  const mirrorRef = useRef(mirror);
  const gizmoModeRef = useRef<PoseGizmoMode>(effectiveGizmoMode);
  const activeFigureIndexRef = useRef(activeFigureIndex ?? 0);
  const onLimbIKChangeRef = useRef(onLimbIKChange);
  const onBoneChangeRef = useRef(onBoneChange);
  const onPositionChangeRef = useRef(onPositionChange);
  const onYawChangeRef = useRef(onYawChange);
  const depthNearRef = useRef({ value: 1.5 });
  const depthFarRef = useRef({ value: 4.5 });
  const hasPositionedRef = useRef(false);
  const lastViewRef = useRef<PoseView>(view);
  const specRef = useRef<RigSceneSpec>(
    customSpec ?? (pose ? getRigSceneSpec(pose) : { figures: [{}], cameraTargetY: 0.92, cameraDist: 3.75 }),
  );

  useEffect(() => {
    modeRef.current = mode;
    mirrorRef.current = mirror;
    gizmoModeRef.current = effectiveGizmoMode;
    activeFigureIndexRef.current = activeFigureIndex ?? 0;
    onLimbIKChangeRef.current = onLimbIKChange;
    onBoneChangeRef.current = onBoneChange;
    onPositionChangeRef.current = onPositionChange;
    onYawChangeRef.current = onYawChange;

    const tc = transformControlsRef.current;
    if (tc) {
      if (effectiveGizmoMode === 'rotate' && mode !== 'openpose') {
        const fig = figuresRef.current[activeFigureIndex ?? 0] ?? figuresRef.current[0];
        if (fig) {
          const bone = collectBoneIndex(fig).get(selectedRotateBoneRef.current);
          if (bone) tc.attach(bone);
        }
      } else {
        tc.detach();
      }
    }
  }, [mode, mirror, effectiveGizmoMode, activeFigureIndex, onLimbIKChange, onBoneChange, onPositionChange, onYawChange]);

  const updateDepthRange = () => {
    const camera = cameraRef.current;
    const figures = figuresRef.current;
    if (!camera || figures.length === 0) return;
    camera.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const fig of figures) {
      box.expandByObject(fig);
    }
    if (box.isEmpty()) return;
    const corners = [
      new THREE.Vector3(box.min.x, box.min.y, box.min.z),
      new THREE.Vector3(box.min.x, box.min.y, box.max.z),
      new THREE.Vector3(box.min.x, box.max.y, box.min.z),
      new THREE.Vector3(box.min.x, box.max.y, box.max.z),
      new THREE.Vector3(box.max.x, box.min.y, box.min.z),
      new THREE.Vector3(box.max.x, box.min.y, box.max.z),
      new THREE.Vector3(box.max.x, box.max.y, box.min.z),
      new THREE.Vector3(box.max.x, box.max.y, box.max.z),
    ];
    let minD = Infinity;
    let maxD = -Infinity;
    for (const c of corners) {
      c.applyMatrix4(camera.matrixWorldInverse);
      const d = -c.z;
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }
    depthNearRef.current.value = Math.max(0.2, minD - 0.08);
    depthFarRef.current.value = Math.max(minD + 0.4, maxD + 0.12);
  };

  const positionCamera = (nextView: PoseView, targetY: number, dist: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const { azimuth, polar } = presetCameraAngles[nextView];
    const x = dist * Math.sin(polar) * Math.sin(azimuth);
    const y = targetY + dist * Math.cos(polar);
    const z = dist * Math.sin(polar) * Math.cos(azimuth);
    camera.position.set(x, Math.max(0.18, y), z);
    controls.target.set(0, targetY, 0);
    controls.update();
    updateDepthRange();
  };

  useImperativeHandle(ref, () => ({
    resetCamera: () => {
      const s = specRef.current;
      positionCamera(view, s.cameraTargetY, s.cameraDist);
    },
    exportPng: (isMirrored: boolean) =>
      new Promise(resolve => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return resolve(null);

        const srcCanvas =
          modeRef.current === 'openpose' && openposeCanvasRef.current
            ? openposeCanvasRef.current
            : renderer.domElement;

        if (modeRef.current === 'openpose' && openposeCanvasRef.current) {
          drawOpenPoseOverlay(openposeCanvasRef.current, figuresRef.current, camera);
        } else {
          const prevHandlesVis = handlesGroupRef.current?.visible ?? false;
          const prevJointsVis = jointDotsGroupRef.current?.visible ?? false;
          const tcHelper = transformControlsRef.current?.getHelper();
          const prevTcVis = tcHelper?.visible ?? false;
          if (handlesGroupRef.current) handlesGroupRef.current.visible = false;
          if (jointDotsGroupRef.current) jointDotsGroupRef.current.visible = false;
          if (tcHelper) tcHelper.visible = false;
          updateDepthRange();
          renderer.render(scene, camera);
          if (handlesGroupRef.current) handlesGroupRef.current.visible = prevHandlesVis;
          if (jointDotsGroupRef.current) jointDotsGroupRef.current.visible = prevJointsVis;
          if (tcHelper) tcHelper.visible = prevTcVis;
        }

        const out = document.createElement('canvas');
        out.width = srcCanvas.width;
        out.height = srcCanvas.height;
        const ctx = out.getContext('2d');
        if (!ctx) return resolve(null);
        if (isMirrored) {
          ctx.translate(out.width, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(srcCanvas, 0, 0);
        out.toBlob(blob => resolve(blob), 'image/png');
      }),
  }));

  // Initialize Three.js museum studio scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf6f4ef);
    sceneRef.current = scene;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 720;
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.2, 20);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    rendererRef.current = renderer;

    // Soft studio IBL environment map via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    if (openposeCanvasRef.current) {
      openposeCanvasRef.current.width = Math.round(width * dpr);
      openposeCanvasRef.current.height = Math.round(height * dpr);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.85;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.52;
    controlsRef.current = controls;

    // Refined 3-point museum softbox lighting with rich sculptural contrast
    const hemi = new THREE.HemisphereLight(0xfffcf6, 0xbfb7a8, 0.42);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff8ee, 1.75);
    keyLight.position.set(-2.4, 3.6, 2.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -2.0;
    keyLight.shadow.camera.right = 2.0;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -1.0;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.radius = 5;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe2ecff, 0.38);
    fillLight.position.set(2.9, 1.6, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.85);
    rimLight.position.set(0.6, 2.6, -3.4);
    scene.add(rimLight);

    // Seamless shadow-receiving floor (clean cyclorama, no distracting 3D grid)
    const shadowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.ShadowMaterial({ opacity: 0.16 }),
    );
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);
    shadowFloorRef.current = shadowFloor;

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);
    stageGroupRef.current = stageGroup;

    // Interactive 7-point full-body drag handles + floor 360° yaw ring (auto-hidden on export)
    const handlesGroup = new THREE.Group();
    handlesGroup.visible = false;
    scene.add(handlesGroup);
    handlesGroupRef.current = handlesGroup;

    const handleGeo = new THREE.SphereGeometry(0.054, 18, 18);
    const yawRingGeo = new THREE.TorusGeometry(0.42, 0.016, 12, 56);
    const handleMeshes = new Map<DragHandleId, THREE.Mesh>();
    for (const def of DRAG_LIMB_DEFS) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0f766e,
        transparent: true,
        opacity: 0.78,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(handleGeo, mat);
      mesh.renderOrder = 999;
      mesh.userData.handleId = def.limb;
      handlesGroup.add(mesh);
      handleMeshes.set(def.limb, mesh);
    }
    for (const def of BODY_HANDLE_DEFS) {
      const mat = new THREE.MeshBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.80,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(handleGeo, mat);
      mesh.renderOrder = 999;
      mesh.userData.handleId = def.id;
      handlesGroup.add(mesh);
      handleMeshes.set(def.id, mesh);
    }
    const yawRingMat = new THREE.MeshBasicMaterial({
      color: 0x6366f1,
      transparent: true,
      opacity: 0.58,
      depthTest: false,
    });
    const yawRingMesh = new THREE.Mesh(yawRingGeo, yawRingMat);
    yawRingMesh.rotation.x = -Math.PI / 2;
    yawRingMesh.renderOrder = 998;
    yawRingMesh.userData.handleId = 'yawRing';
    handlesGroup.add(yawRingMesh);
    handleMeshes.set('yawRing', yawRingMesh);
    handleMeshesRef.current = handleMeshes;

    // Rotate-mode clickable joint dots + TransformControls 3-axis gizmo
    const jointDotsGroup = new THREE.Group();
    jointDotsGroup.visible = false;
    scene.add(jointDotsGroup);
    jointDotsGroupRef.current = jointDotsGroup;

    const jointDotGeo = new THREE.SphereGeometry(0.036, 14, 14);
    const jointDotMeshes = new Map<BoneShortName, THREE.Mesh>();
    for (const boneName of ROTATE_JOINT_BONES) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0f766e,
        transparent: true,
        opacity: 0.78,
        depthTest: false,
      });
      const dot = new THREE.Mesh(jointDotGeo, mat);
      dot.renderOrder = 997;
      dot.userData.boneName = boneName;
      jointDotsGroup.add(dot);
      jointDotMeshes.set(boneName, dot);
    }

    const tc = new TransformControls(camera, renderer.domElement);
    tc.setMode('rotate');
    tc.setSpace('local');
    tc.setSize(0.58);
    scene.add(tc.getHelper());
    transformControlsRef.current = tc;

    const tcStartBoneQ = new THREE.Quaternion();
    let tcStartDegs: [number, number, number] = [0, 0, 0];
    let tcDragging = false;
    tc.addEventListener('dragging-changed', (ev: { value: unknown }) => {
      const isDragging = Boolean(ev.value);
      tcDragging = isDragging;
      controls.enabled = !isDragging;
      const figIdx = activeFigureIndexRef.current;
      const boneName = selectedRotateBoneRef.current;
      const fig = figuresRef.current[figIdx] ?? figuresRef.current[0];
      const bone = fig ? collectBoneIndex(fig).get(boneName) : undefined;
      if (isDragging && bone) {
        tcStartBoneQ.copy(bone.quaternion);
        const curSpec = specRef.current.figures[figIdx];
        tcStartDegs = [...(curSpec?.bones?.[boneName] ?? [0, 0, 0])] as [number, number, number];
      } else if (!isDragging && bone) {
        const DEG = Math.PI / 180;
        const qRel = tcStartBoneQ.clone().invert().multiply(bone.quaternion);
        const qStart = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(tcStartDegs[0] * DEG, tcStartDegs[1] * DEG, tcStartDegs[2] * DEG, 'XYZ'),
        );
        const qCombined = qStart.multiply(qRel);
        const e = new THREE.Euler().setFromQuaternion(qCombined, 'XYZ');
        const toDeg = (rad: number) => Math.round(THREE.MathUtils.clamp((rad * 180) / Math.PI, -160, 160));
        onBoneChangeRef.current?.(figIdx, boneName, [toDeg(e.x), toDeg(e.y), toDeg(e.z)]);
      }
    });

    const syncHandlesToActiveFigure = () => {
      const gMode = gizmoModeRef.current;
      const showDrag = gMode === 'drag' && modeRef.current !== 'openpose';
      const showRotate = gMode === 'rotate' && modeRef.current !== 'openpose';
      handlesGroup.visible = showDrag;
      jointDotsGroup.visible = showRotate;
      tc.getHelper().visible = showRotate && Boolean(tc.object);

      const fig = figuresRef.current[activeFigureIndexRef.current] ?? figuresRef.current[0];
      if (!fig) {
        handlesGroup.visible = false;
        jointDotsGroup.visible = false;
        tc.getHelper().visible = false;
        return;
      }
      if (!showDrag && !showRotate) return;

      fig.updateMatrixWorld(true);
      const bones = collectBoneIndex(fig);
      const tmp = new THREE.Vector3();

      if (showDrag) {
        for (const def of DRAG_LIMB_DEFS) {
          const endBone = bones.get(def.chain[2]);
          const mesh = handleMeshes.get(def.limb);
          if (endBone && mesh) {
            endBone.getWorldPosition(tmp);
            mesh.position.copy(tmp);
          }
        }
        for (const def of BODY_HANDLE_DEFS) {
          const bone = bones.get(def.bone);
          const mesh = handleMeshes.get(def.id);
          if (bone && mesh) {
            bone.getWorldPosition(tmp);
            tmp.y += def.yOffset;
            mesh.position.copy(tmp);
          }
        }
        yawRingMesh.position.set(fig.position.x, 0.025, fig.position.z);
      }

      if (showRotate) {
        for (const [bName, dot] of jointDotMeshes.entries()) {
          const b = bones.get(bName);
          if (b) {
            b.getWorldPosition(tmp);
            dot.position.copy(tmp);
            const mat = dot.material as THREE.MeshBasicMaterial;
            const isSel = bName === selectedRotateBoneRef.current;
            mat.color.setHex(isSel ? 0xf59e0b : 0x0f766e);
            dot.scale.setScalar(isSel ? 1.35 : 1.0);
          }
        }
      }
    };

    // Raycaster pointer interaction for 60fps live full-body dragging
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const hitPoint = new THREE.Vector3();
    const dragStartHit = new THREE.Vector3();
    const dragStartFigPos = new THREE.Vector3();
    const dragStartBoneQ = new THREE.Quaternion();
    let dragStartClientX = 0;
    let dragStartClientY = 0;
    let dragStartDegs: [number, number, number] = [0, 0, 0];
    let dragStartYawDeg = 0;
    let draggingId: DragHandleId | null = null;
    let hoveredId: DragHandleId | null = null;
    let lastSolvedIK: IKTargetSpec | null = null;
    let lastSolvedBone: { bone: BoneShortName; degs: [number, number, number] } | null = null;
    let lastSolvedPos: [number, number, number] | null = null;
    let lastSolvedYaw: number | null = null;

    const domEl = renderer.domElement;
    const setPointerFromEvent = (ev: PointerEvent) => {
      const rect = domEl.getBoundingClientRect();
      let nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      if (mirrorRef.current) nx = -nx;
      pointerNdc.set(nx, ny);
    };

    const pickHandle = (ev: PointerEvent): DragHandleId | null => {
      if (gizmoModeRef.current !== 'drag' || !handlesGroup.visible) return null;
      setPointerFromEvent(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(Array.from(handleMeshes.values()), false);
      if (hits.length > 0) {
        return (hits[0].object.userData.handleId as DragHandleId) ?? null;
      }
      return null;
    };

    const pickRotateJoint = (ev: PointerEvent): BoneShortName | null => {
      if (gizmoModeRef.current !== 'rotate' || !jointDotsGroup.visible || tcDragging) return null;
      setPointerFromEvent(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(Array.from(jointDotMeshes.values()), false);
      if (hits.length > 0) {
        return (hits[0].object.userData.boneName as BoneShortName) ?? null;
      }
      return null;
    };

    const updateHandleColors = () => {
      for (const [id, mesh] of handleMeshes.entries()) {
        const mat = mesh.material as THREE.MeshBasicMaterial;
        const isDrag = id === draggingId;
        const isHover = id === hoveredId;
        if (id === 'yawRing') {
          mat.color.setHex(isDrag ? 0xa5b4fc : isHover ? 0x818cf8 : 0x6366f1);
          mat.opacity = isDrag ? 0.92 : isHover ? 0.84 : 0.58;
          continue;
        }
        const bodyDef = BODY_HANDLE_DEFS.find(b => b.id === id);
        const baseHex = bodyDef ? bodyDef.color : 0x0f766e;
        const hoverHex = bodyDef ? bodyDef.hoverColor : 0x0d9488;
        const dragHex = bodyDef ? bodyDef.dragColor : 0x14b8a6;
        mat.color.setHex(isDrag ? dragHex : isHover ? hoverHex : baseHex);
        mat.opacity = isDrag ? 0.96 : isHover ? 0.92 : 0.78;
        mesh.scale.setScalar(isDrag ? 1.32 : isHover ? 1.2 : 1.0);
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (gizmoModeRef.current === 'rotate') {
        const boneName = pickRotateJoint(ev);
        if (boneName) {
          ev.stopPropagation();
          selectedRotateBoneRef.current = boneName;
          const fig = figuresRef.current[activeFigureIndexRef.current] ?? figuresRef.current[0];
          const bone = fig ? collectBoneIndex(fig).get(boneName) : undefined;
          if (bone) tc.attach(bone);
        }
        return;
      }

      const id = pickHandle(ev);
      if (!id) return;
      ev.stopPropagation();
      draggingId = id;
      lastSolvedIK = null;
      lastSolvedBone = null;
      lastSolvedPos = null;
      lastSolvedYaw = null;
      dragStartClientX = ev.clientX;
      dragStartClientY = ev.clientY;
      controls.enabled = false;
      domEl.style.cursor = 'grabbing';

      const figIdx = activeFigureIndexRef.current;
      const fig = figuresRef.current[figIdx] ?? figuresRef.current[0];
      const mesh = handleMeshes.get(id);
      if (mesh) {
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), mesh.position);
        setPointerFromEvent(ev);
        raycaster.setFromCamera(pointerNdc, camera);
        raycaster.ray.intersectPlane(dragPlane, dragStartHit);
      }
      if (fig) {
        dragStartFigPos.copy(fig.position);
        dragStartYawDeg = Math.round((fig.rotation.y * 180) / Math.PI);
        if (id === 'head' || id === 'chest') {
          const boneName: BoneShortName = id === 'head' ? 'Head' : 'Spine1';
          const bone = collectBoneIndex(fig).get(boneName);
          if (bone) dragStartBoneQ.copy(bone.quaternion);
          const curFigSpec = specRef.current.figures[figIdx];
          dragStartDegs = [...(curFigSpec?.bones?.[boneName] ?? [0, 0, 0])] as [number, number, number];
        }
      }

      domEl.setPointerCapture(ev.pointerId);
      updateHandleColors();
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (gizmoModeRef.current === 'rotate') {
        if (!tcDragging) {
          const j = pickRotateJoint(ev);
          domEl.style.cursor = j ? 'pointer' : '';
        }
        return;
      }

      if (!draggingId) {
        const hit = pickHandle(ev);
        if (hit !== hoveredId) {
          hoveredId = hit;
          domEl.style.cursor = hit ? 'grab' : '';
          updateHandleColors();
        }
        return;
      }

      const figIdx = activeFigureIndexRef.current;
      const fig = figuresRef.current[figIdx] ?? figuresRef.current[0];
      if (!fig) return;

      // 0) Ground 360° yaw ring: smoothly spin whole figure around Y
      if (draggingId === 'yawRing') {
        const signX = mirrorRef.current ? -1 : 1;
        const dx = (ev.clientX - dragStartClientX) * signX;
        let nextYaw = Math.round(dragStartYawDeg + dx * 0.75);
        while (nextYaw > 180) nextYaw -= 360;
        while (nextYaw < -180) nextYaw += 360;
        fig.rotation.y = (nextYaw * Math.PI) / 180;
        lastSolvedYaw = nextYaw;
        syncHandlesToActiveFigure();
        return;
      }

      // 1) Hips handle: move entire figure freely in 3D space
      if (draggingId === 'hips') {
        setPointerFromEvent(ev);
        raycaster.setFromCamera(pointerNdc, camera);
        if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;
        const delta = hitPoint.clone().sub(dragStartHit);
        const nx = THREE.MathUtils.clamp(dragStartFigPos.x + delta.x, -1.8, 1.8);
        const ny = THREE.MathUtils.clamp(dragStartFigPos.y + delta.y, -0.95, 0.8);
        const nz = THREE.MathUtils.clamp(dragStartFigPos.z + delta.z, -1.5, 1.5);
        fig.position.set(nx, ny, nz);
        const round2 = (n: number) => Math.round(n * 100) / 100;
        lastSolvedPos = [round2(nx), round2(ny), round2(nz)];
        syncHandlesToActiveFigure();
        return;
      }

      // 2) Head / Chest handles: drag to turn/nod head or bend/lean/twist torso
      if (draggingId === 'head' || draggingId === 'chest') {
        const boneName: BoneShortName = draggingId === 'head' ? 'Head' : 'Spine1';
        const bone = collectBoneIndex(fig).get(boneName);
        if (!bone) return;

        const signX = mirrorRef.current ? -1 : 1;
        const dx = (ev.clientX - dragStartClientX) * signX;
        const dy = ev.clientY - dragStartClientY;

        let nextDegs: [number, number, number];
        if (draggingId === 'head') {
          const rx = THREE.MathUtils.clamp(Math.round(dragStartDegs[0] + dy * 0.42), -50, 50);
          const ry = THREE.MathUtils.clamp(Math.round(dragStartDegs[1] + dx * 0.48), -75, 75);
          const rz = dragStartDegs[2];
          nextDegs = [rx, ry, rz];
        } else if (ev.shiftKey) {
          const rx = THREE.MathUtils.clamp(Math.round(dragStartDegs[0] + dy * 0.30), -45, 55);
          const ry = THREE.MathUtils.clamp(Math.round(dragStartDegs[1] + dx * 0.38), -55, 55);
          const rz = dragStartDegs[2];
          nextDegs = [rx, ry, rz];
        } else {
          const rx = THREE.MathUtils.clamp(Math.round(dragStartDegs[0] + dy * 0.32), -45, 55);
          const ry = dragStartDegs[1];
          const rz = THREE.MathUtils.clamp(Math.round(dragStartDegs[2] - dx * 0.32), -42, 42);
          nextDegs = [rx, ry, rz];
        }

        const dX = (nextDegs[0] - dragStartDegs[0]) * (Math.PI / 180);
        const dY = (nextDegs[1] - dragStartDegs[1]) * (Math.PI / 180);
        const dZ = (nextDegs[2] - dragStartDegs[2]) * (Math.PI / 180);
        const qDelta = new THREE.Quaternion().setFromEuler(new THREE.Euler(dX, dY, dZ, 'XYZ'));
        bone.quaternion.copy(dragStartBoneQ).multiply(qDelta);
        lastSolvedBone = { bone: boneName, degs: nextDegs };
        syncHandlesToActiveFigure();
        return;
      }

      // 3) Four limb handles: 60fps two-bone IK
      setPointerFromEvent(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;

      const def = DRAG_LIMB_DEFS.find(d => d.limb === draggingId);
      if (!def) return;

      const bones = collectBoneIndex(fig);
      const upper = bones.get(def.chain[0]);
      const lower = bones.get(def.chain[1]);
      const end = bones.get(def.chain[2]);
      if (!upper || !lower || !end) return;

      const worldTarget = hitPoint.clone();
      worldTarget.y = Math.max(0.03, worldTarget.y);

      const aPos = new THREE.Vector3();
      upper.getWorldPosition(aPos);
      const yawQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, fig.rotation.y, 0));
      const worldPole = new THREE.Vector3(...def.poleLocal).applyQuaternion(yawQ).add(aPos);

      solveTwoBoneIK(upper, lower, end, worldTarget, worldPole);
      const round3 = (n: number) => Math.round(n * 1000) / 1000;
      lastSolvedIK = {
        limb: def.limb,
        target: [round3(worldTarget.x), round3(worldTarget.y), round3(worldTarget.z)],
        pole: [round3(worldPole.x), round3(worldPole.y), round3(worldPole.z)],
        worldSpace: true,
      };
      syncHandlesToActiveFigure();
    };

    const finishDrag = (ev: PointerEvent) => {
      if (!draggingId) return;
      const committedIK = lastSolvedIK;
      const committedBone = lastSolvedBone;
      const committedPos = lastSolvedPos;
      const committedYaw = lastSolvedYaw;
      const figIdx = activeFigureIndexRef.current;
      draggingId = null;
      lastSolvedIK = null;
      lastSolvedBone = null;
      lastSolvedPos = null;
      lastSolvedYaw = null;
      controls.enabled = true;
      domEl.style.cursor = hoveredId ? 'grab' : '';
      try {
        domEl.releasePointerCapture(ev.pointerId);
      } catch {
        // Ignore if pointer capture already released
      }
      updateHandleColors();
      if (committedIK) {
        onLimbIKChangeRef.current?.(figIdx, committedIK);
      }
      if (committedBone) {
        onBoneChangeRef.current?.(figIdx, committedBone.bone, committedBone.degs);
      }
      if (committedPos) {
        onPositionChangeRef.current?.(figIdx, committedPos, Math.abs(committedPos[1]) > 0.02);
      }
      if (committedYaw !== null) {
        onYawChangeRef.current?.(figIdx, committedYaw);
      }
    };

    domEl.addEventListener('pointerdown', onPointerDown, true);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', finishDrag);
    domEl.addEventListener('pointercancel', finishDrag);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      syncHandlesToActiveFigure();
      if (modeRef.current === 'depth') {
        updateDepthRange();
      }
      if (modeRef.current === 'openpose' && openposeCanvasRef.current) {
        drawOpenPoseOverlay(openposeCanvasRef.current, figuresRef.current, camera);
      } else {
        renderer.render(scene, camera);
      }
    };
    animate();

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (openposeCanvasRef.current) {
        openposeCanvasRef.current.width = Math.round(w * dpr);
        openposeCanvasRef.current.height = Math.round(h * dpr);
      }
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      domEl.removeEventListener('pointerdown', onPointerDown, true);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', finishDrag);
      domEl.removeEventListener('pointercancel', finishDrag);
      handleGeo.dispose();
      yawRingGeo.dispose();
      jointDotGeo.dispose();
      for (const mesh of handleMeshes.values()) {
        (mesh.material as THREE.Material).dispose();
      }
      for (const dot of jointDotMeshes.values()) {
        (dot.material as THREE.Material).dispose();
      }
      tc.detach();
      tc.dispose();
      transformControlsRef.current = null;
      ro.disconnect();
      controls.dispose();
      envRT.dispose();
      renderer.dispose();
      sceneRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, []);

  // Load & pose the rigged 3D mannequin(s) whenever pose, mode, view, or dev overrides change
  useEffect(() => {
    let cancelled = false;
    const stageGroup = stageGroupRef.current;
    const scene = sceneRef.current;
    if (!stageGroup || !scene) return;

    const bgHex =
      mode === 'depth' || mode === 'openpose'
        ? 0x000000
        : mode === 'normal'
          ? 0x8080ff
          : mode === 'line'
            ? 0xfcfbf9
            : 0xf6f4ef;
    scene.background = new THREE.Color(bgHex);
    if (shadowFloorRef.current) {
      shadowFloorRef.current.visible = mode === 'clay';
    }

    const spec: RigSceneSpec =
      customSpec ?? (pose ? getRigSceneSpec(pose) : { figures: [{}], cameraTargetY: 0.92, cameraDist: 3.75 });
    specRef.current = spec;

    loadMannequin()
      .then(gltf => {
        if (cancelled || !stageGroupRef.current) return;
        setLoading(false);
        setError('');

        while (stageGroup.children.length > 0) {
          stageGroup.remove(stageGroup.children[0]);
        }
        figuresRef.current = [];

        if (spec.plinth && mode !== 'openpose') {
          const [w, h, d] = spec.plinth.size;
          const plinthMat =
            mode === 'depth'
              ? createDepthShaderMaterial(depthNearRef.current, depthFarRef.current)
              : mode === 'normal'
                ? new THREE.MeshNormalMaterial()
                : mode === 'line'
                  ? createLineArtMaterial(1)
                  : mode === 'silhouette'
                    ? new THREE.MeshBasicMaterial({ color: 0xd6d3cb })
                    : new THREE.MeshStandardMaterial({
                        color: 0xe6e1d8,
                        roughness: 0.88,
                        metalness: 0,
                        bumpMap: getClayGrainTexture(),
                        bumpScale: 0.0018,
                      });
          const plinthMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plinthMat);
          plinthMesh.position.set(...spec.plinth.pos);
          plinthMesh.castShadow = mode === 'clay';
          plinthMesh.receiveShadow = mode === 'clay';
          stageGroup.add(plinthMesh);
        }

        const showHighlight = activeFigureIndex !== undefined && spec.figures.length > 1;
        spec.figures.forEach((figSpec, idx) => {
          const clone = SkeletonUtils.clone(gltf.scene);
          const mat = makeMaterial(
            mode,
            idx,
            depthNearRef.current,
            depthFarRef.current,
            showHighlight && idx === activeFigureIndex,
          );
          clone.traverse(obj => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.material = mat;
              mesh.castShadow = mode === 'clay';
              mesh.receiveShadow = mode === 'clay';
            }
          });
          const mergedSpec =
            idx === 0 && extraYaw !== 0
              ? { ...figSpec, yaw: (figSpec.yaw ?? 0) + extraYaw }
              : figSpec;
          applyFigurePose(clone, gltf.animations, mergedSpec, idx === 0 ? extraBones : undefined);
          stageGroup.add(clone);
          figuresRef.current.push(clone);
        });

        const viewChanged = lastViewRef.current !== view;
        lastViewRef.current = view;
        if (!preserveCamera || !hasPositionedRef.current || viewChanged) {
          positionCamera(view, spec.cameraTargetY, spec.cameraDist);
          hasPositionedRef.current = true;
        }

        // Re-attach TransformControls to the active figure's selected bone if in rotate mode
        const tc = transformControlsRef.current;
        if (tc) {
          if (gizmoModeRef.current === 'rotate' && mode !== 'openpose') {
            const activeFig = figuresRef.current[activeFigureIndexRef.current] ?? figuresRef.current[0];
            const bone = activeFig ? collectBoneIndex(activeFig).get(selectedRotateBoneRef.current) : undefined;
            if (bone) tc.attach(bone);
          } else {
            tc.detach();
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
          setError('3D 素模加载失败，请刷新重试。');
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pose, customSpec, mode, view, extraBones, extraYaw, activeFigureIndex, preserveCamera]);

  return (
    <div className={`pose-3d-wrap${mirror ? ' is-mirror' : ''}${showGrid ? ' has-2d-grid' : ''}${mode === 'depth' || mode === 'openpose' ? ' is-dark-stage' : ''}`}>
      <div ref={containerRef} className="pose-3d-canvas" />
      <canvas
        ref={openposeCanvasRef}
        className={`pose-openpose-overlay${mode === 'openpose' ? ' is-visible' : ''}`}
      />
      {loading && <div className="pose-3d-overlay">正在加载 3D 哑光素模…</div>}
      {error && <div className="pose-3d-overlay is-error">{error}</div>}
      {!loading && !error && (
        <span className="pose-3d-hint" aria-hidden="true">
          {effectiveGizmoMode === 'drag'
            ? '青点拖四肢 · 橙点转头/弯腰 · 紫点移全身 · 脚底环转身'
            : effectiveGizmoMode === 'rotate'
              ? '点击关节圆点切换部位 · 拖红绿蓝三轴环自由旋转'
              : '拖拽 360° 旋转 · 滚轮缩放'}
        </span>
      )}
    </div>
  );
});

export default PoseStage3D;
