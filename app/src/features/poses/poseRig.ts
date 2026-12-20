import * as THREE from 'three';
import type { Pose, PoseView } from './catalog';

export type BoneShortName =
  | 'Hips'
  | 'Spine'
  | 'Spine1'
  | 'Spine2'
  | 'Neck'
  | 'Head'
  | 'LeftShoulder'
  | 'LeftArm'
  | 'LeftForeArm'
  | 'LeftHand'
  | 'RightShoulder'
  | 'RightArm'
  | 'RightForeArm'
  | 'RightHand'
  | 'LeftUpLeg'
  | 'LeftLeg'
  | 'LeftFoot'
  | 'RightUpLeg'
  | 'RightLeg'
  | 'RightFoot';

export type BoneMap = Partial<Record<BoneShortName, [number, number, number]>>;

export interface IKTargetSpec {
  limb: 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';
  target: [number, number, number];
  pole: [number, number, number];
  worldSpace?: boolean;
}

export interface FigurePoseSpec {
  position?: [number, number, number];
  yaw?: number;
  scale?: number;
  clip?: 'idle' | 'walk' | 'run' | 'sad_pose' | 'sneak_pose';
  clipTime?: number;
  bones?: BoneMap;
  ik?: IKTargetSpec[];
  fingerCurl?: [number, number];
  autoGround?: boolean;
}

export interface RigSceneSpec {
  figures: FigurePoseSpec[];
  plinth?: { pos: [number, number, number]; size: [number, number, number] };
  cameraTargetY: number;
  cameraDist: number;
}

const DEG = Math.PI / 180;

export function getRigSceneSpec(pose: Pose): RigSceneSpec {
  const custom = pose.rig;
  const defaultTargetY = pose.upper ? 1.40 : 0.92;
  const defaultDist = pose.upper ? 1.65 : pose.people === 2 ? 3.95 : 3.55;
  return {
    figures: (custom?.figures as FigurePoseSpec[] | undefined) ?? (pose.people === 2
      ? [{ position: [-0.36, 0, 0], yaw: 10 }, { position: [0.36, 0, 0], scale: 1.04, yaw: -10 }]
      : [{ yaw: 12 }]),
    plinth: custom?.plinth,
    cameraTargetY: custom?.cameraTargetY ?? defaultTargetY,
    cameraDist: custom?.cameraDist ?? defaultDist,
  };
}

const BONE_ALIASES: Record<string, BoneShortName> = {
  Hips: 'Hips',
  Spine: 'Spine',
  Spine1: 'Spine1',
  Spine2: 'Spine2',
  Neck: 'Neck',
  Head: 'Head',
  LeftShoulder: 'LeftShoulder',
  Shoulder_L: 'LeftShoulder',
  LeftArm: 'LeftArm',
  UpperArm_L: 'LeftArm',
  LeftForeArm: 'LeftForeArm',
  LowerArm_L: 'LeftForeArm',
  LeftHand: 'LeftHand',
  Hand_L: 'LeftHand',
  RightShoulder: 'RightShoulder',
  Shoulder_R: 'RightShoulder',
  RightArm: 'RightArm',
  UpperArm_R: 'RightArm',
  RightForeArm: 'RightForeArm',
  LowerArm_R: 'RightForeArm',
  RightHand: 'RightHand',
  Hand_R: 'RightHand',
  LeftUpLeg: 'LeftUpLeg',
  UpperLeg_L: 'LeftUpLeg',
  LeftLeg: 'LeftLeg',
  LowerLeg_L: 'LeftLeg',
  LeftFoot: 'LeftFoot',
  Foot_L: 'LeftFoot',
  RightUpLeg: 'RightUpLeg',
  UpperLeg_R: 'RightUpLeg',
  RightLeg: 'RightLeg',
  LowerLeg_R: 'RightLeg',
  RightFoot: 'RightFoot',
  Foot_R: 'RightFoot',
};

export function collectBoneIndex(root: THREE.Object3D): Map<string, THREE.Object3D> {
  const boneIndex = new Map<string, THREE.Object3D>();
  root.traverse(obj => {
    const clean = obj.name.replace(/^mixamorig:?/, '');
    const mapped = BONE_ALIASES[clean] ?? clean;
    if (!boneIndex.has(mapped)) {
      boneIndex.set(mapped, obj);
    }
  });
  return boneIndex;
}

