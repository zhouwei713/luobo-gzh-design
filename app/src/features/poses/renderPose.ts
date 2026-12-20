import type { PoseView } from './catalog';
import { poseTargets, secondPersonTargets } from './poseTargets';

export type PoseRenderMode = 'line' | 'depth' | 'silhouette';

interface LegacyPose {
  id: string;
  name: string;
  primary: string;
  people: number;
  upper: boolean;
}

export interface RenderPoseOptions {
  mode?: PoseRenderMode;
  mirror?: boolean;
  showGrid?: boolean;
  pixelRatio?: number;
}

type Point = [number, number, number];
type Vec2 = [number, number];

type Form = {
  hip: Point;
  chest: Point;
  head: Point;
  elbows: [Point, Point];
  hands: [Point, Point];
  knees: [Point, Point];
  feet: [Point, Point];
};

const point = (x: number, y: number, z = 0): Point => [x, y, z];
const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scaleVec = (a: Point, s: number): Point => [a[0] * s, a[1] * s, a[2] * s];
const mirrorX = (p: Point): Point => [-p[0], p[1], p[2]];
const pair = (p: Point): [Point, Point] => [p, mirrorX(p)];
const length3 = (p: Point) => Math.hypot(p[0], p[1], p[2]);
const normalize3 = (p: Point): Point => {
  const m = length3(p) || 1;
  return [p[0] / m, p[1] / m, p[2] / m];
};
const cross3 = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function standing(): Form {
  return {
    hip: point(0, 1.02),
    chest: point(0, 1.46),
    head: point(0, 1.72),
    elbows: pair(point(-0.255, 1.18, 0.015)),
    hands: pair(point(-0.25, 0.91, 0.035)),
    knees: pair(point(-0.12, 0.53, 0.02)),
    feet: pair(point(-0.12, 0.07, 0.035)),
  };
}

function low(form: Form, height: number, knees: Form['knees'], feet: Form['feet']) {
  form.hip = point(0, height, -0.12);
  form.chest = point(0, height + 0.41, -0.07);
  form.head = point(0.015, height + 0.66, -0.04);
  form.elbows = pair(point(-0.23, height + 0.17, 0.02));
  form.hands = pair(point(-0.24, height - 0.08, 0.13));
  form.knees = knees;
  form.feet = feet;
}

function refineForm(form: Form, pose: LegacyPose, second: boolean) {
  const { name } = pose;
  const { hip, chest, head, knees, feet, hands, elbows } = form;
  const sides = /双手|双臂|双掌|双肘/.test(name) ? [0, 1] : [second ? 0 : 1];
  for (const i of sides) {
    const sign = i === 0 ? -1 : 1;
    if (/托腮|贴下颌/.test(name) && /肘撑台面|双手托腮/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.13, -0.26, 0.25));
      hands[i] = add(head, point(sign * 0.065, -0.095, 0.11));
    } else if (/框住脸|半侧额头|举至耳侧|手背搭额/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.29, -0.06, 0.19));
      hands[i] = add(head, point(sign * 0.105, /额/.test(name) ? 0.06 : -0.005, 0.13));
    } else if (/遮住部分下半脸|双眼|相机举到眼前|举花在眼前/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.16, -0.25, 0.21));
      hands[i] = add(head, point(sign * 0.1, -0.03, 0.23));
    } else if (/眼镜腿|眼镜框|耳机|手机贴耳|拨开耳侧/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.26, -0.13, 0.14));
      hands[i] = add(head, point(sign * 0.12, -0.033, 0.05));
    } else if (/食指竖|竖在唇前/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.12, -0.25, 0.18));
      hands[i] = add(head, point(0.025, -0.06, 0.14));
      hands[1 - i] = add(hands[i], point(sign * 0.08, -0.097, 0.014));
    } else if (/对侧袖口|理袖口|拉领结/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.21, -0.2, 0.13));
      hands[i] = add(chest, point(-sign * 0.08, /领结/.test(name) ? 0.06 : -0.29, 0.22));
      hands[1 - i] = add(chest, point(-sign * 0.22, -0.35, 0.27));
    } else if (/叠放在胸|手背贴锁骨|反掌贴锁骨|搭在锁骨|拳头交错/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.22, -0.23, 0.11));
      hands[i] = add(chest, point(-sign * 0.07, 0.02 + i * 0.045, 0.13));
    } else if (/抚平衬衫领|外套一角|围巾|披肩/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.31, -0.25, 0.1));
      hands[i] = /领/.test(name)
        ? add(chest, point(sign * 0.09, 0.075, 0.16))
        : add(hip, point(sign * (/两端/.test(name) ? 0.51 : 0.31), 0.04, 0.15));
    } else if (/展示手心|掌心朝外|双手拇指交扣/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.25, -0.16, 0.22));
      hands[i] = add(chest, point(sign * (/交扣/.test(name) ? 0.026 : 0.19), -0.045, 0.44));
    } else if (/搭膝|放膝|大腿|扶踝|抱小腿|双手抱腿/.test(name) && /坐|蹲|跪/.test(pose.primary)) {
      hands[i] = /踝/.test(name) ? add(feet[i], point(0.025, 0.09, 0.012)) : add(knees[i], point(-sign * 0.075, 0.09, 0.035));
      elbows[i] = mix(add(chest, point(sign * 0.21, -0.03, 0.06)), hands[i], 0.53);
    } else if (/拍照|笔尖|画笔|翻开地图|端高脚杯|茶杯|展示手心|举卡片/.test(name)) {
      const lift = /拍照|片/.test(name) ? 0.17 : /笔尖/.test(name) ? -0.3 : -0.08;
      elbows[i] = add(chest, point(sign * 0.22, -0.24, 0.14));
      hands[i] = add(chest, point(sign * 0.16, lift, 0.38));
    } else if (/遮阳帽|撑伞|扛收拢雨伞/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.32, -0.18, 0.14));
      hands[i] = add(chest, point(sign * 0.29, 0.12, 0.15));
    } else if (/扶门|按两侧门框|推墙|撑墙|前臂贴门框|扶栏|搭栏杆/.test(name)) {
      elbows[i] = add(chest, point(sign * 0.26, -0.16, 0.23));
      hands[i] = add(chest, point(sign * 0.37, -0.11, 0.41));
    }
  }
  if (/抬一侧肩|头靠近肩|斜肩侧头/.test(name)) {
    chest[0] += 0.075;
    head[0] += /反向/.test(name) ? -0.095 : 0.135;
    head[1] -= 0.035;
  } else if (/耸起|缩颈/.test(name)) {
    chest[1] += 0.063;
    head[1] -= 0.035;
  } else if (/下巴微收|探出头肩|前探|向前探/.test(name)) {
    head[2] += 0.135;
    chest[2] += 0.077;
  } else if (/肩前扣|成 C 形|下背拱起|跪坐下背/.test(name)) {
    chest[2] += 0.183;
    chest[1] -= 0.061;
    head[1] -= 0.109;
    head[2] += 0.275;
  } else if (/肩后收|胸骨上提|挺胸/.test(name)) {
    chest[2] -= 0.065;
    chest[1] += 0.055;
    head[2] -= 0.082;
  } else if (/后仰头保持|头向后靠/.test(name)) {
    chest[2] -= 0.2;
    head[2] -= 0.23;
  } else if (/下沉露出颈线|下颌接近锁骨|斜线倾身/.test(name)) {
    chest[0] -= 0.115;
    head[0] -= 0.12;
    head[1] -= 0.07;
  }
  if (/踏矮台|踏箱|踩对向台阶|单足触横档/.test(name)) {
    knees[0] = point(-0.17, 0.66, 0.3);
    feet[0] = point(-0.19, 0.26, 0.38);
  }
  if (/脚底贴墙|后脚蹬地/.test(name)) {
    knees[0] = point(-0.175, 0.52, 0.13);
    feet[0] = point(-0.17, /脚底贴墙/.test(name) ? 0.26 : 0.08, -0.36);
  }
  if (/半脚尖|踮脚旋身/.test(name)) {
    feet[0][1] += 0.07;
    feet[1][1] += 0.07;
  }
  if (/后腿平举|后举同侧|后腿低抬/.test(name)) {
    knees[1] = point(0.19, 0.99, -0.39);
    feet[1] = point(0.21, 0.94, -0.72);
    chest[2] += 0.19;
    head[2] += 0.28;
  } else if (/侧腿展开/.test(name)) {
    knees[1] = point(0.51, 0.83, 0.01);
    feet[1] = point(0.83, 0.69, 0.025);
  } else if (/前腿低抬|单腿向前伸/.test(name)) {
    knees[1] = point(0.14, 0.66, 0.33);
    feet[1] = point(0.16, 0.31, 0.57);
  }
  if (/反坐椅|双臂搭椅背|撑椅背|扶椅背/.test(name)) {
    elbows[0] = add(chest, point(-0.24, -0.11, 0.3));
    elbows[1] = mirrorX(elbows[0]);
    hands[0] = add(chest, point(0.12, -0.05, 0.3));
    hands[1] = add(chest, point(-0.09, -0.03, 0.27));
  }
  if (/单手侧撑|单手撑地|掌撑地|单手后撑/.test(name)) {
    hands[0] = point(-0.36, 0.072, /后撑/.test(name) ? -0.4 : 0.11);
    elbows[0] = mix(add(chest, point(-0.16, 0)), hands[0], 0.54);
  }
  if (/向上侧|上方伸出|高举另一|沿耳/.test(name)) {
    hands[1] = add(head, point(0.23, 0.27, 0.045));
    elbows[1] = add(chest, point(0.24, 0.14, 0.12));
  }
  if (/反向侧弯|侧弓步/.test(name)) {
    knees[0] = point(-0.42, 0.57, 0.3);
    feet[0] = point(-0.49, 0.075, 0.35);
    feet[1] = point(0.55, 0.07, -0.035);
    chest[0] -= 0.12;
    hands[1] = add(head, point(-0.13, 0.29, 0.085));
  }
  if (/托住展开的地图|同时扶|分别拉住|共同支撑|交接书|持同一/.test(name)) {
    const t = second ? 0.13 : -0.08;
    hands[0] = add(chest, point(0.12, -0.16, t + 0.26));
    hands[1] = add(chest, point(0.36, -0.11, t + 0.22));
    elbows[0] = add(chest, point(-0.13, -0.32, 0.16));
    elbows[1] = add(chest, point(0.25, -0.27, 0.14));
  }
}

