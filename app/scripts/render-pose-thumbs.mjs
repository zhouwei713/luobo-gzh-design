import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const appRoot = resolve(import.meta.dirname, '..');
const repoRoot = resolve(appRoot, '..');
const require = createRequire(join(repoRoot, 'server/package.json'));
const puppeteer = require('puppeteer-core');

const allCatalog = JSON.parse(readFileSync(join(appRoot, 'src/features/poses/catalog.json'), 'utf8'));
const fromArg = process.argv.find(a => a.startsWith('--from='))?.slice('--from='.length);
const toArg = process.argv.find(a => a.startsWith('--to='))?.slice('--to='.length);
const catalog = allCatalog.filter(p => (!fromArg || p.id >= fromArg) && (!toArg || p.id <= toArg));
const outDir = join(appRoot, 'public/poses/thumbs');
mkdirSync(outDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json; charset=utf-8',
};

const runnerHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<script type="importmap">
{
  "imports": {
    "three": "/three/build/three.module.js",
    "three/addons/": "/three/examples/jsm/"
  }
}
</script>
</head>
<body style="margin:0;background:#f6f4ef;">
<script type="module">
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const DEG = Math.PI / 180;
const W = 360, H = 480;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf6f4ef);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(30, W / H, 0.2, 20);
scene.add(new THREE.HemisphereLight(0xfffcf6, 0xbfb7a8, 0.42));
const key = new THREE.DirectionalLight(0xfff8ee, 1.75);
key.position.set(-2.4, 3.6, 2.6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 12;
key.shadow.camera.left = -2;
key.shadow.camera.right = 2;
key.shadow.camera.top = 2.6;
key.shadow.camera.bottom = -1;
key.shadow.bias = -0.0004;
key.shadow.radius = 4;
scene.add(key);
const fill = new THREE.DirectionalLight(0xe2ecff, 0.38);
fill.position.set(2.9, 1.6, 1.8);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.85);
rim.position.set(0.6, 2.6, -3.4);
scene.add(rim);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.16 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const stage = new THREE.Group();
scene.add(stage);

const clayMat0 = new THREE.MeshStandardMaterial({ color: 0xdfd8cc, roughness: 0.86, metalness: 0.02, envMapIntensity: 0.28 });
const clayMat1 = new THREE.MeshStandardMaterial({ color: 0xcac4b9, roughness: 0.86, metalness: 0.02, envMapIntensity: 0.28 });
const plinthMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: 0.88, metalness: 0 });

const gltf = await new GLTFLoader().loadAsync('/models/mannequin.glb');
const presets = {
  front: { azimuth: 0.08, polar: 1.48 },
  threeQuarter: { azimuth: 0.62, polar: 1.44 },
  side: { azimuth: 1.48, polar: 1.48 },
  highAngle: { azimuth: 0.45, polar: 0.92 },
  lowAngle: { azimuth: 0.35, polar: 1.70 },
};

function collectBones(root) {
  const map = new Map();
  root.traverse(obj => {
    const clean = obj.name.replace(/^mixamorig:?/, '');
    if (!map.has(clean)) map.set(clean, obj);
  });
  return map;
}

function solveIK(upper, lower, end, worldTarget, worldPole) {
  upper.updateMatrixWorld(true);
  const aPos = new THREE.Vector3(), bPos = new THREE.Vector3(), cPos = new THREE.Vector3();
  upper.getWorldPosition(aPos); lower.getWorldPosition(bPos); end.getWorldPosition(cPos);
  const len1 = aPos.distanceTo(bPos), len2 = bPos.distanceTo(cPos);
  if (len1 < 1e-4 || len2 < 1e-4) return;
  const toTarget = worldTarget.clone().sub(aPos);
  const dist = THREE.MathUtils.clamp(toTarget.length(), Math.abs(len1 - len2) + 0.01, len1 + len2 - 0.005);
  const targetDir = toTarget.normalize();
  const cosA = THREE.MathUtils.clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const angleA = Math.acos(cosA);
  const poleDir = worldPole.clone().sub(aPos).normalize();
  const planeN = new THREE.Vector3().crossVectors(targetDir, poleDir);
  if (planeN.lengthSq() < 1e-5) return;
  planeN.normalize();
  const bendDir = new THREE.Vector3().crossVectors(planeN, targetDir).normalize();
  const desiredB = aPos.clone().addScaledVector(targetDir, Math.cos(angleA) * len1).addScaledVector(bendDir, Math.sin(angleA) * len1);
  const qU = new THREE.Quaternion().setFromUnitVectors(bPos.clone().sub(aPos).normalize(), desiredB.clone().sub(aPos).normalize());
  const pQ = new THREE.Quaternion(), uQ = new THREE.Quaternion();
  upper.parent?.getWorldQuaternion(pQ); upper.getWorldQuaternion(uQ);
  upper.quaternion.copy(pQ.invert().multiply(uQ.premultiply(qU)));
  upper.updateMatrixWorld(true);
  lower.getWorldPosition(bPos); end.getWorldPosition(cPos);
  const qL = new THREE.Quaternion().setFromUnitVectors(cPos.clone().sub(bPos).normalize(), worldTarget.clone().sub(bPos).normalize());
  const lpQ = new THREE.Quaternion(), lQ = new THREE.Quaternion();
  lower.parent?.getWorldQuaternion(lpQ); lower.getWorldQuaternion(lQ);
  lower.quaternion.copy(lpQ.invert().multiply(lQ.premultiply(qL)));
  lower.updateMatrixWorld(true);
}