/** Analytical 2-bone IK solver in world space with pole-vector plane alignment */
export function solveTwoBoneIK(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  end: THREE.Object3D,
  worldTarget: THREE.Vector3,
  worldPole: THREE.Vector3,
) {
  upper.updateMatrixWorld(true);
  const aPos = new THREE.Vector3();
  const bPos = new THREE.Vector3();
  const cPos = new THREE.Vector3();
  upper.getWorldPosition(aPos);
  lower.getWorldPosition(bPos);
  end.getWorldPosition(cPos);

  const len1 = aPos.distanceTo(bPos);
  const len2 = bPos.distanceTo(cPos);
  if (len1 < 1e-4 || len2 < 1e-4) return;

  const toTarget = worldTarget.clone().sub(aPos);
  const dist = THREE.MathUtils.clamp(toTarget.length(), Math.abs(len1 - len2) + 0.01, len1 + len2 - 0.005);
  const targetDir = toTarget.normalize();

  const cosAngleA = THREE.MathUtils.clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const angleA = Math.acos(cosAngleA);

  const poleDir = worldPole.clone().sub(aPos).normalize();
  const planeNormal = new THREE.Vector3().crossVectors(targetDir, poleDir);
  if (planeNormal.lengthSq() < 1e-5) return;
  planeNormal.normalize();
  const bendDir = new THREE.Vector3().crossVectors(planeNormal, targetDir).normalize();

  const desiredB = aPos
    .clone()
    .addScaledVector(targetDir, Math.cos(angleA) * len1)
    .addScaledVector(bendDir, Math.sin(angleA) * len1);

  const curUpperDir = bPos.clone().sub(aPos).normalize();
  const wantUpperDir = desiredB.clone().sub(aPos).normalize();
  const qUpperWorld = new THREE.Quaternion().setFromUnitVectors(curUpperDir, wantUpperDir);
  const parentWorldQ = new THREE.Quaternion();
  upper.parent?.getWorldQuaternion(parentWorldQ);
  const upperWorldQ = new THREE.Quaternion();
  upper.getWorldQuaternion(upperWorldQ);
  upperWorldQ.premultiply(qUpperWorld);
  upper.quaternion.copy(parentWorldQ.invert().multiply(upperWorldQ));
  upper.updateMatrixWorld(true);

  lower.getWorldPosition(bPos);
  end.getWorldPosition(cPos);
  const curLowerDir = cPos.clone().sub(bPos).normalize();
  const wantLowerDir = worldTarget.clone().sub(bPos).normalize();
  const qLowerWorld = new THREE.Quaternion().setFromUnitVectors(curLowerDir, wantLowerDir);
  const lowerParentQ = new THREE.Quaternion();
  lower.parent?.getWorldQuaternion(lowerParentQ);
  const lowerWorldQ = new THREE.Quaternion();
  lower.getWorldQuaternion(lowerWorldQ);
  lowerWorldQ.premultiply(qLowerWorld);
  lower.quaternion.copy(lowerParentQ.invert().multiply(lowerWorldQ));
  lower.updateMatrixWorld(true);
}

export function applyFigurePose(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[],
  spec: FigurePoseSpec,
  extraBones?: BoneMap,
) {
  root.position.set(...(spec.position ?? [0, 0, 0]));
  root.rotation.set(0, (spec.yaw ?? 0) * DEG, 0);
  const s = spec.scale ?? 1;
  root.scale.set(s, s, s);

  const clipName = spec.clip ?? 'idle';
  const clip = clips.find(c => c.name === clipName);
  if (clip) {
    const mixer = new THREE.AnimationMixer(root);
    const action = mixer.clipAction(clip);
    action.play();
    mixer.setTime((spec.clipTime ?? 0.1) * clip.duration);
    mixer.update(0);
  }

  const boneIndex = collectBoneIndex(root);
  const bonesToApply: BoneMap = { ...(spec.bones ?? {}), ...(extraBones ?? {}) };

  for (const [shortName, degs] of Object.entries(bonesToApply) as [BoneShortName, [number, number, number]][]) {
    const bone = boneIndex.get(shortName);
    if (!bone) continue;
    const qDelta = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(degs[0] * DEG, degs[1] * DEG, degs[2] * DEG, 'XYZ'),
    );
    bone.quaternion.multiply(qDelta);
  }

  const shouldGround = spec.autoGround ?? ((spec.position?.[1] ?? 0) === 0);
  if (shouldGround) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (Number.isFinite(box.min.y)) {
      root.position.y -= box.min.y;
      root.updateMatrixWorld(true);
    }
  }

  if (spec.ik?.length) {
    root.updateMatrixWorld(true);
    const hips = boneIndex.get('Hips');
    const hipWorld = new THREE.Vector3();
    hips?.getWorldPosition(hipWorld);
    const rootYawQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (spec.yaw ?? 0) * DEG, 0));

    for (const item of spec.ik) {
      const chain: [BoneShortName, BoneShortName, BoneShortName] =
        item.limb === 'leftArm'
          ? ['LeftArm', 'LeftForeArm', 'LeftHand']
          : item.limb === 'rightArm'
            ? ['RightArm', 'RightForeArm', 'RightHand']
            : item.limb === 'leftLeg'
              ? ['LeftUpLeg', 'LeftLeg', 'LeftFoot']
              : ['RightUpLeg', 'RightLeg', 'RightFoot'];
      const upper = boneIndex.get(chain[0]);
      const lower = boneIndex.get(chain[1]);
      const end = boneIndex.get(chain[2]);
      if (!upper || !lower || !end) continue;
      const worldTarget = item.worldSpace
        ? new THREE.Vector3(...item.target)
        : new THREE.Vector3(...item.target).applyQuaternion(rootYawQ).add(hipWorld);
      const worldPole = item.worldSpace
        ? new THREE.Vector3(...item.pole)
        : new THREE.Vector3(...item.pole).applyQuaternion(rootYawQ).add(hipWorld);
      solveTwoBoneIK(upper, lower, end, worldTarget, worldPole);
    }
  }

  const [lCurl, rCurl] = spec.fingerCurl ?? [0.24, 0.24];
  const fingers = ['Index', 'Middle', 'Ring', 'Pinky'] as const;
  for (const [side, curl] of [['Left', lCurl], ['Right', rCurl]] as const) {
    const zAngle = (side === 'Left' ? -1 : 1) * curl * 55 * DEG;
    for (const f of fingers) {
      for (const seg of ['1', '2', '3'] as const) {
        const b = boneIndex.get(`${side}Hand${f}${seg}`);
        if (b) {
          b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, zAngle)));
        }
      }
    }
  }
}

export const presetCameraAngles: Record<PoseView, { azimuth: number; polar: number }> = {
  front: { azimuth: 0.08, polar: 1.48 },
  threeQuarter: { azimuth: 0.62, polar: 1.44 },
  side: { azimuth: 1.48, polar: 1.48 },
  highAngle: { azimuth: 0.45, polar: 0.92 },
  lowAngle: { azimuth: 0.35, polar: 1.70 },
};