function getForm(pose: LegacyPose, second = false): Form {
  const name = pose.name;
  const form = standing();
  if (pose.primary === '坐') {
    const chair = /椅|凳|沙发|桌|栏|台阶/.test(name) && !/坐地/.test(name);
    if (chair) {
      low(form, 0.55, pair(point(-0.19, 0.47, 0.38)), pair(point(-0.17, 0.07, 0.46)));
    } else {
      low(form, 0.25, pair(point(-0.35, 0.17, 0.29)), pair(point(-0.12, 0.07, 0.51)));
    }
    form.hands = pair(add(form.knees[0], point(0.015, 0.08, 0.01)));
    if (/盘腿|蝴蝶|足底相对/.test(name)) {
      form.knees = pair(point(-0.37, 0.15, 0.22));
      form.feet = pair(point(0.02, 0.07, 0.45));
      form.hands = pair(point(-0.07, 0.15, 0.46));
    }
    if (/单膝|屈一膝|立起|放松坐姿/.test(name)) {
      form.knees[0] = point(-0.22, chair ? 0.72 : 0.56, 0.34);
      form.feet[0] = point(-0.32, chair ? 0.51 : 0.07, 0.55);
    }
    if (/侧坐|倒向一侧|单髋/.test(name)) {
      form.knees = [point(0.14, 0.2, 0.34), point(0.35, 0.16, 0.19)];
      form.feet = [point(0.38, 0.06, 0.21), point(0.43, 0.07, -0.07)];
      form.hands[0] = point(-0.37, 0.07, 0.18);
    }
    if (/前伸|伸直/.test(name)) {
      form.knees[0] = point(-0.14, chair ? 0.43 : 0.16, 0.37);
      form.feet[0] = point(-0.15, chair ? 0.23 : 0.075, 0.77);
      if (/双腿|双脚/.test(name)) {
        form.knees[1] = mirrorX(form.knees[0]);
        form.feet[1] = mirrorX(form.feet[0]);
      }
    }
    if (/叠腿|交叠|交叉|交踝/.test(name)) {
      form.knees[0][0] = 0.08;
      form.feet[0][0] = 0.24;
    }
    if (/后撑|后靠|后仰/.test(name)) {
      form.chest[2] -= 0.16;
      form.head[2] -= 0.3;
      form.hands = pair(point(-0.3, chair ? 0.5 : 0.07, -0.45));
    }
  } else if (pose.primary === '蹲') {
    low(form, 0.39, pair(point(-0.28, 0.42, 0.37)), pair(point(-0.24, 0.07, 0.23)));
    form.chest[2] += 0.14;
    form.head[2] += 0.19;
    form.hands = pair(point(-0.22, 0.47, 0.4));
    if (/触地|鞋带/.test(name)) form.hands = pair(point(-0.16, 0.07, 0.45));
    if (/侧向|一腿伸直/.test(name)) {
      form.knees[1] = point(0.42, 0.23, 0.03);
      form.feet[1] = point(0.75, 0.07, 0.03);
    }
    if (/前后|前点/.test(name)) form.feet[0][2] += 0.32;
  } else if (pose.primary === '跪') {
    const high = /直跪|单膝|半跪|一膝/.test(name);
    low(form, high ? 0.59 : 0.3, pair(point(-0.13, 0.09, 0.19)), pair(point(-0.14, 0.055, -0.27)));
    form.hands = pair(point(-0.17, form.hip[1] - 0.095, 0.18));
    if (/单膝|半跪|一膝/.test(name)) {
      form.knees[0] = point(-0.17, 0.54, 0.31);
      form.feet[0] = point(-0.17, 0.07, 0.41);
    }
    if (/打开|分腿/.test(name)) {
      form.knees = pair(point(-0.38, 0.085, 0.25));
      form.hands = pair(point(-0.09, 0.066, 0.37));
    }
    if (/拱|撑|前倾/.test(name)) {
      form.chest[2] += 0.3;
      form.head = point(0.07, form.chest[1] + 0.14, 0.36);
      form.hands = pair(point(-0.17, 0.07, 0.51));
    }
  } else if (pose.primary === '地面支撑') {
    low(form, 0.53, pair(point(-0.13, 0.075, -0.22)), pair(point(-0.13, 0.06, -0.67)));
    form.chest = point(0, /双肘着地/.test(name) ? 0.26 : 0.5, 0.29);
    form.head = point(0, 0.54, 0.53);
    form.elbows = pair(point(-0.17, 0.27, 0.37));
    form.hands = pair(point(-0.18, 0.06, 0.41));
    if (/后坐/.test(name)) form.hip = point(0, 0.33, -0.45);
    if (/平板|倒 V/.test(name)) {
      form.hip[1] = /倒 V/.test(name) ? 0.79 : 0.5;
      form.knees = pair(point(-0.1, 0.24, -0.6));
      form.feet = pair(point(-0.09, 0.06, -0.88));
    }
    if (/对侧/.test(name)) {
      form.hands[0] = point(-0.18, 0.51, 0.92);
      form.knees[1] = point(0.13, 0.5, -0.63);
      form.feet[1] = point(0.13, 0.48, -1);
    }
    if (/向外/.test(name)) form.knees[0] = point(-0.39, 0.37, -0.14);
  } else if (pose.primary === '躺卧') {
    const prone = /俯卧/.test(name);
    const side = /侧卧|侧向|斜倚/.test(name);
    const propped = /撑|托|抬胸|倚/.test(name);
    low(form, 0.15, pair(point(-0.15, 0.14, -0.58)), pair(point(-0.15, 0.08, -0.98)));
    form.hip = point(0, 0.16, -0.21);
    form.chest = point(0, propped ? 0.38 : 0.16, 0.27);
    form.head = point(0, propped ? 0.54 : 0.18, 0.56);
    form.elbows = pair(point(-0.29, 0.12, 0.26));
    form.hands = pair(point(-0.4, 0.075, 0.5));
    if (/屈膝|立起|腿弯|膝弯|腿立|抱向/.test(name)) {
      form.knees[0] = point(-0.14, 0.48, -0.49);
      form.feet[0] = point(-0.14, 0.065, -0.66);
      if (/双膝|屈膝/.test(name)) {
        form.knees[1] = mirrorX(form.knees[0]);
        form.feet[1] = mirrorX(form.feet[0]);
      }
    }
    if (/抬至垂直|抬起单腿|上侧腿/.test(name)) {
      form.knees[1] = point(0.13, 0.57, -0.33);
      form.feet[1] = point(0.13, 0.91, -0.35);
      if (/双腿/.test(name)) {
        form.knees[0] = mirrorX(form.knees[1]);
        form.feet[0] = mirrorX(form.feet[1]);
      }
    }
    if (side) {
      form.knees = [point(0.04, 0.1, -0.54), point(0.12, 0.24, -0.48)];
      form.feet = [point(0.25, 0.08, -0.78), point(0.29, 0.17, -0.71)];
      form.elbows[0] = point(-0.16, 0.09, 0.45);
      form.hands[0] = point(-0.08, 0.47, 0.51);
    }
    if (prone && /抬胸|抬上身|前臂/.test(name)) form.hands = pair(point(-0.19, 0.085, 0.52));
  } else if (pose.primary === '移动' || pose.primary === '跳跃') {
    form.knees = [point(-0.14, 0.55, 0.31), point(0.16, 0.46, -0.26)];
    form.feet = [point(-0.18, 0.07, 0.49), point(0.19, 0.1, -0.53)];
    form.elbows = [point(-0.22, 1.18, -0.19), point(0.22, 1.24, 0.21)];
    form.hands = [point(-0.24, 0.99, -0.12), point(0.22, 1.35, 0.4)];
    if (/跑|高抬|跳|跨/.test(name)) form.knees[0] = point(-0.17, 0.78, 0.39);
    if (/跳|腾空/.test(name)) {
      form.feet = [point(-0.21, 0.3, 0.22), point(0.21, 0.31, -0.44)];
      form.elbows = pair(point(-0.33, 1.43, 0.06));
    }
    if (/交叉/.test(name)) form.feet[0][0] = 0.17;
    if (/侧|分开/.test(name)) form.feet = [point(-0.43, 0.1, 0.11), point(0.39, 0.14, -0.1)];
  } else {
    if (/重心落单腿/.test(name)) {
      form.hip[0] = -0.085;
      form.chest[0] = -0.045;
      form.head[0] = -0.025;
      form.knees[1] = point(0.18, 0.53, 0.075);
      form.feet[1] = point(0.23, 0.08, 0.14);
    }
    if (/宽|分开|弓步|侧展/.test(name)) form.feet = pair(point(-0.37, 0.07, 0.1));
    if (/交叉|错脚/.test(name)) form.feet = [point(0.095, 0.07, 0.26), point(0.25, 0.07, -0.11)];
    if (/侧方|侧倾/.test(name)) form.feet[1] = point(0.37, 0.075, 0.055);
    if (/踮脚|脚跟抬起/.test(name)) {
      form.feet = pair(point(-0.12, 0.13, 0.07));
      form.hip[1] += 0.07;
      form.chest[1] += 0.07;
      form.head[1] += 0.07;
    }
    if (/单脚|单腿|另一膝/.test(name) && !/重心/.test(name)) {
      form.knees[1] = point(0.23, 0.72, 0.25);
      form.feet[1] = point(0.24, 0.33, /后/.test(name) ? -0.38 : 0.28);
    }
    if (/贴墙|靠墙|贴柱/.test(name)) form.chest[2] -= 0.15;
    if (/前倾|俯身|前屈|折髋/.test(name)) {
      form.chest = point(0, 1.32, 0.28);
      form.head = point(0.03, 1.47, 0.49);
    }
    if (/后仰|后弯/.test(name)) {
      form.chest = point(0, 1.38, -0.23);
      form.head = point(0.02, 1.58, -0.35);
    }
    if (/侧弯|侧倾|斜肩/.test(name)) {
      form.chest[0] = -0.18;
      form.head[0] = -0.26;
    }
  }

  const chest = form.chest;
  const head = form.head;
  if (/插袋|插裤袋/.test(name)) {
    form.hands[1] = add(form.hip, point(0.14, -0.035, 0.1));
    form.elbows[1] = add(chest, point(0.24, -0.23, -0.045));
    if (/双手/.test(name)) {
      form.hands[0] = mirrorX(form.hands[1]);
      form.elbows[0] = mirrorX(form.elbows[1]);
    }
  }
  if (/向两侧展开|平举|V 形|成圆|双臂前环/.test(name) && pose.primary !== '躺卧') {
    const elevated = /V 形|成圆/.test(name);
    const lower = /下伸/.test(name);
    form.elbows = pair(add(chest, point(-0.39, elevated ? 0.19 : lower ? -0.17 : 0, 0.025)));
    form.hands = /成圆/.test(name)
      ? pair(add(head, point(-0.075, 0.23, 0.04)))
      : /前环/.test(name)
        ? pair(add(chest, point(-0.02, -0.12, 0.48)))
        : pair(add(chest, point(-0.59, elevated ? 0.43 : lower ? -0.36 : 0.008, 0.06)));
  }
  if (/额头|遮住半侧|扶额/.test(name)) {
    form.hands[0] = add(head, point(-0.055, 0.075, 0.115));
    form.elbows[0] = add(chest, point(-0.31, 0.005, 0.19));
  }
  if (/指向|伸臂取|掌心朝外/.test(name)) {
    form.hands[0] = add(chest, point(-0.46, 0.02, 0.3));
    form.elbows[0] = add(chest, point(-0.3, -0.04, 0.145));
  }
  if (/扶对侧肩|搭肩|锁骨/.test(name)) {
    form.hands[1] = add(chest, point(-0.1, 0.012, 0.105));
    form.elbows[1] = add(chest, point(0.22, -0.23, 0.14));
    if (/双手/.test(name)) form.hands[0] = add(chest, point(0.08, 0.045, 0.12));
  }
  if (/托腮|贴下颌|托头/.test(name) && pose.primary !== '躺卧') {
    form.hands[0] = add(head, point(-0.1, -0.09, 0.1));
    form.elbows[0] = add(chest, point(-0.23, -0.3, 0.21));
  }
  if (/抱胸|交臂|抱肘/.test(name)) {
    form.elbows = pair(add(chest, point(-0.23, -0.24, 0.13)));
    form.hands = [add(chest, point(0.155, -0.13, 0.18)), add(chest, point(-0.155, -0.2, 0.19))];
  }
  if (/叉腰|扶腰|扶髋/.test(name)) {
    form.elbows = pair(add(chest, point(-0.33, -0.22, -0.02)));
    form.hands = pair(add(form.hip, point(-0.14, 0.08, 0.035)));
  }
  if (/头顶|过顶|垂直|高举|指天|向上|举过肩/.test(name) && pose.primary !== '躺卧') {
    form.elbows[1] = add(chest, point(0.31, 0.12, 0.02));
    form.hands[1] = add(head, point(0.17, 0.29, 0.11));
    if (/双臂|双手/.test(name)) {
      form.elbows[0] = add(chest, point(-0.32, 0.1, 0.03));
      form.hands[0] = add(head, point(-0.16, 0.28, 0.11));
    }
  }
  if (/后颈|头后|遮光|扶额|理耳|帽檐|抚发|眼镜|耳侧/.test(name)) {
    form.elbows[1] = add(chest, point(0.34, 0.01, 0.02));
    form.hands[1] = /后颈|头后/.test(name) ? add(head, point(0.075, -0.09, -0.12)) : add(head, point(0.1, 0.04, 0.12));
    if (/双肘|双手/.test(name)) {
      form.elbows[0] = add(chest, point(-0.34, 0.01, 0.02));
      form.hands[0] = add(head, point(-0.075, -0.09, -0.12));
    }
  }
  if (/背后交握|背后藏/.test(name)) {
    form.elbows = pair(add(chest, point(-0.22, -0.22, -0.1)));
    form.hands = pair(add(form.hip, point(-0.03, 0.04, -0.2)));
  }
  if (/双臂张开|双臂侧展|大幅张臂/.test(name)) {
    form.elbows = pair(add(chest, point(-0.41, -0.03, 0.02)));
    form.hands = pair(add(chest, point(-0.62, -0.06, 0.04)));
  }
  if (/合于胸前|掌在胸前|胸前交扣|胸前相合/.test(name)) {
    form.elbows = pair(add(chest, point(-0.24, -0.21, 0.08)));
    form.hands = pair(add(chest, point(-0.026, 0.012, 0.19)));
  }
  const carries = /相机|手机|杯|书|地图|花束|箱|纸袋|花盆|卡片|画册|举卡|画框|递接|共同持|递出/.test(name);
  if (carries && pose.primary !== '躺卧') {
    const high = /眼前|双眼|脸|手机贴耳|相机举/.test(name);
    const height = high ? head[1] - 0.03 : /膝|蹲/.test(name) ? form.hip[1] + 0.02 : chest[1] - 0.18;
    form.hands[1] = point(chest[0] + 0.08, height, chest[2] + 0.3);
    form.elbows[1] = add(chest, point(0.25, -0.23, 0.15));
    if (/双手|共同|展开|接住/.test(name)) {
      form.hands[0] = point(chest[0] - 0.11, height, chest[2] + 0.28);
      form.elbows[0] = add(chest, point(-0.23, -0.25, 0.15));
    }
  }
  if (/低头|视线向下|垂肩/.test(name)) form.head = add(head, point(0.02, -0.06, 0.08));
  if (/抬头|抬下巴|视线向上/.test(name)) form.head = add(head, point(0.02, 0.06, -0.07));
  if (/侧头|侧转|斜肩|回头|眼角/.test(name)) form.head[0] += 0.08;
  if (pose.people === 2) {
    if (second && /一站一坐|一人坐椅|一人蹲|一人俯身|拉坐地/.test(name)) {
      const helper = standing();
      if (/拉坐地/.test(name)) {
        helper.chest = point(0, 1.38, 0.16);
        helper.head = point(0, 1.63, 0.24);
        helper.elbows[0] = point(-0.24, 1.06, 0.28);
        helper.hands[0] = point(-0.28, 0.74, 0.44);
      }
      return helper;
    }
    if (/牵|递|交接|击掌|击拳|伸掌|拉手|共同|协作|扶/.test(name)) {
      form.elbows[1] = add(chest, point(0.29, -0.15, 0.13));
      form.hands[1] = add(chest, point(0.43, -0.03, 0.22));
    }
    if (/一人靠肩/.test(name) && !second) {
      form.chest[0] += 0.11;
      form.head[0] += 0.17;
      form.head[1] -= 0.045;
    }
  }
  refineForm(form, pose, second);
  const target = second ? secondPersonTargets[pose.id] : poseTargets[pose.id];
  if (target) {
    form.hip = target.hip ?? form.hip;
    form.chest = target.chest ?? form.chest;
    form.head = target.head ?? form.head;
    form.elbows = [target.leftElbow ?? form.elbows[0], target.rightElbow ?? form.elbows[1]];
    form.hands = [target.leftHand ?? form.hands[0], target.rightHand ?? form.hands[1]];
    form.knees = [target.leftKnee ?? form.knees[0], target.rightKnee ?? form.knees[1]];
    form.feet = [target.leftFoot ?? form.feet[0], target.rightFoot ?? form.feet[1]];
  }
  return form;
}

