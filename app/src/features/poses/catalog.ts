import catalog from './catalog.json';

export const views = {
  front: '正面',
  threeQuarter: '斜侧',
  side: '侧面',
  highAngle: '俯拍',
  lowAngle: '仰拍',
} as const;

export type PoseView = keyof typeof views;
export type PoseDisplayMode = 'clay' | 'depth' | 'normal' | 'line' | 'openpose' | 'silhouette';

// Original studio sculpture maquette style prompt prefix (distinct from comic/anime line art)
export const CLAY_MODEL_STYLE_PROMPT =
  'Minimalist 3D matte warm-ivory clay sculpture maquette figure, smooth museum-grade plaster/clay finish with soft studio softbox lighting and gentle volumetric shadows, subtle sculptural anatomical planes, completely featureless smooth sculpted head, NO black outlines, NO anime ball joints, NO text, NO watermark, clean seamless warm off-white studio backdrop (#F6F5F2), crisp vertical 3:4 framing';

export const facets = [
  { key: 'stance', label: '姿态' },
  { key: 'style', label: '拍摄调性' },
  { key: 'group', label: '场景分组' },
  { key: 'view', label: '拍摄视角' },
  { key: 'framing', label: '取景' },
  { key: 'people', label: '人数' },
] as const;

type Facet = typeof facets[number]['key'];

export interface CatalogRig {
  figures: {
    position?: [number, number, number];
    yaw?: number;
    scale?: number;
    clip?: 'idle' | 'walk' | 'run' | 'sad_pose' | 'sneak_pose';
    clipTime?: number;
    bones?: Partial<Record<string, [number, number, number]>>;
    ik?: {
      limb: 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';
      target: [number, number, number];
      pole: [number, number, number];
      worldSpace?: boolean;
    }[];
    fingerCurl?: [number, number];
    autoGround?: boolean;
  }[];
  plinth?: { pos: [number, number, number]; size: [number, number, number] };
  cameraTargetY?: number;
  cameraDist?: number;
}

interface CatalogRow {
  id: string;
  name: string;
  group: string;
  style: '日常人像' | '杂志大片' | '高定魅惑' | '出片精选';
  series: '单人全身' | '上半身' | '双人互动';
  view: PoseView;
  stance: string;
  framing: string;
  en: string;
  rig?: CatalogRig;
}

export const poses = (catalog as unknown as CatalogRow[]).map((row, index) => {
  const people = row.series === '双人互动' ? 2 : 1;
  const upper = row.series === '上半身';
  const hasImage = true;
  const image = `/poses/thumbs/${row.id}.webp`;
  const viewLabel = views[row.view];
  const tags: Record<Facet, string[]> = {
    stance: [row.stance],
    style: [row.style],
    group: [row.group],
    view: [viewLabel],
    framing: [row.framing],
    people: [people === 2 ? '双人' : '单人'],
  };
  const searchText = [
    row.id,
    row.name,
    row.group,
    row.style,
    row.series,
    row.stance,
    row.framing,
    viewLabel,
    row.en,
    people === 2 ? '双人' : '单人',
  ].join(' ').toLowerCase();

  return {
    ...row,
    index,
    people,
    upper,
    hasImage,
    image,
    viewLabel,
    tags,
    searchText,
  };
});

export type Pose = typeof poses[number] & { isCustom?: boolean };
export type PromptLanguage = 'zh' | 'en';

const englishViews: Record<PoseView, string> = {
  front: 'front view',
  threeQuarter: 'three-quarter angle',
  side: 'side profile view',
  highAngle: 'high-angle shot from above',
  lowAngle: 'low-angle shot from below',
};

const englishFramings: Record<string, string> = {
  全身: 'full body',
  半身: 'upper body, waist-up',
  肩颈特写: 'head and shoulders close-up',
};

export function posePrompt(pose: Pose, language: PromptLanguage = 'zh', mirrored = false) {
  if (language === 'en') {
    const subject = pose.people === 2 ? 'two adult models' : 'one adult model';
    const mood = pose.style === '杂志大片' ? 'high-fashion magazine editorial photography, sculptural lighting' : 'natural lifestyle photography, candid soft light';
    const mirrorCue = mirrored ? ', horizontally mirrored composition' : '';
    return `${pose.en}, ${subject}, ${englishFramings[pose.framing] ?? 'full body'}, ${englishViews[pose.view]}${mirrorCue}, ${mood}`;
  }
  const subject = pose.people === 2 ? '双人互动' : '单人人像';
  const mirrorCue = mirrored ? '，水平镜像构图' : '';
  return `${pose.name}（${pose.style} · ${pose.group}），${subject}，${pose.framing}构图，${pose.viewLabel}机位${mirrorCue}。参考哑光雕塑素模的体块朝向、光影层次与重心落点，自由搭配服装、场景与质感。`;
}

export function poseGenerationPrompt(pose: Pose): string {
  const subject = pose.people === 2 ? 'Two minimalist matte clay sculpture figures (one female, one male proportions)' : 'One minimalist matte clay sculpture figure';
  return `${CLAY_MODEL_STYLE_PROMPT}. ${subject}, ${englishFramings[pose.framing] ?? 'full body'}, ${englishViews[pose.view]}. Pose: ${pose.en}.`;
}

export function similarPoses(target: Pose, limit = 6): Pose[] {
  return poses
    .filter(candidate => candidate.id !== target.id)
    .map(candidate => {
      let score = 0;
      if (candidate.group === target.group) score += 5;
      if (candidate.style === target.style) score += 2.5;
      if (candidate.series === target.series) score += 3;
      if (candidate.stance === target.stance) score += 2.5;
      if (candidate.view === target.view) score += 1;
      return { candidate, score };
    })
    .sort((a, b) => b.score - a.score || Math.abs(a.candidate.index - target.index) - Math.abs(b.candidate.index - target.index))
    .slice(0, limit)
    .map(item => item.candidate);
}