window.renderOne = function(pose) {
  while (stage.children.length) stage.remove(stage.children[0]);
  const rig = pose.rig || { figures: [{ yaw: 12 }] };
  const upper = pose.series === '上半身';
  const people = pose.series === '双人互动' ? 2 : 1;

  if (rig.plinth) {
    const [w, h, d] = rig.plinth.size;
    const pm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plinthMat);
    pm.position.set(...rig.plinth.pos);
    pm.castShadow = true; pm.receiveShadow = true;
    stage.add(pm);
  }

  rig.figures.forEach((fSpec, idx) => {
    const clone = SkeletonUtils.clone(gltf.scene);
    const mat = idx === 0 ? clayMat0 : clayMat1;
    clone.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = true; o.receiveShadow = true; } });
    clone.position.set(...(fSpec.position || [0, 0, 0]));
    clone.rotation.set(0, (fSpec.yaw || 0) * DEG, 0);
    const s = fSpec.scale || 1;
    clone.scale.set(s, s, s);

    const clip = gltf.animations.find(c => c.name === (fSpec.clip || 'idle'));
    if (clip) {
      const mixer = new THREE.AnimationMixer(clone);
      mixer.clipAction(clip).play();
      mixer.setTime((fSpec.clipTime ?? 0.1) * clip.duration);
      mixer.update(0);
    }

    const bones = collectBones(clone);
    for (const [k, degs] of Object.entries(fSpec.bones || {})) {
      const b = bones.get(k);
      if (b) b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(degs[0]*DEG, degs[1]*DEG, degs[2]*DEG, 'XYZ')));
    }

    const shouldGround = fSpec.autoGround ?? ((fSpec.position?.[1] ?? 0) === 0);
    if (shouldGround) {
      clone.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(clone);
      if (Number.isFinite(box.min.y)) { clone.position.y -= box.min.y; clone.updateMatrixWorld(true); }
    }

    if (fSpec.ik?.length) {
      clone.updateMatrixWorld(true);
      const hipW = new THREE.Vector3();
      bones.get('Hips')?.getWorldPosition(hipW);
      const yawQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (fSpec.yaw || 0) * DEG, 0));
      for (const item of fSpec.ik) {
        const ch = item.limb === 'leftArm' ? ['LeftArm','LeftForeArm','LeftHand']
          : item.limb === 'rightArm' ? ['RightArm','RightForeArm','RightHand']
          : item.limb === 'leftLeg' ? ['LeftUpLeg','LeftLeg','LeftFoot']
          : ['RightUpLeg','RightLeg','RightFoot'];
        const u = bones.get(ch[0]), l = bones.get(ch[1]), e = bones.get(ch[2]);
        if (u && l && e) {
          const wt = item.worldSpace ? new THREE.Vector3(...item.target) : new THREE.Vector3(...item.target).applyQuaternion(yawQ).add(hipW);
          const wp = item.worldSpace ? new THREE.Vector3(...item.pole) : new THREE.Vector3(...item.pole).applyQuaternion(yawQ).add(hipW);
          solveIK(u, l, e, wt, wp);
        }
      }
    }
    stage.add(clone);
  });

  const targetY = rig.cameraTargetY ?? (upper ? 1.40 : 0.92);
  const dist = rig.cameraDist ?? (upper ? 1.65 : people === 2 ? 3.95 : 3.55);
  const { azimuth, polar } = presets[pose.view] || presets.threeQuarter;
  camera.position.set(dist * Math.sin(polar) * Math.sin(azimuth), Math.max(0.18, targetY + dist * Math.cos(polar)), dist * Math.sin(polar) * Math.cos(azimuth));
  camera.lookAt(0, targetY, 0);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/webp', 0.86);
};
window.__ready = true;
</script>
</body>
</html>`;

const server = createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    return res.end(runnerHtml);
  }
  let filePath = null;
  if (url.startsWith('/three/')) {
    filePath = join(appRoot, 'node_modules/three', url.slice('/three/'.length));
  } else if (url.startsWith('/models/')) {
    filePath = join(appRoot, 'public', url);
  }
  if (!filePath) return res.writeHead(404).end();
  try {
    const data = readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  defaultViewport: { width: 360, height: 480, deviceScaleFactor: 1 },
});

try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('PAGEERROR:', e.message));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.__ready === true, { timeout: 30000 });

  const t0 = Date.now();
  let totalBytes = 0;
  for (let i = 0; i < catalog.length; i++) {
    const pose = catalog[i];
    const dataUrl = await page.evaluate(p => window.renderOne(p), pose);
    const buf = Buffer.from(dataUrl.replace(/^data:image\/webp;base64,/, ''), 'base64');
    totalBytes += buf.length;
    writeFileSync(join(outDir, `${pose.id}.webp`), buf);
    if ((i + 1) % 50 === 0 || i === catalog.length - 1) {
      console.log(`Rendered ${i + 1}/${catalog.length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }
  }
  console.log(`DONE: ${catalog.length} WebP thumbnails, total ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
} finally {
  await browser.close();
  server.close();
}