const cameraConfigs: Record<PoseView, { azimuth: number; pitch: number }> = {
  front: { azimuth: 0.08, pitch: 0.08 },
  threeQuarter: { azimuth: 0.66, pitch: 0.12 },
  side: { azimuth: 1.48, pitch: 0.07 },
  highAngle: { azimuth: 0.42, pitch: 0.62 },
  lowAngle: { azimuth: 0.36, pitch: -0.34 },
};

type Sample = { x: number; y: number; depth: number };

type DrawOp = {
  depth: number;
  order: number;
  person: number;
  bounds: [number, number, number, number];
  draw: (ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number, scale: number, depthNorm: (d: number) => number) => void;
};

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function depthGray(t: number) {
  const c = Math.round(clamp(54 + t * 190, 42, 248));
  return `rgb(${c},${c},${c})`;
}

function depthShade(t: number, delta: number) {
  const c = Math.round(clamp(54 + t * 190 + delta, 24, 255));
  return `rgb(${c},${c},${c})`;
}

function addBounds(points: Sample[], pad: number): [number, number, number, number] {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    if (p.x - pad < x0) x0 = p.x - pad;
    if (p.x + pad > x1) x1 = p.x + pad;
    if (p.y - pad < y0) y0 = p.y - pad;
    if (p.y + pad > y1) y1 = p.y + pad;
  }
  return [x0, x1, y0, y1];
}

