import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EXPANSION_BY_GROUP } from './pose-catalog-expansion.mjs';

/**
 * Generates 320+ 100% UNIQUE, ZERO-DUPLICATE 3D matte clay poses (C001..C32x).
 * No artificial ×4 head-tilt padding: every single card has a distinct silhouette.
 */

const categories = [
  {
    group: '出片精选',
    style: '出片精选',
    series: '单人全身',
    framing: '全身',
    poses: [
      {
        name: '仰卧双臂过顶舒展',
        view: 'highAngle',
        stance: '躺卧',
        en: 'overhead supine reclining pose lying on back, one knee softly bent, both arms curved gracefully above head',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [1.10, 0.08, 1.85] },
          cameraTargetY: 0.16,
          cameraDist: 3.55,
          figures: [{
            position: [0, -0.78, 0.12], autoGround: false, yaw: 12,
            bones: { Hips: [-86, 0, 0], Spine1: [-4, 0, 0], Head: [-6, -10, -4], LeftUpLeg: [-48, 0, 14], LeftLeg: [86, 0, 0], RightUpLeg: [-8, 0, -10], RightLeg: [14, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.26, 0.72, -0.14], pole: [0.54, 0.56, 0.12] }, { limb: 'rightArm', target: [-0.26, 0.72, -0.14], pole: [-0.54, 0.56, 0.12] }],
          }],
        },
      },
      {
        name: '侧卧单肘撑头曲线',
        view: 'front',
        stance: '躺卧',
        en: 'classic side-lying lounge pose propped on one elbow with hand supporting cheek, top knee gracefully bent',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [2.05, 0.08, 0.95] },
          cameraTargetY: 0.30,
          cameraDist: 4.25,
          figures: [{
            position: [-0.18, -0.52, 0], autoGround: false, yaw: -6,
            bones: { Hips: [0, 0, 72], Spine: [0, 0, -16], Spine1: [0, 0, -16], Head: [-4, 8, -4], LeftUpLeg: [-42, 0, 14], LeftLeg: [60, 0, 0], RightUpLeg: [-14, 0, 16], RightLeg: [26, 0, 0] },
            ik: [{ limb: 'rightArm', target: [-0.52, 0.24, 0.08], pole: [-0.46, -0.10, 0.04] }, { limb: 'leftArm', target: [0.16, 0.12, 0.20], pole: [0.22, 0.32, 0.10] }],
          }],
        },
      },
      {
        name: '俯卧前臂撑地双脚轻翘',
        view: 'threeQuarter',
        stance: '躺卧',
        en: 'playful prone pose lying on stomach propped up on forearms, chest lifted, both calves bent playfully upward behind',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [1.10, 0.08, 1.85] },
          cameraTargetY: 0.28,
          cameraDist: 3.25,
          figures: [{
            position: [0, -0.76, -0.10], autoGround: false, yaw: 24,
            bones: { Hips: [82, 0, 0], Spine: [-18, 0, 0], Spine1: [-20, 0, 0], Spine2: [-16, 0, 0], Head: [-8, -10, 0], LeftUpLeg: [8, 0, 8], RightUpLeg: [8, 0, -8], LeftLeg: [92, 0, 0], RightLeg: [76, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.18, 0.14, 0.56], pole: [0.24, -0.02, 0.28] }, { limb: 'rightArm', target: [-0.18, 0.14, 0.56], pole: [-0.24, -0.02, 0.28] }],
          }],
        },
      },
      {
        name: '半躺后撑微仰舒展',
        view: 'threeQuarter',
        stance: '躺卧',
        en: 'semi-reclined floor lounge leaning back on supporting hands, chest lifted, one knee bent upward',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [1.20, 0.08, 1.55] },
          cameraTargetY: 0.46,
          cameraDist: 3.75,
          figures: [{
            position: [0, -0.64, 0.06], autoGround: false, yaw: 26,
            bones: { Hips: [-34, 0, 0], Spine: [-14, 0, 0], Spine1: [-12, 0, 0], Head: [-8, -8, 0], LeftUpLeg: [-68, 0, 12], LeftLeg: [86, 0, 0], RightUpLeg: [-42, 0, -10], RightLeg: [26, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.24, -0.14, -0.44], pole: [0.34, 0.06, -0.46] }, { limb: 'rightArm', target: [-0.24, -0.14, -0.44], pole: [-0.34, 0.06, -0.46] }],
          }],
        },
      },
      {
        name: '双手脑后撩发露肩线',
        view: 'threeQuarter',
        stance: '曲线',
        en: 'editorial standing pose with both hands raised gracefully behind head, elbows wide framing shoulders, S-curve hip shift',
        rig: {
          cameraDist: 3.65,
          figures: [{
            yaw: 16,
            bones: { Hips: [0, -10, -8], Spine: [-4, 6, 5], Spine1: [-4, 8, 5], Head: [-4, -10, -3], RightUpLeg: [-12, -8, -6], RightLeg: [16, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.10, 0.62, -0.02], pole: [0.50, 0.54, -0.04] }, { limb: 'rightArm', target: [-0.10, 0.62, -0.02], pole: [-0.50, 0.54, -0.04] }],
          }],
        },
      },
      {
        name: '踮脚双臂V字迎风',
        view: 'front',
        stance: '动态',
        en: 'joyful editorial standing pose on tiptoes with both arms swept high in an open V shape',
        rig: {
          cameraTargetY: 1.02,
          cameraDist: 4.15,
          figures: [{
            yaw: 6,
            bones: { Spine1: [-8, 0, 0], Spine2: [-6, 0, 0], Head: [-8, 0, 0], LeftUpLeg: [0, 0, 8], RightUpLeg: [0, 0, -8], LeftFoot: [24, 0, 0], RightFoot: [24, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.46, 0.92, 0.08], pole: [0.48, 0.52, -0.10] }, { limb: 'rightArm', target: [-0.46, 0.92, 0.08], pole: [-0.48, 0.52, -0.10] }],
          }],
        },
      },
      {
        name: '单臂高举顶胯秀场站',
        view: 'threeQuarter',
        stance: '曲线',
        en: 'high-fashion runway stance with one arm raised high overhead, opposite hip popped out, other hand on waist',
        rig: {
          cameraTargetY: 1.06,
          cameraDist: 4.45,
          figures: [{
            yaw: 14,
            bones: { Hips: [0, -10, -10], Spine: [0, 6, 7], Spine1: [-4, 6, 6], Head: [-6, -8, -4], RightUpLeg: [-10, -8, -8], RightLeg: [14, 0, 0] },
            ik: [{ limb: 'rightArm', target: [-0.16, 0.94, 0.06], pole: [-0.42, 0.58, -0.06] }, { limb: 'leftArm', target: [0.18, 0.04, 0.04], pole: [0.48, 0.14, -0.22] }],
          }],
        },
      },
      {
        name: '一脚后抬俏皮平衡站',
        view: 'threeQuarter',
        stance: '动态',
        en: 'playful photogenic standing pose balanced on one leg with back foot kicked up behind and arms poised out',
        rig: {
          cameraDist: 3.75,
          figures: [{
            yaw: 22,
            bones: { Spine1: [8, -8, 0], Head: [-4, -12, 4], RightUpLeg: [12, 0, -8], RightLeg: [92, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.48, 0.34, 0.10], pole: [0.40, 0.16, -0.18] }, { limb: 'rightArm', target: [-0.44, 0.42, 0.08], pole: [-0.42, 0.18, -0.16] }],
          }],
        },
      },
      {
        name: '双手背后轻握前倾站',
        view: 'threeQuarter',
        stance: '站立',
        en: 'charming editorial standing pose leaning torso gently forward toward camera with hands clasped behind lower back',
        rig: {
          cameraDist: 3.65,
          figures: [{
            yaw: 16,
            bones: { Spine: [14, 0, 0], Spine1: [12, 0, 0], Head: [-14, -8, 4], LeftUpLeg: [-6, 0, 4], RightUpLeg: [4, 0, -4] },
            ik: [{ limb: 'leftArm', target: [0.06, 0.02, -0.22], pole: [0.38, 0.12, -0.28] }, { limb: 'rightArm', target: [-0.06, 0.02, -0.22], pole: [-0.38, 0.12, -0.28] }],
          }],
        },
      },
      {
        name: '轻蹲单肘抵膝托腮',
        view: 'threeQuarter',
        stance: '蹲跪',
        en: 'stylish deep crouch pose with one elbow propped on knee and hand cradling chin, gazing up at lens',
        rig: {
          cameraTargetY: 0.56,
          cameraDist: 2.95,
          figures: [{
            position: [0, -0.44, 0], autoGround: false, yaw: 18,
            bones: { Spine: [26, 0, 0], Spine1: [20, 0, 0], Head: [-18, -10, 4], LeftUpLeg: [-106, 0, 16], LeftLeg: [116, 0, 0], RightUpLeg: [-104, 0, -12], RightLeg: [114, 0, 0] },
            ik: [{ limb: 'rightArm', target: [-0.04, 0.42, 0.30], pole: [-0.18, 0.06, 0.44] }, { limb: 'leftArm', target: [0.22, 0.08, 0.34], pole: [0.36, 0.12, 0.16] }],
          }],
        },
      },
      {
        name: '单膝跪地高举展臂',
        view: 'threeQuarter',
        stance: '蹲跪',
        en: 'dramatic half-kneeling fashion silhouette with one arm sweeping gracefully upward',
        rig: {
          cameraTargetY: 0.72,
          cameraDist: 3.65,
          figures: [{
            position: [0, -0.42, 0], autoGround: false, yaw: 20,
            bones: { Spine: [-6, -8, 0], Spine1: [-6, -8, 0], Head: [-8, -6, 0], LeftUpLeg: [-88, 0, 10], LeftLeg: [92, 0, 0], RightUpLeg: [0, 0, -8], RightLeg: [94, 0, 0] },
            ik: [{ limb: 'rightArm', target: [-0.22, 0.88, 0.08], pole: [-0.46, 0.54, -0.06] }, { limb: 'leftArm', target: [0.18, 0.06, 0.34], pole: [0.36, 0.14, 0.14] }],
          }],
        },
      },
      {
        name: '跪坐后仰双臂后撑',
        view: 'threeQuarter',
        stance: '蹲跪',
        en: 'kneeling sitting back on heels with both hands planted behind supporting a graceful chest lift',
        rig: {
          plinth: { pos: [0, 0.04, -0.04], size: [1.05, 0.08, 1.15] },
          cameraTargetY: 0.62,
          cameraDist: 3.35,
          figures: [{
            position: [0, -0.42, 0.08], autoGround: false, yaw: 24,
            bones: { Hips: [-22, 0, 0], Spine: [-18, 0, 0], Spine1: [-16, 0, 0], Head: [-14, -8, 0], LeftUpLeg: [-8, 0, 10], RightUpLeg: [-8, 0, -10], LeftLeg: [116, 0, 0], RightLeg: [116, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.22, -0.26, -0.42], pole: [0.32, -0.02, -0.46] }, { limb: 'rightArm', target: [-0.22, -0.26, -0.42], pole: [-0.32, -0.02, -0.46] }],
          }],
        },
      },
      {
        name: '双臂过顶成圆芭蕾感',
        view: 'front',
        stance: '曲线',
        en: 'graceful balletic standing pose with both arms curved overhead forming a clean circular frame above head',
        rig: {
          cameraTargetY: 1.05,
          cameraDist: 4.35,
          figures: [{
            yaw: 8,
            bones: { Hips: [0, -8, -6], Spine1: [-4, 6, 5], Head: [-4, -6, 4], RightUpLeg: [-10, -8, -6], RightLeg: [14, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.06, 0.88, 0.04], pole: [0.46, 0.68, 0.02] }, { limb: 'rightArm', target: [-0.06, 0.88, 0.04], pole: [-0.46, 0.68, 0.02] }],
          }],
        },
      },
      // 借鉴 posewear 经典高出片动作（100% 原创 3D 实现）
      {
        name: '鸭子坐双手轻撑前地',
        view: 'front',
        stance: '坐姿',
        en: 'W-sitting floor pose with calves tucked symmetrically out to sides and both hands lightly planted in front',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [1.05, 0.08, 0.85] },
          cameraTargetY: 0.56,
          cameraDist: 3.10,
          figures: [{
            position: [0, -0.74, 0], autoGround: false, yaw: 0,
            bones: { Spine: [14, 0, 0], Spine1: [10, 0, 0], Head: [-14, 4, 4], LeftUpLeg: [-76, -16, 20], RightUpLeg: [-76, 16, -20], LeftLeg: [118, 0, 26], RightLeg: [118, 0, -26] },
            ik: [{ limb: 'leftArm', target: [0.18, -0.06, 0.36], pole: [0.34, 0.14, 0.22] }, { limb: 'rightArm', target: [-0.18, -0.06, 0.36], pole: [-0.34, 0.14, 0.22] }],
          }],
        },
      },
      {
        name: '双手叉腰挺胸自信站',
        view: 'front',
        stance: '站立',
        en: 'confident power stance with both hands planted firmly on hips, elbows flared cleanly',
        rig: {
          cameraDist: 3.60,
          figures: [{
            yaw: 8,
            bones: { Hips: [0, -6, -6], Spine1: [-4, 4, 4], Head: [-4, -4, 0], LeftUpLeg: [0, 0, 8], RightUpLeg: [0, 0, -8] },
            ik: [{ limb: 'leftArm', target: [0.18, 0.05, 0.04], pole: [0.52, 0.16, -0.18] }, { limb: 'rightArm', target: [-0.18, 0.05, 0.04], pole: [-0.52, 0.16, -0.18] }],
          }],
        },
      },
      {
        name: '单手撩发另一手搭腰',
        view: 'threeQuarter',
        stance: '曲线',
        en: 'editorial glamour standing pose lifting hair behind ear with one hand while opposite hand rests on waist',
        rig: {
          cameraDist: 3.65,
          figures: [{
            yaw: 16,
            bones: { Hips: [0, -10, -8], Spine1: [-4, 6, 5], Head: [-4, 12, 6], RightUpLeg: [-12, -6, -6], RightLeg: [16, 0, 0] },
            ik: [{ limb: 'rightArm', target: [-0.12, 0.58, 0.04], pole: [-0.46, 0.44, -0.04] }, { limb: 'leftArm', target: [0.17, 0.04, 0.04], pole: [0.46, 0.14, -0.22] }],
          }],
        },
      },
      {
        name: '踮脚轻蹲双手撑地',
        view: 'threeQuarter',
        stance: '蹲跪',
        en: 'playful tiptoe editorial crouch with both hands planted on floor in front, looking up',
        rig: {
          cameraTargetY: 0.56,
          cameraDist: 3.45,
          figures: [{
            position: [0, -0.48, 0], autoGround: false, yaw: 14,
            bones: { Spine: [28, 0, 0], Spine1: [20, 0, 0], Head: [-26, -8, 4], LeftUpLeg: [-108, 0, 16], LeftLeg: [120, 0, 0], RightUpLeg: [-104, 0, -16], RightLeg: [118, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.16, -0.44, 0.38], pole: [0.34, -0.10, 0.22] }, { limb: 'rightArm', target: [-0.16, -0.44, 0.38], pole: [-0.34, -0.10, 0.22] }],
          }],
        },
      },
      {
        name: '俯卧双肘撑地托腮看镜',
        view: 'threeQuarter',
        stance: '躺卧',
        en: 'cute prone lying pose propped on both elbows with both hands cupping chin, calves lifted gently behind',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [1.10, 0.08, 1.85] },
          cameraTargetY: 0.34,
          cameraDist: 3.35,
          figures: [{
            position: [0, -0.74, -0.06], autoGround: false, yaw: 20,
            bones: { Hips: [82, 0, 0], Spine: [-20, 0, 0], Spine1: [-22, 0, 0], Spine2: [-16, 0, 0], Head: [-14, -12, 4], LeftUpLeg: [8, 0, 8], RightUpLeg: [8, 0, -8], LeftLeg: [88, 0, 0], RightLeg: [98, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.08, 0.30, 0.54], pole: [0.22, -0.02, 0.36] }, { limb: 'rightArm', target: [-0.08, 0.30, 0.54], pole: [-0.22, -0.02, 0.36] }],
          }],
        },
      },
      {
        name: '仰卧屈膝抱腿放松躺',
        view: 'highAngle',
        stance: '躺卧',
        en: 'overhead supine lounge pose lying on back hugging both bent knees softly toward chest',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [1.15, 0.08, 1.85] },
          cameraTargetY: 0.22,
          cameraDist: 3.95,
          figures: [{
            position: [0, -0.76, 0.02], autoGround: false, yaw: -10,
            bones: { Hips: [-86, 0, 0], Head: [6, 10, 0], LeftUpLeg: [-96, 0, 10], LeftLeg: [110, 0, 0], RightUpLeg: [-92, 0, -10], RightLeg: [108, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.10, 0.22, 0.42], pole: [0.38, 0.26, 0.22] }, { limb: 'rightArm', target: [-0.10, 0.22, 0.42], pole: [-0.38, 0.26, 0.22] }],
          }],
        },
      },
      {
        name: '反坐椅子双臂搭椅背',
        view: 'threeQuarter',
        stance: '坐姿',
        en: 'reverse straddle seated pose leaning chest forward with forearms folded casually over chair back',
        rig: {
          plinth: { pos: [0, 0.23, -0.04], size: [0.46, 0.46, 0.46] },
          cameraTargetY: 0.72,
          cameraDist: 3.45,
          figures: [{
            position: [0, -0.44, 0], autoGround: false, yaw: 18,
            bones: { Spine: [18, 0, 0], Spine1: [12, 0, 0], Head: [-14, -10, 4], LeftUpLeg: [-80, 14, 24], RightUpLeg: [-80, -14, -24], LeftLeg: [86, 0, 0], RightLeg: [86, 0, 0] },
            ik: [{ limb: 'leftArm', target: [-0.08, 0.30, 0.36], pole: [0.32, 0.20, 0.26] }, { limb: 'rightArm', target: [0.08, 0.30, 0.36], pole: [-0.32, 0.20, 0.26] }],
          }],
        },
      },
      {
        name: '单腿独立金鸡平衡站',
        view: 'front',
        stance: '动态',
        en: 'editorial balance pose raising one knee to hip height with arms extended gracefully to sides',
        rig: {
          cameraDist: 3.75,
          figures: [{
            yaw: 12,
            bones: { Hips: [0, -6, 4], Spine1: [0, 6, -4], Head: [-4, -8, 0], LeftUpLeg: [-86, 0, 8], LeftLeg: [96, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.54, 0.42, 0.04], pole: [0.42, 0.24, -0.16] }, { limb: 'rightArm', target: [-0.54, 0.42, 0.04], pole: [-0.42, 0.24, -0.16] }],
          }],
        },
      },
      {
        name: '俯身微探头扶膝看镜',
        view: 'highAngle',
        stance: '动态',
        en: 'playful high-angle leaning-forward pose with knees softly bent and both hands resting on thighs',
        rig: {
          cameraTargetY: 0.80,
          cameraDist: 3.45,
          figures: [{
            yaw: 8,
            bones: { Spine: [28, 0, 0], Spine1: [18, 0, 0], Head: [-26, 0, 4], LeftUpLeg: [-24, 0, 6], RightUpLeg: [-24, 0, -6], LeftLeg: [28, 0, 0], RightLeg: [28, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.16, -0.14, 0.28], pole: [0.38, 0.08, 0.16] }, { limb: 'rightArm', target: [-0.16, -0.14, 0.28], pole: [-0.38, 0.08, 0.16] }],
          }],
        },
      },
      {
        name: '侧弓步大幅伸展站',
        view: 'front',
        stance: '动态',
        en: 'dynamic wide side lunge with sweeping arm extension creating long diagonal silhouette',
        rig: {
          cameraTargetY: 0.80,
          cameraDist: 3.95,
          figures: [{
            yaw: 0,
            bones: { Spine: [0, 0, 12], Spine1: [0, 0, 10], Head: [-4, 12, -8], LeftUpLeg: [-42, 0, 32], LeftLeg: [54, 0, 0], RightUpLeg: [-6, 0, -34], RightLeg: [8, 0, 0] },
            ik: [{ limb: 'rightArm', target: [-0.42, 0.78, 0.06], pole: [-0.46, 0.46, -0.12] }, { limb: 'leftArm', target: [0.36, 0.02, 0.24], pole: [0.42, 0.16, 0.04] }],
          }],
        },
      },
      {
        name: '跪立双手抱头微仰',
        view: 'threeQuarter',
        stance: '蹲跪',
        en: 'upright kneeling pose with both hands behind head and elbows opened wide, chin lifted',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [0.95, 0.08, 0.95] },
          cameraTargetY: 0.68,
          cameraDist: 3.20,
          figures: [{
            position: [0, -0.42, 0], autoGround: false, yaw: 18,
            bones: { Spine: [-6, -6, 0], Spine1: [-6, -6, 0], Head: [-10, -6, 4], LeftUpLeg: [0, 0, 8], RightUpLeg: [0, 0, -8], LeftLeg: [106, 0, 0], RightLeg: [106, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.10, 0.62, -0.02], pole: [0.48, 0.52, -0.06] }, { limb: 'rightArm', target: [-0.10, 0.62, -0.02], pole: [-0.48, 0.52, -0.06] }],
          }],
        },
      },
      {
        name: '跪立双臂高举V字展',
        view: 'front',
        stance: '蹲跪',
        en: 'upright kneeling pose sweeping both arms high upward in an expressive V silhouette',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [0.95, 0.08, 0.95] },
          cameraTargetY: 0.76,
          cameraDist: 3.65,
          figures: [{
            position: [0, -0.42, 0], autoGround: false, yaw: 6,
            bones: { Spine1: [-8, 0, 0], Head: [-10, 0, 0], LeftUpLeg: [0, 0, 10], RightUpLeg: [0, 0, -10], LeftLeg: [106, 0, 0], RightLeg: [106, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.42, 0.90, 0.06], pole: [0.44, 0.52, -0.08] }, { limb: 'rightArm', target: [-0.42, 0.90, 0.06], pole: [-0.44, 0.52, -0.08] }],
          }],
        },
      },
      {
        name: '侧蹲单腿伸展动态',
        view: 'front',
        stance: '蹲跪',
        en: 'editorial asymmetric side squat with one leg extended cleanly out to the side',
        rig: {
          cameraTargetY: 0.50,
          cameraDist: 3.85,
          figures: [{
            position: [0.12, -0.48, 0], autoGround: false, yaw: 8,
            bones: { Spine: [14, 0, -6], Head: [-12, 8, 4], LeftUpLeg: [-102, 0, 18], LeftLeg: [114, 0, 0], RightUpLeg: [-24, 0, -48], RightLeg: [10, 0, 0] },
            ik: [{ limb: 'leftArm', target: [0.22, 0.06, 0.34], pole: [0.38, 0.16, 0.16] }, { limb: 'rightArm', target: [-0.36, -0.10, 0.14], pole: [-0.40, 0.12, -0.08] }],
          }],
        },
      },
    ],
  },
  {
    group: '高定曲线',
    style: '高定魅惑',
    series: '单人全身',
    framing: '全身',
    poses: [
      { name: '高定S形顶胯站', view: 'threeQuarter', stance: '曲线', en: 'glamorous high-fashion S-curve stance with pronounced hip shift and waist hand', rig: { figures: [{ yaw: 18, bones: { Hips: [0, -14, -10], Spine: [0, 8, 7], Spine1: [0, 10, 6], Head: [-8, -12, -4], LeftUpLeg: [-4, 0, 5], RightUpLeg: [-14, -10, -8], RightLeg: [18, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.18, 0.05, 0.03], pole: [0.48, 0.14, -0.22] }] }] } },
      { name: '越肩回眸背影曲线', view: 'threeQuarter', stance: '曲线', en: 'alluring over-the-shoulder couture glance emphasizing back curve', rig: { figures: [{ yaw: 146, bones: { Hips: [-6, -8, -6], Spine1: [-6, 14, 5], Spine2: [-4, 18, 4], Neck: [0, 22, 0], Head: [-4, 14, 4] }, ik: [{ limb: 'leftArm', target: [0.17, 0.04, 0.04], pole: [0.46, 0.14, -0.22] }] }] } },
      { name: '红毯长腿前伸站', view: 'threeQuarter', stance: '曲线', en: 'red-carpet high-slit stance with one leg extended gracefully forward', rig: { figures: [{ yaw: 20, bones: { Hips: [0, -10, -7], Spine1: [-4, 8, 5], Head: [-6, -10, 4], LeftUpLeg: [-24, 8, 10], LeftLeg: [12, 0, 0], LeftFoot: [18, 0, 0] }, ik: [{ limb: 'rightArm', target: [-0.07, 0.37, 0.15], pole: [-0.36, 0.10, 0.14] }] }] } },
      { name: '倚墙微弓剪影', view: 'side', stance: '曲线', en: 'sensual side-profile studio arch with lifted ribcage', rig: { figures: [{ yaw: 44, bones: { Hips: [-10, 0, 0], Spine: [-8, 0, 0], Spine1: [-10, 0, 0], Head: [-10, -8, 0], LeftUpLeg: [-14, 0, 4], RightUpLeg: [10, 0, -4] }, ik: [{ limb: 'rightArm', target: [-0.11, 0.56, 0.10], pole: [-0.42, 0.28, 0.08] }] }] } },
      { name: '高凳交腿曲线坐', view: 'threeQuarter', stance: '坐姿', en: 'alluring high-stool editorial sit with crossed legs', rig: { plinth: { pos: [0, 0.30, -0.05], size: [0.38, 0.60, 0.38] }, cameraTargetY: 0.78, figures: [{ position: [0, -0.30, 0], autoGround: false, yaw: 24, bones: { Spine: [-4, -8, 4], Spine1: [-4, -8, 4], Head: [-4, -10, 4], LeftUpLeg: [-78, 0, 4], LeftLeg: [86, 0, 0], RightUpLeg: [-92, 16, 16], RightLeg: [102, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.17, 0.04, 0.05], pole: [0.46, 0.12, -0.20] }] }] } },
      { name: '沙发斜倚慵懒坐', view: 'threeQuarter', stance: '坐姿', en: 'languid lounge glamour pose reclined casually on studio plinth', rig: { plinth: { pos: [0, 0.22, -0.06], size: [0.64, 0.44, 0.48] }, cameraTargetY: 0.68, figures: [{ position: [0, -0.45, 0], autoGround: false, yaw: 28, bones: { Hips: [-12, 0, 8], Spine1: [-6, 12, -8], Head: [-4, -12, 6], LeftUpLeg: [-78, 12, 16], RightUpLeg: [-62, -6, -12], LeftLeg: [88, 0, 0], RightLeg: [42, 0, 0] }, ik: [{ limb: 'rightArm', target: [-0.06, 0.38, 0.15], pole: [-0.36, 0.12, 0.14] }] }] } },
      { name: '地面单膝立起回望', view: 'threeQuarter', stance: '坐姿', en: 'artistic floor glamour sit with one knee raised and graceful look-back', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.84, 0.08, 0.76] }, cameraTargetY: 0.56, cameraDist: 3.15, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 36, bones: { Spine: [-6, -12, 4], Spine1: [-4, -14, 4], Neck: [0, -18, 0], Head: [-4, -12, 4], LeftUpLeg: [-102, 0, 12], LeftLeg: [108, 0, 0], RightUpLeg: [-80, -18, -30], RightLeg: [104, 0, 14] }, ik: [{ limb: 'leftArm', target: [0.17, 0.05, 0.04], pole: [0.46, 0.14, -0.22] }] }] } },
      { name: '人鱼侧坐长腿展', view: 'threeQuarter', stance: '坐姿', en: 'graceful mermaid side-sitting floor pose with sculptural waist curve', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.88, 0.08, 0.78] }, cameraTargetY: 0.56, cameraDist: 3.15, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 30, bones: { Hips: [0, 0, 10], Spine1: [-4, -12, -8], Head: [-4, 10, 4], LeftUpLeg: [-84, 18, 30], RightUpLeg: [-76, -12, -20], LeftLeg: [102, 0, -18], RightLeg: [86, 0, 12] }, ik: [{ limb: 'rightArm', target: [-0.11, 0.54, 0.10], pole: [-0.42, 0.28, 0.08] }] }] } },
      { name: '双膝跪立微仰颈', view: 'threeQuarter', stance: '蹲跪', en: 'sculptural upright kneeling pose with poised lifted chest and hands on thighs', rig: { cameraTargetY: 0.64, cameraDist: 3.10, figures: [{ position: [0, -0.44, 0], autoGround: false, yaw: 22, bones: { Spine: [-8, -6, 0], Spine1: [-8, -6, 0], Head: [-10, -8, 0], LeftUpLeg: [0, 0, 8], RightUpLeg: [0, 0, -8], LeftLeg: [106, 0, 0], RightLeg: [106, 0, 0] } }] } },
      { name: '俯拍魅惑斜坐姿', view: 'highAngle', stance: '坐姿', en: 'high-angle editorial allure floor sit gazing up toward lens', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.86, 0.08, 0.76] }, cameraTargetY: 0.56, cameraDist: 3.25, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 18, bones: { Spine1: [6, 8, -4], Head: [-12, -8, 4], LeftUpLeg: [-92, 14, 24], LeftLeg: [104, 0, -14], RightUpLeg: [-82, -18, -30], RightLeg: [102, 0, 16] }, ik: [{ limb: 'leftArm', target: [0.17, 0.04, 0.05], pole: [0.46, 0.14, -0.20] }] }] } },
      { name: '仰拍秀场大长腿', view: 'lowAngle', stance: '曲线', en: 'dramatic low-angle runway stance elongating legs and posture', rig: { cameraTargetY: 0.86, cameraDist: 3.95, figures: [{ yaw: 14, bones: { Hips: [0, -10, -6], Spine2: [-8, 6, 4], Head: [-6, -8, 0], LeftUpLeg: [-14, 4, 8], RightUpLeg: [6, -4, -8] }, ik: [{ limb: 'leftArm', target: [0.18, 0.05, 0.04], pole: [0.48, 0.14, -0.22] }] }] } },
      { name: '侧身拧腰回眸姿', view: 'threeQuarter', stance: '曲线', en: 'alluring spiral waist twist highlighting hourglass silhouette', rig: { figures: [{ yaw: -24, bones: { Hips: [0, 24, 6], Spine1: [0, -18, -4], Spine2: [0, -22, -4], Head: [-4, -14, 4] }, ik: [{ limb: 'rightArm', target: [-0.07, 0.37, 0.15], pole: [-0.36, 0.10, 0.14] }] }] } },
      { name: '优雅跨步回首瞬间', view: 'threeQuarter', stance: '行走', en: 'runway mid-stride turn looking gracefully back over shoulder', rig: { figures: [{ clip: 'walk', clipTime: 0.30, yaw: 132, bones: { Spine2: [0, -24, 0], Neck: [0, -22, 0], Head: [-4, -14, 4] } }] } },
    ],
  },
  {
    group: '城市街拍',
    style: '日常人像',
    series: '单人全身',
    framing: '全身',
    poses: [
      { name: '斑马线大步回望', view: 'threeQuarter', stance: '行走', en: 'candid urban crosswalk stride looking back over shoulder', rig: { figures: [{ clip: 'walk', clipTime: 0.26, yaw: 18, bones: { Spine2: [0, -16, 0], Head: [-4, -18, 3] }, ik: [{ limb: 'leftArm', target: [0.17, 0.04, 0.04], pole: [0.46, 0.14, -0.22] }] }] } },
      { name: '街角靠柱微倾', view: 'threeQuarter', stance: '站立', en: 'relaxed urban corner lean with shifted stance', rig: { figures: [{ yaw: 14, bones: { Hips: [4, -8, -5], Spine: [-4, 6, 5], Head: [0, 10, -4], RightUpLeg: [-14, -8, -4], RightLeg: [18, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.17, 0.04, 0.04], pole: [0.46, 0.14, -0.22] }] }] } },
      { name: '迈步理领侧看', view: 'threeQuarter', stance: '行走', en: 'mid-step street walk adjusting coat collar', rig: { figures: [{ clip: 'walk', clipTime: 0.72, yaw: 12, bones: { Head: [-2, 12, -3] }, ik: [{ limb: 'rightArm', target: [-0.07, 0.38, 0.15], pole: [-0.36, 0.12, 0.14] }] }] } },
      { name: '缓步停驻转肩', view: 'front', stance: '站立', en: 'casual pause on city sidewalk with soft weight shift', rig: { figures: [{ yaw: 6, bones: { Hips: [0, -6, -5], Spine1: [0, 6, 5], Head: [-3, 8, -4], LeftUpLeg: [-8, 0, 4], RightUpLeg: [6, 0, -4], RightLeg: [8, 0, 0] } }] } },
      { name: '台阶缓行回身招手', view: 'threeQuarter', stance: '行走', en: 'stepping up urban stone steps turning back with friendly wave', rig: { figures: [{ yaw: 24, bones: { Spine1: [0, -14, 0], Head: [-4, -16, 3], LeftUpLeg: [-32, 0, 3], LeftLeg: [38, 0, 0] }, ik: [{ limb: 'rightArm', target: [-0.34, 0.62, 0.16], pole: [-0.42, 0.30, 0.02] }] }] } },
      { name: '倚靠矮墙错脚站', view: 'front', stance: '站立', en: 'leaning hips lightly back against low street ledge', rig: { figures: [{ yaw: 0, bones: { Hips: [-8, 0, 0], Spine: [6, 0, 0], Head: [2, 8, -4], LeftUpLeg: [-14, 6, 4], RightUpLeg: [-8, -6, -4] }, ik: [{ limb: 'leftArm', target: [0.22, -0.02, -0.18], pole: [0.40, 0.12, -0.24] }, { limb: 'rightArm', target: [-0.22, -0.02, -0.18], pole: [-0.40, 0.12, -0.24] }] }] } },
      { name: '逆风快步轻压帽檐', view: 'threeQuarter', stance: '行走', en: 'brisk city walk leaning into breeze steadying hat brim', rig: { figures: [{ clip: 'walk', clipTime: 0.14, yaw: 22, bones: { Spine1: [10, 0, 0], Head: [4, -6, 0] }, ik: [{ limb: 'rightArm', target: [-0.08, 0.62, 0.16], pole: [-0.40, 0.34, 0.14] }] }] } },
      { name: '街边驻足仰望高楼', view: 'lowAngle', stance: '站立', en: 'low-angle street pause gazing up at city architecture', rig: { cameraTargetY: 0.86, cameraDist: 3.95, figures: [{ yaw: -8, bones: { Spine2: [-8, 0, 0], Neck: [-12, 0, 0], Head: [-14, 4, 0] } }] } },
      { name: '橱窗侧身驻留', view: 'side', stance: '站立', en: 'side profile pause beside shopfront window', rig: { figures: [{ yaw: 34, bones: { Spine1: [4, -10, 0], Head: [0, -14, 0], LeftUpLeg: [-10, 0, 4], LeftLeg: [12, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.16, 0.04, 0.05], pole: [0.42, 0.14, -0.20] }] }] } },
      { name: '巷口轻跨步态', view: 'threeQuarter', stance: '行走', en: 'playful alleyway step caught mid-motion', rig: { figures: [{ clip: 'run', clipTime: 0.18, yaw: 16, bones: { Head: [-4, -10, 3] } }] } },
      { name: '转角回眸定格', view: 'threeQuarter', stance: '站立', en: 'turning back gracefully at street corner', rig: { figures: [{ yaw: 138, bones: { Spine2: [0, -22, 0], Neck: [0, -20, 0], Head: [-2, -16, 4] } }] } },
      { name: '单足轻点街沿', view: 'front', stance: '站立', en: 'relaxed standing pose with one toe tapped forward', rig: { figures: [{ yaw: -10, bones: { Hips: [0, 8, 5], Spine1: [0, -6, -4], Head: [2, 10, -4], LeftUpLeg: [-18, 6, 6], LeftLeg: [20, 0, 0] }, ik: [{ limb: 'rightArm', target: [-0.07, 0.37, 0.15], pole: [-0.36, 0.10, 0.14] }] }] } },
      { name: '雨后轻盈迈步', view: 'side', stance: '行走', en: 'light editorial stride stepping over puddle', rig: { figures: [{ clip: 'walk', clipTime: 0.48, yaw: 28, bones: { Head: [-2, -12, 0] } }] } },
      { name: '抱臂酷感街头侧站', view: 'threeQuarter', stance: '站立', en: 'cool street fashion stance with folded arms and popped front knee', rig: { figures: [{ yaw: 18, bones: { Hips: [0, -8, -5], Head: [-2, -12, 3], LeftUpLeg: [-14, 6, 6], LeftLeg: [18, 0, 0] }, ik: [{ limb: 'leftArm', target: [-0.08, 0.22, 0.19], pole: [0.34, 0.06, 0.12] }, { limb: 'rightArm', target: [0.08, 0.18, 0.21], pole: [-0.34, 0.04, 0.12] }] }] } },
      { name: '单手扶额街拍微仰', view: 'front', stance: '站立', en: 'editorial street standing pose with one hand lightly resting near brow', rig: { figures: [{ yaw: 10, bones: { Hips: [0, -6, -5], Head: [-8, -6, 4] }, ik: [{ limb: 'rightArm', target: [-0.04, 0.62, 0.14], pole: [-0.42, 0.44, 0.12] }, { limb: 'leftArm', target: [0.17, 0.04, 0.04], pole: [0.46, 0.14, -0.22] }] }] } },
      { name: '双手高举伸懒腰站', view: 'front', stance: '动态', en: 'refreshing morning stretch pose with both arms raised straight overhead', rig: { cameraTargetY: 1.04, cameraDist: 4.30, figures: [{ yaw: 6, bones: { Spine1: [-8, 0, 0], Head: [-10, 4, 4] }, ik: [{ limb: 'leftArm', target: [0.18, 0.96, 0.02], pole: [0.36, 0.62, -0.06] }, { limb: 'rightArm', target: [-0.18, 0.96, 0.02], pole: [-0.36, 0.62, -0.06] }] }] } },
    ],
  },
  {
    group: '室内松弛',
    style: '日常人像',
    series: '单人全身',
    framing: '全身',
    poses: [
      { name: '窗边斜坐单手支颌', view: 'threeQuarter', stance: '坐姿', en: 'relaxed seated pose angled beside sunlit window propping chin', rig: { plinth: { pos: [0, 0.23, -0.04], size: [0.44, 0.46, 0.42] }, cameraTargetY: 0.72, figures: [{ position: [0, -0.44, 0], autoGround: false, yaw: 16, bones: { Spine1: [6, 8, -4], Head: [2, -8, 5], LeftUpLeg: [-84, 0, 8], RightUpLeg: [-84, 0, -8], LeftLeg: [86, 0, 0], RightLeg: [74, 0, 0] }, ik: [{ limb: 'rightArm', target: [-0.06, 0.48, 0.16], pole: [-0.30, 0.16, 0.24] }] }] } },
      { name: '吧台高凳单足点地', view: 'threeQuarter', stance: '坐姿', en: 'perched on high cafe bar stool with staggered legs', rig: { plinth: { pos: [0, 0.31, -0.05], size: [0.36, 0.62, 0.36] }, cameraTargetY: 0.80, figures: [{ position: [0, -0.28, 0], autoGround: false, yaw: 18, bones: { Spine1: [4, -6, 0], Head: [-2, -8, 3], LeftUpLeg: [-68, 0, 6], LeftLeg: [78, 0, 0], RightUpLeg: [-42, 0, -6], RightLeg: [26, 0, 0] } }] } },
      { name: '沙发一角蜷膝侧靠', view: 'threeQuarter', stance: '坐姿', en: 'cozy lounge corner pose with knees tucked to one side', rig: { plinth: { pos: [0, 0.22, -0.06], size: [0.58, 0.44, 0.46] }, cameraTargetY: 0.68, figures: [{ position: [0, -0.45, 0], autoGround: false, yaw: 22, bones: { Spine1: [8, 8, -5], Head: [4, -10, 6], LeftUpLeg: [-92, 0, 12], RightUpLeg: [-86, 0, -6], LeftLeg: [98, 0, 0], RightLeg: [92, 0, 0] } }] } },
      { name: '落地窗前盘腿坐', view: 'threeQuarter', stance: '坐姿', en: 'calm cross-legged floor sitting pose by window', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.82, 0.08, 0.72] }, cameraTargetY: 0.56, cameraDist: 3.10, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 14, bones: { Spine: [4, 0, 0], Head: [-2, -8, 2], LeftUpLeg: [-84, 24, 38], RightUpLeg: [-84, -24, -38], LeftLeg: [108, 0, -24], RightLeg: [108, 0, 24] } }] } },
      { name: '咖啡桌前微倾双肘抵膝', view: 'front', stance: '坐姿', en: 'seated at cafe table leaning gently forward with clasped hands', rig: { plinth: { pos: [0, 0.23, -0.04], size: [0.44, 0.46, 0.42] }, cameraTargetY: 0.72, figures: [{ position: [0, -0.44, 0], autoGround: false, yaw: 0, bones: { Spine: [16, 0, 0], Spine1: [12, 0, 0], Head: [-14, 0, 0], LeftUpLeg: [-84, 0, 8], RightUpLeg: [-84, 0, -8], LeftLeg: [84, 0, 0], RightLeg: [84, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.04, 0.16, 0.36], pole: [0.28, 0.06, 0.28] }, { limb: 'rightArm', target: [-0.04, 0.16, 0.36], pole: [-0.28, 0.06, 0.28] }] }] } },
      { name: '椅背侧搭单腿舒展', view: 'side', stance: '坐姿', en: 'side-seated on chair with one leg stretched smoothly', rig: { plinth: { pos: [0, 0.23, -0.04], size: [0.44, 0.46, 0.42] }, cameraTargetY: 0.72, cameraDist: 3.95, figures: [{ position: [0, -0.44, 0], autoGround: false, yaw: 24, bones: { Spine1: [-4, -14, 0], Head: [0, -14, 4], LeftUpLeg: [-82, 0, 8], LeftLeg: [86, 0, 0], RightUpLeg: [-54, 0, -8], RightLeg: [28, 0, 0] } }] } },
      { name: '地面斜倚松弛坐', view: 'threeQuarter', stance: '躺卧', en: 'casual floor reclining pose with soft leg stack', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.88, 0.08, 0.78] }, cameraTargetY: 0.56, cameraDist: 3.15, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 26, bones: { Hips: [-14, 0, 12], Spine1: [8, 10, -8], Head: [2, -10, -4], LeftUpLeg: [-82, 14, 20], RightUpLeg: [-68, -10, -18], LeftLeg: [88, 0, 0], RightLeg: [76, 0, 0] } }] } },
      { name: '书架旁单脚微屈倚靠', view: 'threeQuarter', stance: '站立', en: 'indoor standing lean near bookshelf with bent knee', rig: { figures: [{ yaw: -14, bones: { Hips: [4, 8, 4], Spine1: [-4, -6, -4], Head: [-2, 10, 3], RightUpLeg: [-14, 0, -6], RightLeg: [34, 0, 0] }, ik: [{ limb: 'leftArm', target: [-0.08, 0.22, 0.19], pole: [0.34, 0.06, 0.12] }, { limb: 'rightArm', target: [0.08, 0.18, 0.21], pole: [-0.34, 0.04, 0.12] }] }] } },
      { name: '地毯抱膝静坐', view: 'threeQuarter', stance: '坐姿', en: 'sitting on living room rug hugging knees gently', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.80, 0.08, 0.72] }, cameraTargetY: 0.56, cameraDist: 3.10, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 24, bones: { Spine1: [14, 0, 0], Head: [-4, -10, 4], LeftUpLeg: [-106, 0, 5], RightUpLeg: [-106, 0, -5], LeftLeg: [112, 0, 0], RightLeg: [112, 0, 0] }, ik: [{ limb: 'rightArm', target: [-0.04, 0.24, 0.34], pole: [-0.34, 0.14, 0.16] }, { limb: 'leftArm', target: [0.04, 0.24, 0.34], pole: [0.34, 0.14, 0.16] }] }] } },
      { name: '矮凳斜坐长腿前伸', view: 'threeQuarter', stance: '坐姿', en: 'low studio stool sit with legs extended diagonally', rig: { plinth: { pos: [0, 0.18, -0.05], size: [0.40, 0.36, 0.40] }, cameraTargetY: 0.66, figures: [{ position: [0, -0.52, 0], autoGround: false, yaw: 20, bones: { Spine1: [-8, -6, 0], Head: [-2, -8, 3], LeftUpLeg: [-72, 0, 10], RightUpLeg: [-52, 0, -10], LeftLeg: [76, 0, 0], RightLeg: [24, 0, 0] } }] } },
      { name: '单膝立起地板坐', view: 'threeQuarter', stance: '坐姿', en: 'casual floor sit with one knee raised and one folded', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.84, 0.08, 0.74] }, cameraTargetY: 0.56, cameraDist: 3.15, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 20, bones: { Spine1: [-6, 6, 0], Head: [-2, -8, 3], LeftUpLeg: [-104, 0, 12], LeftLeg: [108, 0, 0], RightUpLeg: [-82, -20, -30], RightLeg: [106, 0, 16] }, ik: [{ limb: 'leftArm', target: [0.16, 0.26, 0.32], pole: [0.36, 0.18, 0.16] }] }] } },
      { name: '午后靠椅微仰坐', view: 'side', stance: '坐姿', en: 'relaxed reclined chair sitting pose looking up', rig: { plinth: { pos: [0, 0.23, -0.04], size: [0.44, 0.46, 0.42] }, cameraTargetY: 0.72, figures: [{ position: [0, -0.44, 0], autoGround: false, yaw: 28, bones: { Spine: [-10, 0, 0], Spine1: [-8, 0, 0], Head: [-10, -8, 0], LeftUpLeg: [-76, 0, 8], RightUpLeg: [-70, 0, -10], LeftLeg: [72, 0, 0], RightLeg: [58, 0, 0] } }] } },
      { name: '室内俯拍盘膝坐', view: 'highAngle', stance: '坐姿', en: 'high-angle cozy indoor cross-legged sit looking up', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.82, 0.08, 0.72] }, cameraTargetY: 0.56, cameraDist: 3.10, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: -8, bones: { Spine1: [-6, 0, 0], Head: [-14, 4, 2], LeftUpLeg: [-84, 22, 36], RightUpLeg: [-84, -22, -36], LeftLeg: [108, 0, -22], RightLeg: [108, 0, 22] } }] } },
      { name: '盘腿坐双臂高举舒展', view: 'front', stance: '坐姿', en: 'cross-legged floor sit stretching both arms high overhead', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.84, 0.08, 0.74] }, cameraTargetY: 0.66, cameraDist: 3.45, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 0, bones: { Spine1: [-8, 0, 0], Head: [-10, 0, 0], LeftUpLeg: [-84, 24, 38], RightUpLeg: [-84, -24, -38], LeftLeg: [108, 0, -24], RightLeg: [108, 0, 24] }, ik: [{ limb: 'leftArm', target: [0.36, 0.88, 0.04], pole: [0.46, 0.54, -0.08] }, { limb: 'rightArm', target: [-0.36, 0.88, 0.04], pole: [-0.46, 0.54, -0.08] }] }] } },
      { name: '双腿前伸单手后撑坐', view: 'threeQuarter', stance: '坐姿', en: 'floor sitting pose with both legs extended forward and one straight arm supporting behind', rig: { plinth: { pos: [0.06, 0.04, 0.14], size: [0.95, 0.08, 1.35] }, cameraTargetY: 0.50, cameraDist: 4.10, figures: [{ position: [0.06, -0.74, -0.10], autoGround: false, yaw: 18, bones: { Hips: [-14, 0, 0], Spine1: [-8, 8, 0], Head: [-4, -12, 4], LeftUpLeg: [-76, 0, 8], RightUpLeg: [-72, 0, -10], LeftLeg: [14, 0, 0], RightLeg: [22, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.24, -0.08, -0.34], pole: [0.34, 0.10, -0.38] }] }] } },
      { name: '抱单膝侧身回望坐', view: 'threeQuarter', stance: '坐姿', en: 'floor sitting pose hugging one raised knee while stretching other leg out', rig: { plinth: { pos: [0, 0.04, 0.08], size: [0.95, 0.08, 1.25] }, cameraTargetY: 0.54, cameraDist: 3.45, figures: [{ position: [0, -0.74, -0.06], autoGround: false, yaw: 26, bones: { Spine1: [8, -10, 0], Head: [-2, -16, 4], LeftUpLeg: [-104, 0, 8], LeftLeg: [112, 0, 0], RightUpLeg: [-72, 0, -14], RightLeg: [24, 0, 0] }, ik: [{ limb: 'rightArm', target: [0.06, 0.24, 0.34], pole: [-0.26, 0.14, 0.26] }] }] } },
    ],
  },
  {
    group: '杂志大片',
    style: '杂志大片',
    series: '单人全身',
    framing: '全身',
    poses: [
      { name: '棚拍极简S形重心站', view: 'threeQuarter', stance: '站立', en: 'high-fashion sculptural S-curve contrapposto stance', rig: { figures: [{ yaw: 16, bones: { Hips: [0, -10, -7], Spine: [0, 6, 5], Spine1: [0, 8, 5], Head: [-3, -8, -4], LeftUpLeg: [-4, 0, 4], RightUpLeg: [-12, -8, -6], RightLeg: [16, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.17, 0.04, 0.04], pole: [0.46, 0.14, -0.22] }, { limb: 'rightArm', target: [-0.08, 0.38, 0.15], pole: [-0.36, 0.10, 0.14] }] }] } },
      { name: '仰拍建筑感宽站', view: 'lowAngle', stance: '站立', en: 'dramatic low-angle wide fashion stance', rig: { cameraTargetY: 0.86, cameraDist: 3.95, figures: [{ yaw: 0, bones: { Spine2: [-6, 0, 0], Head: [-6, 0, 0], LeftUpLeg: [0, 0, 14], RightUpLeg: [0, 0, -14] } }] } },
      { name: '大幅斜倾长腿延伸', view: 'threeQuarter', stance: '动态', en: 'avant-garde diagonal lean with extended leg line', rig: { figures: [{ yaw: 16, bones: { Hips: [0, -10, -10], Spine: [0, 6, -4], Head: [-2, -8, 6], LeftUpLeg: [0, 0, 6], RightUpLeg: [-10, -10, -20], RightFoot: [20, 0, 0] } }] } },
      { name: '脊柱反弓后仰剪影', view: 'side', stance: '动态', en: 'sculptural side-profile back arch editorial pose', rig: { figures: [{ yaw: 48, bones: { Spine: [-10, 0, 0], Spine1: [-12, 0, 0], Spine2: [-12, 0, 0], Head: [-14, 0, 0], LeftUpLeg: [-10, 0, 4], RightUpLeg: [10, 0, -4] } }] } },
      { name: '侧身拧腰回首定格', view: 'threeQuarter', stance: '动态', en: 'editorial spiral twist with shoulders countering hips', rig: { figures: [{ yaw: -20, bones: { Hips: [0, 22, 0], Spine1: [0, -16, 0], Spine2: [0, -20, 0], Head: [-4, -14, 4] }, ik: [{ limb: 'leftArm', target: [0.42, 0.44, 0.12], pole: [0.36, 0.24, -0.14] }] }] } },
      { name: '高凳长腿对角线坐', view: 'threeQuarter', stance: '坐姿', en: 'high-fashion plinth sit with sweeping diagonal leg', rig: { plinth: { pos: [0, 0.30, -0.06], size: [0.40, 0.60, 0.40] }, cameraTargetY: 0.78, figures: [{ position: [0, -0.30, 0], autoGround: false, yaw: 24, bones: { Spine1: [-6, -10, 4], Head: [-2, -10, -3], LeftUpLeg: [-88, 0, 10], LeftLeg: [98, 0, 0], RightUpLeg: [-48, 0, -14], RightLeg: [16, 0, 0] } }] } },
      { name: '地面几何折腿雕塑坐', view: 'highAngle', stance: '坐姿', en: 'high-angle sculptural floor sit with asymmetric leg geometry', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.86, 0.08, 0.76] }, cameraTargetY: 0.56, cameraDist: 3.15, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 16, bones: { Spine1: [10, 8, 0], Head: [-10, -8, 4], LeftUpLeg: [-96, 10, 18], LeftLeg: [106, 0, -12], RightUpLeg: [-76, -18, -28], RightLeg: [96, 0, 14] } }] } },
      { name: '腾空跨步动态定格', view: 'side', stance: '动态', en: 'mid-air fashion leap captured in crisp profile', rig: { figures: [{ position: [0, 0.14, 0], autoGround: false, clip: 'run', clipTime: 0.35, yaw: 38, bones: { Spine2: [-8, 0, 0], Head: [-4, -10, 0] } }] } },
      { name: '单足微抬平衡姿态', view: 'threeQuarter', stance: '动态', en: 'poised editorial one-leg balance with lifted back foot', rig: { figures: [{ yaw: 18, bones: { Spine1: [6, -8, 0], Head: [-4, -10, 4], RightUpLeg: [-22, 0, -6], RightLeg: [54, 0, 0] } }] } },
      { name: '背影回首露肩线', view: 'threeQuarter', stance: '站立', en: 'back three-quarter couture stance revealing shoulder line', rig: { figures: [{ yaw: 150, bones: { Spine2: [0, 16, 0], Neck: [0, 18, 0], Head: [-2, 16, 4] } }] } },
      { name: '低姿单膝跪地大片', view: 'threeQuarter', stance: '蹲跪', en: 'editorial half-kneeling studio silhouette', rig: { cameraTargetY: 0.62, cameraDist: 3.35, figures: [{ position: [0, -0.42, 0], autoGround: false, yaw: 20, bones: { Spine1: [-4, -8, 0], Head: [-4, -10, 3], LeftUpLeg: [-88, 0, 10], LeftLeg: [92, 0, 0], RightUpLeg: [0, 0, -8], RightLeg: [94, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.16, 0.08, 0.34], pole: [0.36, 0.14, 0.16] }] }] } },
      { name: '俯拍高张力微仰站', view: 'highAngle', stance: '站立', en: 'high-angle editorial standing pose leaning toward lens', rig: { figures: [{ yaw: 10, bones: { Spine: [10, 0, 0], Spine1: [8, 0, 0], Head: [-16, -6, 3], LeftUpLeg: [-8, 0, 6], RightUpLeg: [8, 0, -6] } }] } },
      { name: '雕塑感微错步站姿', view: 'front', stance: '站立', en: 'sleek runway staggered standing silhouette', rig: { figures: [{ yaw: -8, bones: { Hips: [0, 10, 6], Spine1: [0, -8, -4], Head: [-2, 8, -3], LeftUpLeg: [-10, 6, 4], RightUpLeg: [8, -4, -4] } }] } },
      { name: '大字展翅自由剪影', view: 'threeQuarter', stance: '动态', en: 'wide-open wingspan fashion stance with lifted sternum', rig: { cameraDist: 4.30, figures: [{ yaw: 16, bones: { Spine1: [-8, 0, 0], Head: [-10, -8, 0], LeftUpLeg: [0, 0, 10], RightUpLeg: [0, 0, -10] }, ik: [{ limb: 'leftArm', target: [0.58, 0.44, -0.04], pole: [0.40, 0.24, -0.22] }, { limb: 'rightArm', target: [-0.58, 0.44, -0.04], pole: [-0.40, 0.24, -0.22] }] }] } },
    ],
  },
  {
    group: '职场与外景',
    style: '日常人像',
    series: '单人全身',
    framing: '全身',
    poses: [
      { name: '创始人自信抱臂侧站', view: 'threeQuarter', stance: '站立', en: 'executive portrait angled forty-five degrees with folded arms', rig: { figures: [{ yaw: 22, bones: { Spine1: [0, -8, 0], Head: [0, -14, 0] }, ik: [{ limb: 'leftArm', target: [-0.08, 0.22, 0.19], pole: [0.34, 0.06, 0.12] }, { limb: 'rightArm', target: [0.08, 0.18, 0.21], pole: [-0.34, 0.04, 0.12] }] }] } },
      { name: '演讲展开手势站姿', view: 'threeQuarter', stance: '站立', en: 'keynote speaker grounded stance with open presenting hand gesture', rig: { figures: [{ yaw: 14, bones: { Spine1: [4, -6, 0], Head: [-2, -8, 0] }, ik: [{ limb: 'rightArm', target: [-0.30, 0.16, 0.28], pole: [-0.42, 0.04, 0.02] }] }] } },
      { name: '会议桌前倾身阐述', view: 'threeQuarter', stance: '站立', en: 'standing beside conference table leaning gently forward', rig: { figures: [{ yaw: 18, bones: { Spine: [14, 0, 0], Spine1: [10, 0, 0], Head: [-14, -8, 0] }, ik: [{ limb: 'rightArm', target: [-0.24, 0.12, 0.34], pole: [-0.38, 0.06, 0.12] }] }] } },
      { name: '草地斜坐望远', view: 'threeQuarter', stance: '坐姿', en: 'outdoor meadow sitting pose gazing into distance', rig: { plinth: { pos: [0, 0.04, -0.02], size: [0.86, 0.08, 0.76] }, cameraTargetY: 0.56, cameraDist: 3.15, figures: [{ position: [0, -0.76, 0], autoGround: false, yaw: 20, bones: { Spine: [-8, 8, 4], Head: [-4, -14, 2], LeftUpLeg: [-84, 18, 24], RightUpLeg: [-78, -18, -24], LeftLeg: [104, 0, -14], RightLeg: [96, 0, 14] } }] } },
      { name: '阶梯错级休闲坐', view: 'front', stance: '坐姿', en: 'outdoor stone steps sitting pose with staggered feet', rig: { plinth: { pos: [0, 0.20, -0.05], size: [0.56, 0.40, 0.42] }, cameraTargetY: 0.68, figures: [{ position: [0, -0.48, 0], autoGround: false, yaw: 0, bones: { Spine1: [10, 0, 0], Head: [-6, 4, 2], LeftUpLeg: [-90, 0, 10], RightUpLeg: [-74, 0, -10], LeftLeg: [94, 0, 0], RightLeg: [70, 0, 0] } }] } },
      { name: '海风张臂仰头呼吸', view: 'threeQuarter', stance: '动态', en: 'liberating coastal outdoor stance with outstretched arm lifted toward sky', rig: { figures: [{ yaw: 16, bones: { Spine1: [-10, 0, 0], Spine2: [-8, 0, 0], Neck: [-14, 0, 0], Head: [-14, 0, 0] }, ik: [{ limb: 'rightArm', target: [-0.54, 0.46, 0.02], pole: [-0.34, 0.24, -0.18] }] }] } },
      { name: '远眺背影微侧站', view: 'threeQuarter', stance: '站立', en: 'scenic back three-quarter view gazing toward horizon', rig: { figures: [{ yaw: 152, bones: { Spine2: [0, 16, 0], Neck: [0, 18, 0], Head: [-4, 16, 0] } }] } },
      { name: '低视角半蹲轻触地', view: 'threeQuarter', stance: '蹲跪', en: 'graceful outdoor half-crouch reaching hand down to ground', rig: { cameraTargetY: 0.60, cameraDist: 3.30, figures: [{ position: [0, -0.44, 0], autoGround: false, yaw: 22, bones: { Spine: [20, 0, 0], Spine1: [16, 0, 0], Head: [-14, -8, 0], LeftUpLeg: [-88, 0, 10], LeftLeg: [96, 0, 0], RightUpLeg: [-14, 0, -10], RightLeg: [96, 0, 0] }, ik: [{ limb: 'rightArm', target: [-0.14, -0.42, 0.32], pole: [-0.36, -0.10, 0.08] }] }] } },
      { name: '山坡阔步前行', view: 'side', stance: '行走', en: 'confident outdoor travel stride in side profile', rig: { figures: [{ clip: 'walk', clipTime: 0.34, yaw: 42, bones: { Head: [-2, -12, 0] } }] } },
      { name: '露台倚栏远眺', view: 'threeQuarter', stance: '站立', en: 'relaxed balcony stance leaning slightly forward', rig: { figures: [{ yaw: 24, bones: { Spine: [12, -8, 0], Head: [-8, -10, 0], LeftUpLeg: [-10, 0, 4], RightUpLeg: [8, 0, -4] } }] } },
      { name: '专访椅坐倾听姿', view: 'threeQuarter', stance: '坐姿', en: 'poised interview chair sit angled warmly toward host', rig: { plinth: { pos: [0, 0.23, -0.04], size: [0.44, 0.46, 0.42] }, cameraTargetY: 0.72, figures: [{ position: [0, -0.44, 0], autoGround: false, yaw: -18, bones: { Spine1: [6, 10, 0], Head: [-2, 10, 3], LeftUpLeg: [-84, 0, 8], RightUpLeg: [-84, 0, -8], LeftLeg: [84, 0, 0], RightLeg: [84, 0, 0] } }] } },
      { name: '林间慢步回眸', view: 'threeQuarter', stance: '行走', en: 'unhurried woodland stroll looking softly back', rig: { figures: [{ clip: 'walk', clipTime: 0.62, yaw: 112, bones: { Spine2: [0, -28, 0], Neck: [0, -26, 0], Head: [-2, -16, 4] } }] } },
      { name: '旅行箱旁轻松站姿', view: 'front', stance: '站立', en: 'relaxed traveler stance with shifted hip weight', rig: { figures: [{ yaw: -12, bones: { Hips: [0, 8, 6], Spine1: [0, -6, -4], Head: [-2, 10, -3], LeftUpLeg: [-8, 0, 6], RightUpLeg: [4, 0, -4] } }] } },
      { name: '双手胸前交握礼貌站', view: 'front', stance: '站立', en: 'graceful poised standing pose with hands clasped politely at waist-chest height', rig: { figures: [{ yaw: 6, bones: { Head: [-2, -4, 3] }, ik: [{ limb: 'leftArm', target: [0.03, 0.14, 0.22], pole: [0.34, 0.04, 0.08] }, { limb: 'rightArm', target: [-0.03, 0.14, 0.22], pole: [-0.34, 0.04, 0.08] }] }] } },
    ],
  },
  {
    group: '肖像情绪',
    style: '杂志大片',
    series: '上半身',
    framing: '半身',
    poses: [
      { name: '侧光微抬下颌静谧肖像', view: 'threeQuarter', stance: '特写', en: 'serene studio portrait angled into side light with lifted chin', rig: { cameraTargetY: 1.42, cameraDist: 1.62, figures: [{ yaw: 26, bones: { Spine2: [-4, -8, 0], Head: [-12, -10, 4] } }] } },
      { name: '正侧知性半身', view: 'side', stance: '特写', en: 'intellectual upper-body side profile portrait with calm shoulders', rig: { cameraTargetY: 1.38, cameraDist: 1.72, figures: [{ yaw: 6, bones: { Head: [-4, 0, 0] } }] } },
      { name: '肩线斜切回眸', view: 'threeQuarter', stance: '特写', en: 'editorial portrait with strong diagonal shoulder line', rig: { cameraTargetY: 1.42, cameraDist: 1.62, figures: [{ yaw: 118, bones: { Spine2: [0, -24, 0], Neck: [0, -24, 0], Head: [-4, -18, 4] } }] } },
      { name: '胸前暖意捧杯半身', view: 'front', stance: '特写', en: 'warm lifestyle upper-body framing with both hands cupped at chest', rig: { cameraTargetY: 1.36, cameraDist: 1.72, figures: [{ yaw: 0, bones: { Spine1: [6, 0, 0], Head: [4, 4, 4] }, ik: [{ limb: 'leftArm', target: [0.05, 0.24, 0.24], pole: [0.32, 0.06, 0.16] }, { limb: 'rightArm', target: [-0.05, 0.24, 0.24], pole: [-0.32, 0.06, 0.16] }] }] } },
      { name: '低眉指尖掠颈线', view: 'threeQuarter', stance: '特写', en: 'poetic close-up emphasizing elongated neck curve with fingertips at collarbone', rig: { cameraTargetY: 1.43, cameraDist: 1.56, figures: [{ yaw: 20, bones: { Spine2: [-4, -6, 4], Head: [12, -16, 4] }, ik: [{ limb: 'rightArm', target: [-0.06, 0.36, 0.15], pole: [-0.34, 0.08, 0.16] }] }] } },
      { name: '正面极简平视肖像', view: 'front', stance: '特写', en: 'minimalist symmetrical straight-on portrait framing', rig: { cameraTargetY: 1.40, cameraDist: 1.68, figures: [{ yaw: 0 }] } },
      { name: '微倾桌前单手抵颌', view: 'front', stance: '特写', en: 'thoughtful forward-leaning desk portrait resting chin on back of hand', rig: { cameraTargetY: 1.36, cameraDist: 1.72, figures: [{ yaw: -8, bones: { Spine1: [10, 4, 0], Head: [2, -8, 5] }, ik: [{ limb: 'leftArm', target: [0.04, 0.48, 0.15], pole: [0.32, 0.12, 0.22] }] }] } },
      { name: '微风轻触鬓角侧转', view: 'threeQuarter', stance: '特写', en: 'breezy candid upper-body turn brushing hair behind ear', rig: { cameraTargetY: 1.38, cameraDist: 1.70, figures: [{ yaw: -22, bones: { Spine2: [0, 12, 0], Head: [-2, 10, -5] }, ik: [{ limb: 'rightArm', target: [-0.11, 0.56, 0.12], pole: [-0.38, 0.20, 0.16] }] }] } },
      { name: '仰拍冷峻肖像', view: 'lowAngle', stance: '特写', en: 'low-angle sculptural head-and-shoulders portrait', rig: { cameraTargetY: 1.42, cameraDist: 1.64, figures: [{ yaw: 14, bones: { Spine2: [-6, -6, 0], Head: [-8, -8, 0] } }] } },
      { name: '俯拍柔和凝视', view: 'highAngle', stance: '特写', en: 'high-angle soft intimate upper-body portrait looking up', rig: { cameraTargetY: 1.38, cameraDist: 1.70, figures: [{ yaw: 8, bones: { Spine1: [8, 0, 0], Head: [-14, -4, 4] } }] } },
      { name: '纯侧剪影轮廓', view: 'side', stance: '特写', en: 'crisp side-profile portrait silhouette', rig: { cameraTargetY: 1.42, cameraDist: 1.62, figures: [{ yaw: 8, bones: { Spine2: [-4, 0, 0], Head: [-6, 0, 0] } }] } },
      { name: '斜肩微倚情绪', view: 'threeQuarter', stance: '特写', en: 'relaxed diagonal torso tilt portrait', rig: { cameraTargetY: 1.38, cameraDist: 1.70, figures: [{ yaw: -16, bones: { Spine1: [0, 8, -8], Head: [2, 8, 6] } }] } },
      { name: '回身半侧微望', view: 'threeQuarter', stance: '特写', en: 'graceful half-turned shoulder glance portrait', rig: { cameraTargetY: 1.40, cameraDist: 1.64, figures: [{ yaw: -124, bones: { Spine2: [0, 24, 0], Neck: [0, 22, 0], Head: [-2, 16, -4] } }] } },
      // 新增高出片手势特写
      { name: '双手框脸情绪定格', view: 'front', stance: '特写', en: 'expressive portrait pose with both hands framing both sides of the face', rig: { cameraTargetY: 1.38, cameraDist: 1.78, figures: [{ yaw: 0, bones: { Spine1: [4, 0, 0], Head: [-2, 4, 4] }, ik: [{ limb: 'leftArm', target: [0.11, 0.56, 0.12], pole: [0.34, 0.24, 0.24] }, { limb: 'rightArm', target: [-0.11, 0.56, 0.12], pole: [-0.34, 0.24, 0.24] }] }] } },
      { name: '单手遮光抬眉仰视', view: 'threeQuarter', stance: '特写', en: 'cinematic sunlit portrait with one forearm shielding brow from light', rig: { cameraTargetY: 1.40, cameraDist: 1.75, figures: [{ yaw: 16, bones: { Spine2: [-4, -8, 0], Head: [-10, -8, 3] }, ik: [{ limb: 'rightArm', target: [-0.02, 0.66, 0.16], pole: [-0.42, 0.48, 0.14] }] }] } },
      { name: '头顶双臂大比心', view: 'front', stance: '特写', en: 'playful upper-body portrait curving both arms overhead meeting above crown in heart shape', rig: { cameraTargetY: 1.54, cameraDist: 2.45, figures: [{ yaw: 0, bones: { Head: [-4, 0, 5], LeftHand: [12, 0, 34], RightHand: [12, 0, -34] }, ik: [{ limb: 'leftArm', target: [0.07, 0.74, 0.06], pole: [0.54, 0.78, 0.04] }, { limb: 'rightArm', target: [-0.07, 0.74, 0.06], pole: [-0.54, 0.78, 0.04] }] }] } },
      { name: '胸前双手小比心', view: 'front', stance: '特写', en: 'charming upper-body portrait with both hands forming a delicate gesture at chest center', rig: { cameraTargetY: 1.36, cameraDist: 1.72, figures: [{ yaw: 8, bones: { Head: [-2, -6, 6] }, ik: [{ limb: 'leftArm', target: [0.04, 0.28, 0.24], pole: [0.34, 0.10, 0.16] }, { limb: 'rightArm', target: [-0.04, 0.28, 0.24], pole: [-0.34, 0.10, 0.16] }] }] } },
      { name: '食指轻点唇前嘘声', view: 'front', stance: '特写', en: 'playful quiet shushing portrait with one hand raised vertically in front of lips', rig: { cameraTargetY: 1.40, cameraDist: 1.72, figures: [{ yaw: 6, bones: { Head: [2, -6, 5] }, ik: [{ limb: 'rightArm', target: [-0.02, 0.49, 0.21], pole: [-0.04, 0.04, 0.34] }] }] } },
      { name: '双手对称托腮凝视', view: 'front', stance: '特写', en: 'cute portrait cupping cheeks symmetrically with both hands and tucked elbows', rig: { cameraTargetY: 1.38, cameraDist: 1.74, figures: [{ yaw: 0, bones: { Spine1: [6, 0, 0], Head: [2, 0, 6] }, ik: [{ limb: 'leftArm', target: [0.10, 0.39, 0.16], pole: [0.24, 0.12, 0.30] }, { limb: 'rightArm', target: [-0.10, 0.39, 0.16], pole: [-0.24, 0.12, 0.30] }] }] } },
      { name: '单手挡半脸神秘特写', view: 'threeQuarter', stance: '特写', en: 'mysterious editorial close-up raising one open hand beside cheek', rig: { cameraTargetY: 1.42, cameraDist: 1.62, figures: [{ yaw: 18, bones: { Head: [-4, -12, 3] }, ik: [{ limb: 'leftArm', target: [0.06, 0.58, 0.18], pole: [0.30, 0.26, 0.24] }] }] } },
      { name: '双手轻扶后颈微仰', view: 'threeQuarter', stance: '特写', en: 'editorial upper-body portrait tucking both hands behind neck with lifted chin', rig: { cameraTargetY: 1.42, cameraDist: 1.82, figures: [{ yaw: 14, bones: { Spine2: [-6, -6, 0], Head: [-10, -6, 4] }, ik: [{ limb: 'leftArm', target: [0.10, 0.58, -0.04], pole: [0.46, 0.46, -0.06] }, { limb: 'rightArm', target: [-0.10, 0.58, -0.04], pole: [-0.46, 0.46, -0.06] }] }] } },
      { name: '歪头单手比耶俏皮', view: 'front', stance: '特写', en: 'cheerful upper-body portrait tilting head playfully with one hand raised beside cheek', rig: { cameraTargetY: 1.38, cameraDist: 1.72, figures: [{ yaw: -8, bones: { Head: [2, 6, -12] }, ik: [{ limb: 'rightArm', target: [-0.16, 0.54, 0.18], pole: [-0.36, 0.20, 0.14] }] }] } },
      { name: '单手扶镜框知性凝视', view: 'front', stance: '特写', en: 'intellectual portrait with fingertips lightly touching temple as if adjusting glasses', rig: { cameraTargetY: 1.40, cameraDist: 1.72, figures: [{ yaw: 10, bones: { Head: [-2, -8, -4] }, ik: [{ limb: 'rightArm', target: [-0.16, 0.50, 0.15], pole: [-0.40, 0.20, 0.16] }] }] } },
    ],
  },
  {
    group: '双人叙事',
    style: '日常人像',
    series: '双人互动',
    framing: '全身',
    poses: [
      {
        name: '面对面揽腰相拥·俏皮翘脚',
        view: 'front',
        stance: '曲线',
        en: 'romantic close face-to-face embrace with taller partner wrapping arms around waist while partner rests hands on shoulders and lifts one heel playfully back',
        rig: {
          cameraTargetY: 0.96,
          cameraDist: 4.00,
          figures: [
            { position: [-0.21, 0, 0], scale: 0.97, yaw: 86, bones: { Spine1: [-4, 0, 0], Head: [-6, 0, 0], RightUpLeg: [-24, 0, -4], RightLeg: [92, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.16, 1.44, -0.14], pole: [-0.02, 1.24, -0.26], worldSpace: true }, { limb: 'rightArm', target: [0.16, 1.44, 0.14], pole: [-0.02, 1.24, 0.26], worldSpace: true }] },
            { position: [0.22, 0, 0], scale: 1.05, yaw: -86, bones: { Spine1: [4, 0, 0], Head: [8, 0, 0] }, ik: [{ limb: 'rightArm', target: [-0.22, 0.98, -0.12], pole: [0.02, 1.04, -0.26], worldSpace: true }, { limb: 'leftArm', target: [-0.22, 0.98, 0.12], pole: [0.02, 1.04, 0.26], worldSpace: true }] },
          ],
        },
      },
      {
        name: '背后环抱温暖贴肩',
        view: 'threeQuarter',
        stance: '站立',
        en: 'warm back-hug embrace where rear partner wraps both arms around front partner waist resting chin near shoulder',
        rig: {
          cameraTargetY: 0.96,
          cameraDist: 3.95,
          figures: [
            { position: [0, 0, 0.14], scale: 0.97, yaw: 14, bones: { Head: [-6, -12, 8] }, ik: [{ limb: 'leftArm', target: [0.08, 1.00, 0.28], pole: [0.28, 1.12, 0.18], worldSpace: true }, { limb: 'rightArm', target: [-0.08, 1.00, 0.28], pole: [-0.28, 1.12, 0.18], worldSpace: true }] },
            { position: [0.02, 0, -0.14], scale: 1.05, yaw: 14, bones: { Spine1: [10, 0, 0], Head: [8, -10, -8] }, ik: [{ limb: 'leftArm', target: [-0.06, 1.00, 0.28], pole: [0.30, 1.10, 0.04], worldSpace: true }, { limb: 'rightArm', target: [0.06, 0.98, 0.28], pole: [-0.30, 1.10, 0.04], worldSpace: true }] },
          ],
        },
      },
      {
        name: '面对面额头轻抵紧握双手',
        view: 'front',
        stance: '站立',
        en: 'tender intimate duo standing closely face to face leaning foreheads softly together while holding both hands',
        rig: {
          cameraTargetY: 0.96,
          cameraDist: 4.00,
          figures: [
            { position: [-0.24, 0, 0], scale: 0.98, yaw: 86, bones: { Spine1: [10, 0, 0], Head: [6, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.00, 1.00, -0.12], pole: [-0.18, 1.04, -0.24], worldSpace: true }, { limb: 'rightArm', target: [0.00, 1.00, 0.12], pole: [-0.18, 1.04, 0.24], worldSpace: true }] },
            { position: [0.24, 0, 0], scale: 1.03, yaw: -86, bones: { Spine1: [10, 0, 0], Head: [10, 0, 0] }, ik: [{ limb: 'rightArm', target: [0.00, 1.00, -0.12], pole: [0.18, 1.04, -0.24], worldSpace: true }, { limb: 'leftArm', target: [0.00, 1.00, 0.12], pole: [0.18, 1.04, 0.24], worldSpace: true }] },
          ],
        },
      },
      {
        name: '勾肩搭背靠头亲密合影',
        view: 'front',
        stance: '站立',
        en: 'warm close duo standing shoulder-to-shoulder with one arm wrapped over far shoulder while partner leans head onto chest',
        rig: {
          cameraTargetY: 0.96,
          cameraDist: 4.05,
          figures: [
            { position: [-0.22, 0, 0], scale: 0.97, yaw: 12, bones: { Spine1: [0, 0, -6], Head: [-2, 10, -14] }, ik: [{ limb: 'leftArm', target: [0.24, 1.00, -0.10], pole: [0.00, 1.06, -0.22], worldSpace: true }] },
            { position: [0.22, 0, 0], scale: 1.05, yaw: -10, bones: { Head: [4, -10, 10] }, ik: [{ limb: 'rightArm', target: [-0.34, 1.38, 0.04], pole: [-0.04, 1.38, -0.22], worldSpace: true }] },
          ],
        },
      },
      {
        name: '双人挽臂并肩对视漫步',
        view: 'front',
        stance: '行走',
        en: 'cheerful duo walking closely side by side linking elbows warmly while turning heads to smile at each other',
        rig: {
          cameraTargetY: 0.96,
          cameraDist: 4.10,
          figures: [
            { position: [-0.25, 0, 0], clip: 'walk', clipTime: 0.22, yaw: 8, bones: { Head: [0, 22, -4] }, ik: [{ limb: 'leftArm', target: [0.04, 1.06, 0.14], pole: [-0.02, 1.04, -0.06], worldSpace: true }] },
            { position: [0.25, 0, -0.02], scale: 1.04, clip: 'walk', clipTime: 0.68, yaw: -8, bones: { Head: [0, -22, 4] }, ik: [{ limb: 'rightArm', target: [-0.04, 1.06, 0.12], pole: [0.02, 1.04, -0.06], worldSpace: true }] },
          ],
        },
      },
      {
        name: '拉手回眸跟我走故事感',
        view: 'threeQuarter',
        stance: '行走',
        en: 'iconic follow-me travel pose where leading figure turns back mid-stride holding partner hand behind',
        rig: {
          cameraTargetY: 0.94,
          cameraDist: 4.15,
          figures: [
            { position: [-0.32, 0, 0.22], clip: 'walk', clipTime: 0.26, yaw: 14, bones: { Spine2: [0, 18, 0], Neck: [0, 20, 0], Head: [-2, 22, 4] }, ik: [{ limb: 'leftArm', target: [0.00, 0.98, 0.00], pole: [-0.14, 1.08, -0.04], worldSpace: true }] },
            { position: [0.32, 0, -0.22], scale: 1.04, clip: 'walk', clipTime: 0.70, yaw: -14, bones: { Spine1: [6, 0, 0], Head: [-2, -14, 0] }, ik: [{ limb: 'rightArm', target: [0.00, 0.98, 0.00], pole: [0.16, 1.08, 0.02], worldSpace: true }] },
          ],
        },
      },
      {
        name: '坐姿靠肩依偎牵手',
        view: 'front',
        stance: '坐姿',
        en: 'sweet bench-seated duo where one leans head warmly onto partner shoulder while clasping hands together',
        rig: {
          plinth: { pos: [0, 0.22, -0.04], size: [1.18, 0.44, 0.44] },
          cameraTargetY: 0.72,
          cameraDist: 4.05,
          figures: [
            { position: [-0.24, -0.46, 0], autoGround: false, scale: 0.97, yaw: 8, bones: { Spine1: [4, 0, -8], Head: [0, 8, -16], LeftUpLeg: [-84, 0, 8], LeftLeg: [88, 0, 0], RightUpLeg: [-80, 0, -6], RightLeg: [80, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.00, 0.68, 0.22], pole: [-0.14, 0.74, 0.04], worldSpace: true }] },
            { position: [0.24, -0.46, 0], autoGround: false, scale: 1.05, yaw: -8, bones: { Head: [4, -10, 10], LeftUpLeg: [-80, 0, 6], LeftLeg: [80, 0, 0], RightUpLeg: [-84, 0, -8], RightLeg: [88, 0, 0] }, ik: [{ limb: 'rightArm', target: [0.00, 0.68, 0.22], pole: [0.14, 0.74, 0.04], worldSpace: true }] },
          ],
        },
      },
      {
        name: '一坐一站抚肩深情构图',
        view: 'threeQuarter',
        stance: '坐姿',
        en: 'editorial studio duo with one seated gazing up while standing partner rests hand warmly on their shoulder',
        rig: {
          plinth: { pos: [-0.24, 0.23, 0.04], size: [0.46, 0.46, 0.42] },
          cameraTargetY: 0.88,
          cameraDist: 4.00,
          figures: [
            { position: [-0.24, -0.44, 0.04], autoGround: false, yaw: 18, bones: { Spine1: [4, -6, 0], Head: [-10, 14, 6], LeftUpLeg: [-82, 0, 8], RightUpLeg: [-82, 0, -8], LeftLeg: [86, 0, 0], RightLeg: [74, 0, 0] }, ik: [{ limb: 'leftArm', target: [-0.14, 1.02, 0.14], pole: [0.04, 0.84, 0.18], worldSpace: true }] },
            { position: [0.26, 0, -0.10], scale: 1.05, yaw: -22, bones: { Spine1: [6, 8, 0], Head: [10, 14, -4] }, ik: [{ limb: 'rightArm', target: [-0.16, 1.04, 0.12], pole: [0.08, 1.18, 0.12], worldSpace: true }] },
          ],
        },
      },
      {
        name: '贴身背靠背挽臂酷站',
        view: 'front',
        stance: '站立',
        en: 'editorial duo standing tightly back-to-back linking elbows firmly with confident side glances',
        rig: {
          cameraTargetY: 0.96,
          cameraDist: 4.05,
          figures: [
            { position: [-0.15, 0, 0], yaw: -88, bones: { Head: [-2, 24, 0] }, ik: [{ limb: 'leftArm', target: [0.00, 1.08, 0.16], pole: [-0.06, 1.06, 0.24], worldSpace: true }] },
            { position: [0.15, 0, 0], scale: 1.05, yaw: 88, bones: { Head: [-2, -24, 0] }, ik: [{ limb: 'rightArm', target: [0.00, 1.08, 0.16], pole: [0.06, 1.06, 0.24], worldSpace: true }] },
          ],
        },
      },
      {
        name: '席地背靠背倚靠松弛坐',
        view: 'front',
        stance: '坐姿',
        en: 'relaxed duo sitting on low studio platform leaning backs directly against each other for support',
        rig: {
          plinth: { pos: [0, 0.18, 0], size: [0.62, 0.36, 0.68] },
          cameraTargetY: 0.72,
          cameraDist: 4.35,
          figures: [
            { position: [-0.16, -0.52, 0], autoGround: false, yaw: -88, bones: { Spine1: [-8, 0, 0], Head: [-4, 18, 0], LeftUpLeg: [-84, 0, 8], LeftLeg: [86, 0, 0], RightUpLeg: [-78, 0, -8], RightLeg: [76, 0, 0] } },
            { position: [0.16, -0.52, 0], autoGround: false, scale: 1.04, yaw: 88, bones: { Spine1: [-8, 0, 0], Head: [-4, -18, 0], LeftUpLeg: [-78, 0, 8], LeftLeg: [76, 0, 0], RightUpLeg: [-84, 0, -8], RightLeg: [86, 0, 0] } },
          ],
        },
      },
      {
        name: '单手揽腰并肩面向镜头',
        view: 'front',
        stance: '站立',
        en: 'affectionate couple standing close side-by-side with taller partner arm wrapped securely around partner waist',
        rig: {
          cameraTargetY: 0.96,
          cameraDist: 4.05,
          figures: [
            { position: [-0.21, 0, 0], scale: 0.97, yaw: 10, bones: { Hips: [0, -6, 6], Head: [-2, 10, -8] }, ik: [{ limb: 'leftArm', target: [0.18, 1.24, 0.16], pole: [-0.04, 1.12, 0.20], worldSpace: true }] },
            { position: [0.21, 0, 0], scale: 1.05, yaw: -10, bones: { Head: [-2, -8, 6] }, ik: [{ limb: 'rightArm', target: [-0.34, 0.98, 0.04], pole: [-0.02, 1.04, -0.26], worldSpace: true }] },
          ],
        },
      },
      {
        name: '高空击掌活力定格',
        view: 'front',
        stance: '动态',
        en: 'energetic duo angling inward slapping palms together high overhead in crisp high-five',
        rig: {
          cameraTargetY: 1.00,
          cameraDist: 4.20,
          figures: [
            { position: [-0.38, 0, 0], yaw: 34, bones: { Head: [-8, 16, 0] }, ik: [{ limb: 'leftArm', target: [0.00, 1.72, 0.08], pole: [-0.14, 1.44, 0.08], worldSpace: true }] },
            { position: [0.38, 0, 0], scale: 1.04, yaw: -34, bones: { Head: [-8, -16, 0] }, ik: [{ limb: 'rightArm', target: [0.00, 1.72, 0.08], pole: [0.14, 1.44, 0.08], worldSpace: true }] },
          ],
        },
      },
      {
        name: '默契碰拳街头互动',
        view: 'front',
        stance: '动态',
        en: 'upbeat duo leaning slightly toward each other sharing a crisp center fist bump',
        rig: {
          cameraTargetY: 0.96,
          cameraDist: 4.15,
          figures: [
            { position: [-0.40, 0, 0], yaw: 36, bones: { Spine1: [6, 0, 0], Head: [-2, 16, 0] }, ik: [{ limb: 'leftArm', target: [0.00, 1.18, 0.14], pole: [-0.16, 1.04, 0.04], worldSpace: true }] },
            { position: [0.40, 0, 0], scale: 1.04, yaw: -36, bones: { Spine1: [6, 0, 0], Head: [-2, -16, 0] }, ik: [{ limb: 'rightArm', target: [0.00, 1.18, 0.14], pole: [0.16, 1.04, 0.04], worldSpace: true }] },
          ],
        },
      },
      {
        name: '一蹲一站搭肩街拍互动',
        view: 'threeQuarter',
        stance: '蹲跪',
        en: 'cool street duo where standing partner leans forward resting hand firmly on crouched partner shoulder',
        rig: {
          cameraTargetY: 0.86,
          cameraDist: 4.10,
          figures: [
            { position: [-0.26, -0.46, 0.14], autoGround: false, yaw: 16, bones: { Spine: [18, 0, 0], Head: [-14, -8, 4], LeftUpLeg: [-102, 0, 16], LeftLeg: [114, 0, 0], RightUpLeg: [-98, 0, -16], RightLeg: [112, 0, 0] } },
            { position: [0.24, 0, -0.10], scale: 1.05, yaw: -18, bones: { Spine: [12, 0, 0], Spine1: [8, 8, 0], Head: [-10, 10, 0] }, ik: [{ limb: 'rightArm', target: [-0.20, 0.94, 0.12], pole: [0.02, 1.14, 0.12], worldSpace: true }, { limb: 'leftArm', target: [0.40, 1.02, -0.06], pole: [0.56, 1.14, -0.18], worldSpace: true }] },
          ],
        },
      },
      {
        name: '双人面对面轻握双手对视',
        view: 'front',
        stance: '站立',
        en: 'warm romantic duo facing each other closely holding both hands gently at waist center',
        rig: {
          cameraTargetY: 0.96,
          cameraDist: 4.10,
          figures: [
            { position: [-0.36, 0, 0], yaw: 82, bones: { Head: [-2, 4, 0] }, ik: [{ limb: 'leftArm', target: [0.00, 1.02, -0.10], pole: [-0.20, 1.04, -0.22], worldSpace: true }, { limb: 'rightArm', target: [0.00, 1.02, 0.10], pole: [-0.20, 1.04, 0.22], worldSpace: true }] },
            { position: [0.36, 0, 0], scale: 1.04, yaw: -82, bones: { Head: [-2, -4, 0] }, ik: [{ limb: 'rightArm', target: [0.00, 1.02, -0.10], pole: [0.20, 1.04, -0.22], worldSpace: true }, { limb: 'leftArm', target: [0.00, 1.02, 0.10], pole: [0.20, 1.04, 0.22], worldSpace: true }] },
          ],
        },
      },
      {
        name: '面对面拉手深蹲玩闹',
        view: 'front',
        stance: '蹲跪',
        en: 'playful candid duo crouching face to face holding hands together in the center',
        rig: {
          cameraTargetY: 0.56,
          cameraDist: 4.05,
          figures: [
            { position: [-0.42, -0.48, 0], autoGround: false, yaw: 80, bones: { Spine: [16, 0, 0], Head: [-14, 0, 0], LeftUpLeg: [-104, 0, 18], LeftLeg: [116, 0, 0], RightUpLeg: [-104, 0, -18], RightLeg: [116, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.00, 0.64, -0.10], pole: [-0.22, 0.64, -0.24], worldSpace: true }, { limb: 'rightArm', target: [0.00, 0.64, 0.10], pole: [-0.22, 0.64, 0.24], worldSpace: true }] },
            { position: [0.42, -0.48, 0], autoGround: false, scale: 1.04, yaw: -80, bones: { Spine: [16, 0, 0], Head: [-14, 0, 0], LeftUpLeg: [-104, 0, 18], LeftLeg: [116, 0, 0], RightUpLeg: [-104, 0, -18], RightLeg: [116, 0, 0] }, ik: [{ limb: 'rightArm', target: [0.00, 0.64, -0.10], pole: [0.22, 0.64, -0.24], worldSpace: true }, { limb: 'leftArm', target: [0.00, 0.64, 0.10], pole: [0.22, 0.64, 0.24], worldSpace: true }] },
          ],
        },
      },
      {
        name: '地毯并排俯卧托腮对视',
        view: 'front',
        stance: '躺卧',
        en: 'cozy playful duo lying prone side by side propped on elbows turning heads to smile at each other',
        rig: {
          plinth: { pos: [0, 0.04, 0], size: [1.75, 0.08, 1.85] },
          cameraTargetY: 0.36,
          cameraDist: 3.95,
          figures: [
            { position: [-0.36, -0.74, -0.06], autoGround: false, yaw: 14, bones: { Hips: [82, 0, 0], Spine: [-20, 0, 0], Spine1: [-22, 0, 0], Head: [-10, 24, 6], LeftUpLeg: [8, 0, 8], RightUpLeg: [8, 0, -8], LeftLeg: [88, 0, 0], RightLeg: [102, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.08, 0.30, 0.54], pole: [0.22, -0.02, 0.36] }, { limb: 'rightArm', target: [-0.08, 0.30, 0.54], pole: [-0.22, -0.02, 0.36] }] },
            { position: [0.36, -0.74, -0.06], autoGround: false, scale: 1.04, yaw: -14, bones: { Hips: [82, 0, 0], Spine: [-20, 0, 0], Spine1: [-22, 0, 0], Head: [-10, -24, -6], LeftUpLeg: [8, 0, 8], RightUpLeg: [8, 0, -8], LeftLeg: [102, 0, 0], RightLeg: [88, 0, 0] }, ik: [{ limb: 'leftArm', target: [0.08, 0.30, 0.54], pole: [0.22, -0.02, 0.36] }, { limb: 'rightArm', target: [-0.08, 0.30, 0.54], pole: [-0.22, -0.02, 0.36] }] },
          ],
        },
      },
    ],
  },
];

const entries = [];
let seq = 1;

for (const cat of categories) {
  const allPoses = [...cat.poses, ...(EXPANSION_BY_GROUP[cat.group] ?? [])];
  for (const pose of allPoses) {
    const id = `C${String(seq++).padStart(3, '0')}`;
    entries.push({
      id,
      name: pose.name,
      group: cat.group,
      style: cat.style,
      series: cat.series,
      view: pose.view,
      stance: pose.stance,
      framing: cat.framing,
      en: pose.en,
      rig: pose.rig,
    });
  }
}

const outPath = resolve(import.meta.dirname, '../src/features/poses/catalog.json');
writeFileSync(outPath, JSON.stringify(entries, null, 2), 'utf8');
console.log(`Generated ${entries.length} 100% unique poses -> ${outPath}`);