function drawTaperedSegment(
  ctx: CanvasRenderingContext2D,
  pA: Vec2,
  pB: Vec2,
  rA: number,
  rMidL: number,
  rMidR: number,
  rB: number,
  tMid: number,
  fillStyle: string | CanvasGradient,
  strokeStyle: string | null,
  lineWidth: number,
  guideStyle: string | null,
) {
  const dx = pB[0] - pA[0];
  const dy = pB[1] - pA[1];
  const dist = Math.hypot(dx, dy);

  ctx.beginPath();
  if (dist < Math.max(rA, rB) * 0.55) {
    const r = Math.max(rA, rB);
    ctx.ellipse((pA[0] + pB[0]) * 0.5, (pA[1] + pB[1]) * 0.5, r, r * 0.96, 0, 0, Math.PI * 2);
  } else {
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;

    const aL: Vec2 = [pA[0] + nx * rA, pA[1] + ny * rA];
    const aR: Vec2 = [pA[0] - nx * rA, pA[1] - ny * rA];
    const bL: Vec2 = [pB[0] + nx * rB, pB[1] + ny * rB];
    const bR: Vec2 = [pB[0] - nx * rB, pB[1] - ny * rB];

    const mX = pA[0] + dx * tMid;
    const mY = pA[1] + dy * tMid;
    const mL: Vec2 = [mX + nx * rMidL, mY + ny * rMidL];
    const mR: Vec2 = [mX - nx * rMidR, mY - ny * rMidR];

    const capA = rA * 0.65;
    const capB = rB * 0.65;

    ctx.moveTo(aL[0], aL[1]);
    ctx.quadraticCurveTo(mL[0], mL[1], bL[0], bL[1]);
    ctx.bezierCurveTo(
      bL[0] + ux * capB,
      bL[1] + uy * capB,
      bR[0] + ux * capB,
      bR[1] + uy * capB,
      bR[0],
      bR[1],
    );
    ctx.quadraticCurveTo(mR[0], mR[1], aR[0], aR[1]);
    ctx.bezierCurveTo(
      aR[0] - ux * capA,
      aR[1] - uy * capA,
      aL[0] - ux * capA,
      aL[1] - uy * capA,
      aL[0],
      aL[1],
    );
    ctx.closePath();
  }

  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Subtle mannequin anatomical centerline
  if (guideStyle && dist > rA * 1.4) {
    ctx.beginPath();
    ctx.moveTo(pA[0] + (dx / dist) * (rA * 0.45), pA[1] + (dy / dist) * (rA * 0.45));
    ctx.lineTo(pB[0] - (dx / dist) * (rB * 0.45), pB[1] - (dy / dist) * (rB * 0.45));
    ctx.strokeStyle = guideStyle;
    ctx.lineWidth = Math.max(0.6, lineWidth * 0.42);
    ctx.stroke();
  }
}

function buildFigureOps(
  form: Form,
  pose: LegacyPose,
  yaw: number,
  shiftX: number,
  person: number,
  project: (p: Point) => Sample,
  mode: PoseRenderMode,
): DrawOp[] {
  const ops: DrawOp[] = [];
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const toWorld = ([x, y, z]: Point): Point => [cosY * x + sinY * z + shiftX, y, -sinY * x + cosY * z];
  const vecWorld = ([x, y, z]: Point): Point => [cosY * x + sinY * z, y, -sinY * x + cosY * z];

  const isLine = mode === 'line';
  const isDepth = mode === 'depth';
  const ink = person === 0 ? '#181e27' : '#2d3748';
  const paper = person === 0 ? '#ffffff' : '#f1f4f8';
  const guide = person === 0 ? 'rgba(30, 41, 59, 0.28)' : 'rgba(45, 55, 72, 0.28)';
  const sil = person === 0 ? '#181e27' : '#556070';

  const sideOn = /侧卧|侧向前臂/.test(pose.name);
  const { hip, chest, head, elbows, hands, knees, feet } = form;

  const upTorso = normalize3(sub(chest, hip));
  const localForward = point(0, 0, 1);
  const localRight = sideOn ? point(0.32, 0.94, 0) : normalize3(cross3(point(0, 1, 0), localForward));
  const shoulder = (side: number): Point =>
    add(chest, sideOn ? point(0.055 * side, 0.13 * side, 0) : point(0.165 * side, -0.015, 0));
  const hipSocket = (side: number): Point =>
    add(hip, sideOn ? point(0.045 * side, 0.1 * side, 0) : point(0.098 * side, -0.025, 0));

  const pushLimb = (
    aLocal: Point,
    bLocal: Point,
    rA: number,
    rMidL: number,
    rMidR: number,
    rB: number,
    tMid: number,
    order: number,
    withGuide = true,
  ) => {
    const aW = toWorld(aLocal);
    const bW = toWorld(bLocal);
    const sA = project(aW);
    const sB = project(bW);
    const depth = (sA.depth + sB.depth) * 0.5;
    const maxR = Math.max(rA, rMidL, rMidR, rB);
    ops.push({
      depth,
      order,
      person,
      bounds: addBounds([sA, sB], maxR),
      draw: (ctx, sx, sy, scale, depthNorm) => {
        const pA: Vec2 = [sx(sA.x), sy(sA.y)];
        const pB: Vec2 = [sx(sB.x), sy(sB.y)];
        const lw = clamp(scale * 0.0085, 1.05, 2.3);
        let fill: string | CanvasGradient = isLine ? paper : sil;
        if (isDepth) {
          const dx = pB[0] - pA[0];
          const dy = pB[1] - pA[1];
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const midX = (pA[0] + pB[0]) * 0.5;
          const midY = (pA[1] + pB[1]) * 0.5;
          const t = depthNorm(depth);
          const grad = ctx.createLinearGradient(
            midX - nx * maxR * scale,
            midY - ny * maxR * scale,
            midX + nx * maxR * scale,
            midY + ny * maxR * scale,
          );
          grad.addColorStop(0, depthShade(t, -26));
          grad.addColorStop(0.45, depthShade(t, 18));
          grad.addColorStop(1, depthShade(t, -22));
          fill = grad;
        }
        drawTaperedSegment(
          ctx,
          pA,
          pB,
          rA * scale,
          rMidL * scale,
          rMidR * scale,
          rB * scale,
          tMid,
          fill,
          isLine ? ink : null,
          lw,
          isLine && withGuide ? guide : null,
        );
      },
    });
  };

  const pushJointCap = (localPos: Point, radius: number, order: number, style: 'ring' | 'patella' = 'ring') => {
    const s = project(toWorld(localPos));
    ops.push({
      depth: s.depth + 0.012,
      order,
      person,
      bounds: addBounds([s], radius),
      draw: (ctx, sx, sy, scale, depthNorm) => {
        if (!isLine && !isDepth) return;
        const cx = sx(s.x);
        const cy = sy(s.y);
        const r = radius * scale;
        const lw = clamp(scale * 0.0068, 0.85, 1.75);
        ctx.save();
        ctx.beginPath();
        if (style === 'patella') {
          ctx.ellipse(cx, cy, r * 0.86, r * 1.04, 0, 0, Math.PI * 2);
        } else {
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        }
        if (isLine) {
          ctx.fillStyle = paper;
          ctx.fill();
          ctx.strokeStyle = ink;
          ctx.lineWidth = lw;
          ctx.stroke();
          if (style === 'ring') {
            ctx.beginPath();
            ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
            ctx.strokeStyle = guide;
            ctx.lineWidth = Math.max(0.6, lw * 0.7);
            ctx.stroke();
          }
        } else if (isDepth) {
          const t = depthNorm(s.depth);
          const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
          g.addColorStop(0, depthShade(t, 22));
          g.addColorStop(1, depthShade(t, -18));
          ctx.fillStyle = g;
          ctx.fill();
        }
        ctx.restore();
      },
    });
  };

  // 1. Legs (if full body)
  if (!pose.upper) {
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const sock = hipSocket(side);
      // Thigh: full upper thigh tapering cleanly toward knee
      pushLimb(sock, knees[i], 0.088, 0.082, 0.072, 0.054, 0.36, 10);
      // Calf: muscular upper calf (gastrocnemius) tapering sharply to ankle
      pushLimb(knees[i], feet[i], 0.054, 0.060, 0.052, 0.030, 0.34, 12);
      // Kneecap (patella)
      pushJointCap(knees[i], 0.034, 15, 'patella');
      // Foot silhouette: ankle -> heel -> arch -> toe
      const footAnkle = feet[i];
      const footHeel = add(footAnkle, point(side * 0.008, -0.044, -0.042));
      const footToe = add(footAnkle, point(side * 0.026, -0.048, 0.142));
      const footInstep = add(footAnkle, point(side * 0.014, -0.010, 0.068));
      const sAnk = project(toWorld(footAnkle));
      const sHeel = project(toWorld(footHeel));
      const sToe = project(toWorld(footToe));
      const sInstep = project(toWorld(footInstep));
      const footDepth = (sAnk.depth + sToe.depth) * 0.5;
      ops.push({
        depth: footDepth,
        order: 14,
        person,
        bounds: addBounds([sAnk, sHeel, sToe, sInstep], 0.036),
        draw: (ctx, sx, sy, scale, depthNorm) => {
          const lw = clamp(scale * 0.0085, 1.0, 2.2);
          const ax = sx(sAnk.x);
          const ay = sy(sAnk.y);
          const hx = sx(sHeel.x);
          const hy = sy(sHeel.y);
          const tx = sx(sToe.x);
          const ty = sy(sToe.y);
          const ix = sx(sInstep.x);
          const iy = sy(sInstep.y);
          const rToe = 0.028 * scale;
          const rHeel = 0.028 * scale;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ax, ay - 0.018 * scale);
          ctx.quadraticCurveTo(ix, iy, tx, ty - rToe * 0.6);
          ctx.quadraticCurveTo(tx + (tx >= hx ? rToe : -rToe) * 0.7, ty + rToe * 0.45, tx, ty + rToe * 0.75);
          ctx.lineTo(hx, hy + rHeel * 0.55);
          ctx.quadraticCurveTo(hx - (tx >= hx ? rHeel : -rHeel) * 0.7, hy, ax, ay - 0.018 * scale);
          ctx.closePath();

          ctx.fillStyle = isLine ? paper : isDepth ? depthGray(depthNorm(footDepth)) : sil;
          ctx.fill();
          if (isLine) {
            ctx.strokeStyle = ink;
            ctx.lineWidth = lw;
            ctx.lineJoin = 'round';
            ctx.stroke();
            // Ankle cuff line
            ctx.beginPath();
            ctx.arc(ax, ay, 0.025 * scale, 0, Math.PI * 2);
            ctx.fillStyle = paper;
            ctx.fill();
            ctx.strokeStyle = ink;
            ctx.lineWidth = lw * 0.78;
            ctx.stroke();
          }
          ctx.restore();
        },
      });
    }
  }

  // 2. Sculpted Pelvis
  const waistCenter = mix(hip, chest, 0.34);
  const pelvisPtsLocal = [
    add(waistCenter, scaleVec(localRight, -0.105)),
    add(waistCenter, scaleVec(localRight, 0.105)),
    add(hip, scaleVec(localRight, 0.148)),
    add(hip, add(scaleVec(localRight, 0.06), point(0, -0.115, 0))),
    add(hip, point(0, -0.125, 0.01)),
    add(hip, add(scaleVec(localRight, -0.06), point(0, -0.115, 0))),
    add(hip, scaleVec(localRight, -0.148)),
  ];
  const pelvisSampled = pelvisPtsLocal.map(p => project(toWorld(p)));
  const pelvisCenterS = project(toWorld(hip));
  const pelvisTopMidS = project(toWorld(waistCenter));
  const pelvisBotMidS = project(toWorld(add(hip, point(0, -0.12, 0.01))));

  ops.push({
    depth: pelvisCenterS.depth,
    order: 20,
    person,
    bounds: addBounds(pelvisSampled, 0.045),
    draw: (ctx, sx, sy, scale, depthNorm) => {
      const lw = clamp(scale * 0.0088, 1.05, 2.3);
      const pts: Vec2[] = pelvisSampled.map(p => [sx(p.x), sy(p.y)]);
      // Minimum width safeguard for pure side view
      const wSpan = Math.hypot(pts[2][0] - pts[6][0], pts[2][1] - pts[6][1]);
      const cx = sx(pelvisCenterS.x);
      const cy = sy(pelvisCenterS.y);
      ctx.save();
      ctx.beginPath();
      if (wSpan < 0.11 * scale) {
        // Side profile pelvis block
        ctx.ellipse(cx, cy - 0.01 * scale, 0.105 * scale, 0.12 * scale, 0, 0, Math.PI * 2);
      } else {
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.quadraticCurveTo((pts[0][0] + pts[1][0]) * 0.5, (pts[0][1] + pts[1][1]) * 0.5 + 0.015 * scale, pts[1][0], pts[1][1]);
        ctx.bezierCurveTo(pts[1][0] + 0.025 * scale, pts[1][1] + 0.025 * scale, pts[2][0] + 0.01 * scale, pts[2][1] - 0.02 * scale, pts[2][0], pts[2][1]);
        ctx.quadraticCurveTo(pts[3][0], pts[3][1], pts[4][0], pts[4][1]);
        ctx.quadraticCurveTo(pts[5][0], pts[5][1], pts[6][0], pts[6][1]);
        ctx.bezierCurveTo(pts[6][0] - 0.01 * scale, pts[6][1] - 0.02 * scale, pts[0][0] - 0.025 * scale, pts[0][1] + 0.025 * scale, pts[0][0], pts[0][1]);
        ctx.closePath();
      }
      ctx.fillStyle = isLine ? paper : isDepth ? depthGray(depthNorm(pelvisCenterS.depth)) : sil;
      ctx.fill();
      if (isLine) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = lw;
        ctx.lineJoin = 'round';
        ctx.stroke();
        // Subtle pelvic centerline
        ctx.beginPath();
        ctx.moveTo(sx(pelvisTopMidS.x), sy(pelvisTopMidS.y));
        ctx.lineTo(sx(pelvisBotMidS.x), sy(pelvisBotMidS.y));
        ctx.strokeStyle = guide;
        ctx.lineWidth = Math.max(0.65, lw * 0.45);
        ctx.stroke();
      }
      ctx.restore();
    },
  });

  // 3. Sculpted Ribcage / Upper Torso
  const torsoPtsLocal = [
    add(chest, add(scaleVec(localRight, -0.155), point(0, 0.032, 0))), // left shoulder top
    add(chest, point(0, 0.052, 0)), // collarbone center
    add(chest, add(scaleVec(localRight, 0.155), point(0, 0.032, 0))), // right shoulder top
    add(chest, add(scaleVec(localRight, 0.145), point(0, -0.095, 0.015))), // right ribcage
    add(waistCenter, scaleVec(localRight, 0.102)), // right waist
    add(waistCenter, scaleVec(localRight, -0.102)), // left waist
    add(chest, add(scaleVec(localRight, -0.145), point(0, -0.095, 0.015))), // left ribcage
  ];
  const torsoSampled = torsoPtsLocal.map(p => project(toWorld(p)));
  const chestCenterS = project(toWorld(chest));
  const sternumTopS = project(toWorld(add(chest, point(0, 0.045, 0.06))));
  const sternumBotS = project(toWorld(add(waistCenter, point(0, 0, 0.045))));
  const bustLineL = project(toWorld(add(chest, add(scaleVec(localRight, -0.115), point(0, -0.065, 0.075)))));
  const bustLineR = project(toWorld(add(chest, add(scaleVec(localRight, 0.115), point(0, -0.065, 0.075)))));
  const bustLineC = project(toWorld(add(chest, point(0, -0.08, 0.09))));

  ops.push({
    depth: chestCenterS.depth + 0.005,
    order: 24,
    person,
    bounds: addBounds(torsoSampled, 0.055),
    draw: (ctx, sx, sy, scale, depthNorm) => {
      const lw = clamp(scale * 0.009, 1.1, 2.35);
      const pts: Vec2[] = torsoSampled.map(p => [sx(p.x), sy(p.y)]);
      const shoulderSpan = Math.hypot(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1]);
      const cx = sx(chestCenterS.x);
      const cy = sy(chestCenterS.y);
      const wx = sx(pelvisTopMidS.x);
      const wy = sy(pelvisTopMidS.y);
      const torsoAngle = Math.atan2(wy - cy, wx - cx) - Math.PI * 0.5;

      ctx.save();
      ctx.beginPath();
      if (shoulderSpan < 0.13 * scale) {
        // Clean anatomical side-profile ribcage
        ctx.translate((cx + wx) * 0.5, (cy + wy) * 0.5);
        ctx.rotate(torsoAngle);
        ctx.ellipse(0, 0, 0.108 * scale, 0.195 * scale, 0, 0, Math.PI * 2);
      } else {
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.quadraticCurveTo(pts[1][0], pts[1][1] - 0.012 * scale, pts[2][0], pts[2][1]);
        ctx.bezierCurveTo(pts[3][0] + 0.01 * scale, pts[3][1], pts[4][0] + 0.01 * scale, pts[4][1] - 0.04 * scale, pts[4][0], pts[4][1]);
        ctx.quadraticCurveTo((pts[4][0] + pts[5][0]) * 0.5, (pts[4][1] + pts[5][1]) * 0.5 + 0.018 * scale, pts[5][0], pts[5][1]);
        ctx.bezierCurveTo(pts[5][0] - 0.01 * scale, pts[5][1] - 0.04 * scale, pts[6][0] - 0.01 * scale, pts[6][1], pts[0][0], pts[0][1]);
        ctx.closePath();
      }
      if (isDepth) {
        const t = depthNorm(chestCenterS.depth);
        const g = ctx.createRadialGradient(cx, cy, 0.02 * scale, cx, cy, 0.24 * scale);
        g.addColorStop(0, depthShade(t, 24));
        g.addColorStop(1, depthShade(t, -22));
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = isLine ? paper : sil;
      }
      ctx.fill();
      if (isLine) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = lw;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Anatomical sternum centerline & ribcage arc (when not fully side-on)
        if (shoulderSpan >= 0.13 * scale) {
          ctx.beginPath();
          ctx.moveTo(sx(sternumTopS.x), sy(sternumTopS.y));
          ctx.lineTo(sx(sternumBotS.x), sy(sternumBotS.y));
          ctx.moveTo(sx(bustLineL.x), sy(bustLineL.y));
          ctx.quadraticCurveTo(sx(bustLineC.x), sy(bustLineC.y), sx(bustLineR.x), sy(bustLineR.y));
          ctx.strokeStyle = guide;
          ctx.lineWidth = Math.max(0.65, lw * 0.48);
          ctx.stroke();
        }
      }
      ctx.restore();
    },
  });

  // 4. Neck
  const neckBottom = add(chest, point(0, 0.035, 0));
  const neckTop = mix(chest, head, 0.74);
  pushLimb(neckBottom, neckTop, 0.046, 0.040, 0.040, 0.038, 0.5, 26, false);

  // 5. Sculpted Loomis Mannequin Head
  const neckDir = normalize3(sub(head, chest));
  const headCenterS = project(toWorld(head));
  const chinLocal = add(head, add(scaleVec(neckDir, -0.105), point(0, 0, 0.045)));
  const crownLocal = add(head, scaleVec(neckDir, 0.108));
  const faceFrontLocal = add(head, point(0, -0.01, 0.095));
  const browL = add(head, add(scaleVec(localRight, -0.088), point(0, 0.008, 0.02)));
  const browR = add(head, add(scaleVec(localRight, 0.088), point(0, 0.008, 0.02)));
  const earR = add(head, add(scaleVec(localRight, 0.086), point(0, -0.015, -0.015)));
  const earL = add(head, add(scaleVec(localRight, -0.086), point(0, -0.015, -0.015)));

  const sChin = project(toWorld(chinLocal));
  const sCrown = project(toWorld(crownLocal));
  const sFaceFront = project(toWorld(faceFrontLocal));
  const sBrowL = project(toWorld(browL));
  const sBrowR = project(toWorld(browR));
  const sEarL = project(toWorld(earL));
  const sEarR = project(toWorld(earR));

  const forwardWorld = vecWorld(point(0, 0, 1));
  const forwardProj = project(forwardWorld);

  ops.push({
    depth: headCenterS.depth + 0.01,
    order: 30,
    person,
    bounds: addBounds([headCenterS, sChin, sCrown], 0.115),
    draw: (ctx, sx, sy, scale, depthNorm) => {
      const lw = clamp(scale * 0.009, 1.1, 2.35);
      const cx = sx(headCenterS.x);
      const cy = sy(headCenterS.y);
      const crX = sx(sCrown.x);
      const crY = sy(sCrown.y);
      const chX = sx(sChin.x);
      const chY = sy(sChin.y);

      const headAxisAngle = Math.atan2(chY - crY, chX - crX) - Math.PI * 0.5;
      const rx = 0.094 * scale;
      const ry = 0.116 * scale;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(headAxisAngle);

      // Cranium + tapered jawline contour (authentic art mannequin head)
      ctx.beginPath();
      ctx.moveTo(0, -ry);
      ctx.bezierCurveTo(rx * 1.04, -ry, rx * 1.05, -ry * 0.12, rx * 0.84, ry * 0.36);
      ctx.bezierCurveTo(rx * 0.62, ry * 0.80, rx * 0.28, ry * 1.02, 0, ry * 1.04);
      ctx.bezierCurveTo(-rx * 0.28, ry * 1.02, -rx * 0.62, ry * 0.80, -rx * 0.84, ry * 0.36);
      ctx.bezierCurveTo(-rx * 1.05, -ry * 0.12, -rx * 1.04, -ry, 0, -ry);
      ctx.closePath();

      if (isDepth) {
        const t = depthNorm(headCenterS.depth);
        const g = ctx.createRadialGradient(-rx * 0.2, -ry * 0.25, rx * 0.1, 0, 0, ry * 1.1);
        g.addColorStop(0, depthShade(t, 26));
        g.addColorStop(1, depthShade(t, -26));
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = isLine ? paper : sil;
      }
      ctx.fill();

      if (isLine) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = lw;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Loomis facial crosshairs (only if facing roughly toward camera)
        const facingShift = clamp(forwardProj.x * 0.62, -0.72, 0.72);
        const isFrontFacing = forwardProj.depth > -0.38;
        if (isFrontFacing) {
          ctx.beginPath();
          // Vertical center contour line
          ctx.moveTo(facingShift * rx * 0.35, -ry * 0.94);
          ctx.quadraticCurveTo(facingShift * rx * 1.05, 0, facingShift * rx * 0.55, ry * 0.98);
          // Horizontal brow line
          ctx.moveTo(-rx * 0.92, -ry * 0.04);
          ctx.quadraticCurveTo(facingShift * rx * 0.3, ry * 0.12, rx * 0.92, -ry * 0.04);
          ctx.strokeStyle = 'rgba(24, 30, 39, 0.42)';
          ctx.lineWidth = Math.max(0.7, lw * 0.52);
          ctx.stroke();
        }
      }
      ctx.restore();

      // Subtle ear oval in line-art mode
      if (isLine) {
        for (const earS of [sEarL, sEarR]) {
          if (earS.depth > headCenterS.depth - 0.045) {
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(sx(earS.x), sy(earS.y), 0.015 * scale, 0.026 * scale, headAxisAngle, 0, Math.PI * 2);
            ctx.fillStyle = paper;
            ctx.fill();
            ctx.strokeStyle = ink;
            ctx.lineWidth = lw * 0.72;
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      // Keep unused reference clean
      void sFaceFront;
      void sBrowL;
      void sBrowR;
    },
  });

  // 6. Arms + Hands + Shoulder/Elbow Joints
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const sh = shoulder(side);
    // Upper arm: deltoid taper -> elbow
    pushLimb(sh, elbows[i], 0.052, 0.047, 0.044, 0.036, 0.35, 34);
    // Forearm: fuller upper forearm -> slender wrist
    pushLimb(elbows[i], hands[i], 0.038, 0.040, 0.036, 0.023, 0.30, 36);
    // Shoulder cap & elbow ring
    pushJointCap(sh, 0.042, 33, 'ring');
    pushJointCap(elbows[i], 0.027, 37, 'ring');

    // Anatomical tapered hand (palm + fingers)
    const forearmDir = normalize3(sub(hands[i], elbows[i]));
    const handTip = add(hands[i], scaleVec(forearmDir, 0.115));
    pushLimb(hands[i], handTip, 0.024, 0.030, 0.023, 0.011, 0.42, 38, false);
    pushJointCap(hands[i], 0.018, 39, 'ring');
  }

  void upTorso;
  return ops;
}

export function renderPose(canvas: HTMLCanvasElement, pose: LegacyPose, view: PoseView, options: RenderPoseOptions = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const mode: PoseRenderMode = options.mode ?? 'line';
  const mirror = options.mirror ?? false;
  const showGrid = options.showGrid ?? true;
  const { width, height } = canvas;

  const name = pose.name;
  const face = /面对面|相对|对视|递|牵|交接|扶住/.test(name);
  const back = /背靠背|背对背/.test(name);
  const horizontal = pose.primary === '躺卧';
  const nameTurn = /背身|露出后颈/.test(name)
    ? 2.6
    : /侧脸|身体侧转|侧身|横坐/.test(name)
      ? 0.86
      : /回身|回头|转身|肩朝前/.test(name)
        ? 0.44
        : 0;
  const baseYaw = horizontal ? 0.72 : pose.primary === '地面支撑' ? 0.35 : nameTurn;
  const spacing = face ? 0.39 : /靠肩/.test(name) ? 0.245 : 0.32;

  const { azimuth, pitch } = cameraConfigs[view];
  const cosA = Math.cos(azimuth);
  const sinA = Math.sin(azimuth);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const project = ([x, y, z]: Point): Sample => {
    const depth = -sinA * x + cosA * z;
    return {
      x: cosA * x + sinA * z,
      y: -y * cosP + depth * sinP,
      depth: depth * cosP + y * sinP,
    };
  };

  const ops: DrawOp[] =
    pose.people === 2
      ? [
        ...buildFigureOps(getForm(pose, false), pose, face ? 0.57 : back ? -0.7 : 0.11, -spacing, 0, project, mode),
        ...buildFigureOps(getForm(pose, true), pose, face ? -0.57 : back ? 0.7 : -0.12, spacing, 1, project, mode),
      ]
      : buildFigureOps(getForm(pose, false), pose, baseYaw, 0, 0, project, mode);

  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  let minDepth = Infinity;
  let maxDepth = -Infinity;

  for (const op of ops) {
    if (op.bounds[0] < x0) x0 = op.bounds[0];
    if (op.bounds[1] > x1) x1 = op.bounds[1];
    if (op.bounds[2] < y0) y0 = op.bounds[2];
    if (op.bounds[3] > y1) y1 = op.bounds[3];
    if (op.depth < minDepth) minDepth = op.depth;
    if (op.depth > maxDepth) maxDepth = op.depth;
  }

  const spanX = Math.max(0.25, x1 - x0);
  const spanY = Math.max(0.25, y1 - y0);
  const scale = Math.min((width * 0.78) / spanX, (height * 0.80) / spanY);
  const centerX = width * 0.5 - (x0 + x1) * scale * 0.5;
  const centerY = height * 0.5 - (y0 + y1) * scale * 0.5;

  const sx = (x: number) => centerX + x * scale;
  const sy = (y: number) => centerY + y * scale;
  const depthRange = Math.max(0.35, maxDepth - minDepth);
  const depthNorm = (d: number) => clamp((d - minDepth) / depthRange, 0, 1);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Studio background
  if (mode === 'depth') {
    ctx.fillStyle = '#0c0f14';
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = '#fafbfc';
    ctx.fillRect(0, 0, width, height);
  }

  // Optional studio guide grid
  if (showGrid) {
    const gridStep = width / 12;
    ctx.strokeStyle = mode === 'depth' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.055)';
    ctx.lineWidth = Math.max(0.7, width / 900);
    ctx.beginPath();
    for (let gx = gridStep; gx < width; gx += gridStep) {
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
    }
    for (let gy = gridStep; gy < height; gy += gridStep) {
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
    }
    ctx.stroke();

    // Subtle vertical center axis
    ctx.strokeStyle = mode === 'depth' ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.09)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(width * 0.5, height * 0.06);
    ctx.lineTo(width * 0.5, height * 0.94);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Apply horizontal mirror transform for figure + props
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }

  // Ground contact shadow
  if (!pose.upper && mode !== 'depth') {
    ctx.fillStyle = mode === 'silhouette' ? 'rgba(15, 23, 42, 0.12)' : 'rgba(15, 23, 42, 0.075)';
    ctx.beginPath();
    ctx.ellipse(
      width * 0.5,
      Math.min(height * 0.93, sy(y1) + height * 0.015),
      Math.min(width * 0.34, spanX * scale * 0.4),
      height * 0.016,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Minimal architectural prop line-art (stair step for P036, seat for solo seated chair poses)
  const drawPropPoly = (corners: Point[], fillColor: string, strokeColor: string) => {
    const pts = corners.map(p => {
      const s = project(p);
      return [sx(s.x), sy(s.y)] as const;
    });
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const pt of pts.slice(1)) ctx.lineTo(pt[0], pt[1]);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1, width * 0.0024);
    ctx.stroke();
  };

  if (pose.id === 'P036') {
    const step: Point[] = [point(-0.42, 0.19, 0.24), point(0.07, 0.19, 0.24), point(0.07, 0.19, 0.6), point(-0.42, 0.19, 0.6)];
    const propFill1 = mode === 'depth' ? '#242933' : '#eceff4';
    const propFill2 = mode === 'depth' ? '#2d3340' : '#f4f6f9';
    const propStroke = mode === 'depth' ? '#475063' : '#94a3b8';
    drawPropPoly([step[3], step[2], point(0.07, 0, 0.6), point(-0.42, 0, 0.6)], propFill1, propStroke);
    drawPropPoly(step, propFill2, propStroke);
  }
  if (pose.people === 1 && pose.primary === '坐' && /椅|凳|沙发/.test(name)) {
    const seat: Point[] = [point(-0.32, 0.42, -0.32), point(0.32, 0.42, -0.32), point(0.32, 0.42, 0.24), point(-0.32, 0.42, 0.24)];
    const propFill = mode === 'depth' ? '#242933' : '#f1f4f8';
    const propStroke = mode === 'depth' ? '#475063' : '#94a3b8';
    drawPropPoly(seat, propFill, propStroke);
    ctx.strokeStyle = propStroke;
    ctx.lineWidth = Math.max(1, width * 0.0024);
    for (const corner of seat) {
      const topS = project(corner);
      const botS = project(point(corner[0], 0.025, corner[2]));
      ctx.beginPath();
      ctx.moveTo(sx(topS.x), sy(topS.y));
      ctx.lineTo(sx(botS.x), sy(botS.y));
      ctx.stroke();
    }
  }

  // Painter's algorithm sort: far -> near
  ops.sort((a, b) => a.depth - b.depth || a.order - b.order);
  for (const op of ops) {
    op.draw(ctx, sx, sy, scale, depthNorm);
  }

  ctx.restore();
}
