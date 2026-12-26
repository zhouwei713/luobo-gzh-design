import type { CustomInteractionCard, CustomSvgTemplate } from '../../core/interactionCards';
import { deleteCloudAsset, syncCloudAssets, upsertCloudAsset } from '../../services/userAssetsSync';

export interface SavedCustomCardRecord {
  id: string;
  name: string;
  updatedAt: string;
  card: CustomInteractionCard;
}

const STORAGE_KEY = 'gzh_custom_interaction_cards_v1';
const MAX_SAVED_CARDS = 30;

export const CUSTOM_SVG_TEMPLATES: Array<{
  template: CustomSvgTemplate;
  name: string;
  tag: '动图 SVG' | '点击互动';
  desc: string;
  defaults: CustomInteractionCard;
}> = [
  {
    template: 'walker',
    name: '像素小人点阵片头',
    tag: '动图 SVG',
    desc: '戴眼镜像素小人走过 LED 点阵屏，实时揭幕自定义文字与倒影',
    defaults: {
      kind: 'custom',
      template: 'walker',
      title: '萝卜AI笔记',
      subtitle: '实战工作流',
      accentColor: '#0f766e',
      bgColor: '#ffffff',
      speed: 'normal',
      radius: 14,
    },
  },
  {
    template: 'follow',
    name: '动态引导关注条',
    tag: '动图 SVG',
    desc: '脉冲光环 + 跳动关注按钮，适合文末拉关注/在看',
    defaults: {
      kind: 'custom',
      template: 'follow',
      title: '萝卜哥的 AI 实验室',
      subtitle: '每周拆解高效率 AI 工具与实战工作流',
      ctaText: '+ 关注',
      badgeText: '萝',
      accentColor: '#0f766e',
      bgColor: '#ffffff',
      speed: 'normal',
      radius: 14,
    },
  },
  {
    template: 'quiz',
    name: '互动问答测验卡',
    tag: '点击互动',
    desc: '2~4 个选项，读者点击对应选项即时展开解析',
    defaults: {
      kind: 'custom',
      template: 'quiz',
      title: '一篇公众号文章前 3 秒最抓人的是？',
      subtitle: '点击任一选项查看解析',
      accentColor: '#0f766e',
      bgColor: '#ffffff',
      radius: 14,
      options: [
        { label: 'A. 清晰的大标题与呼吸感留白', feedback: '答对了！节奏和留白决定读者是否愿意继续往下滑。' },
        { label: 'B. 堆满炫酷特效和高饱和底色', feedback: '过载装饰会分散注意力，克制的层次感更耐看。' },
        { label: 'C. 密密麻麻一整屏纯文字', feedback: '手机端长段落压迫感强，适当分段+互动卡更易完读。' },
      ],
    },
  },
  {
    template: 'gallery',
    name: '多图点击切换画廊',
    tag: '点击互动',
    desc: '2~4 张图自由切换，适合步骤图 / 前后对比',
    defaults: {
      kind: 'custom',
      template: 'gallery',
      title: '三步看懂工作流升级前后',
      accentColor: '#0f766e',
      bgColor: '#ffffff',
      radius: 14,
      slides: [
        { label: '步骤 1', caption: '整理大纲与核心观点，1 分钟定结构' },
        { label: '步骤 2', caption: '套用统一视觉风格，实时预览公众号效果' },
        { label: '步骤 3', caption: '插入专属动图 SVG，一键复制到公众号后台' },
      ],
    },
  },
  {
    template: 'progress',
    name: '动态数据进度条',
    tag: '动图 SVG',
    desc: '自动循环增长的数据条，适合复盘与评测对比',
    defaults: {
      kind: 'custom',
      template: 'progress',
      title: '实测数据对比一览',
      subtitle: '自动循环增长动画 · 支持 1~4 项指标',
      accentColor: '#0f766e',
      bgColor: '#ffffff',
      speed: 'normal',
      radius: 14,
      bars: [
        { label: '导出速度提升', value: 92, unit: '%' },
        { label: '排版完读率', value: 78, unit: '%' },
        { label: '互动点击率', value: 64, unit: '%' },
      ],
    },
  },
  {
    template: 'marquee',
    name: '呼吸高亮金句卡',
    tag: '动图 SVG',
    desc: '左侧呼吸光条 + 脉冲原点，突出全文核心观点',
    defaults: {
      kind: 'custom',
      template: 'marquee',
      title: '核心观点 · 划重点',
      subtitle: '把繁琐的排版交给工具，把精力留给真正能打动读者的好内容。',
      ctaText: '—— 公众号工作台',
      accentColor: '#0f766e',
      bgColor: '#f6f5f2',
      speed: 'normal',
      radius: 14,
    },
  },
];

export function defaultCardForTemplate(template: CustomSvgTemplate): CustomInteractionCard {
  const found = CUSTOM_SVG_TEMPLATES.find((t) => t.template === template) ?? CUSTOM_SVG_TEMPLATES[0];
  return JSON.parse(JSON.stringify(found.defaults)) as CustomInteractionCard;
}

export function loadSavedCustomCards(): SavedCustomCardRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedCustomCardRecord =>
        Boolean(item) && typeof item.id === 'string' && typeof item.name === 'string' && item.card?.kind === 'custom',
    );
  } catch {
    return [];
  }
}

export function saveCustomCardRecord(record: Omit<SavedCustomCardRecord, 'id' | 'updatedAt'> & { id?: string }): SavedCustomCardRecord[] {
  const list = loadSavedCustomCards();
  const id = record.id || `cc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const nextItem: SavedCustomCardRecord = {
    id,
    name: record.name.trim() || record.card.title || '未命名自定义卡片',
    updatedAt: new Date().toISOString(),
    card: JSON.parse(JSON.stringify(record.card)) as CustomInteractionCard,
  };
  const filtered = list.filter((item) => item.id !== id);
  const next = [nextItem, ...filtered].slice(0, MAX_SAVED_CARDS);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  void upsertCloudAsset('custom_card', {
    id: nextItem.id,
    name: nextItem.name,
    payload: nextItem.card,
    updatedAt: nextItem.updatedAt,
  });
  return next;
}

export function deleteCustomCardRecord(id: string): SavedCustomCardRecord[] {
  const next = loadSavedCustomCards().filter((item) => item.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  void deleteCloudAsset('custom_card', id);
  return next;
}

export async function syncCustomCardsWithCloud(): Promise<SavedCustomCardRecord[] | null> {
  const local = loadSavedCustomCards();
  const merged = await syncCloudAssets<CustomInteractionCard>(
    'custom_card',
    local.map((item) => ({
      id: item.id,
      name: item.name,
      payload: item.card,
      updatedAt: item.updatedAt,
    })),
  );
  if (!merged) return null;
  const records: SavedCustomCardRecord[] = merged
    .filter((item) => item.payload && item.payload.kind === 'custom')
    .map((item) => ({
      id: item.id,
      name: item.name,
      updatedAt: item.updatedAt,
      card: item.payload,
    }));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    /* ignore storage quota errors */
  }
  return records;
}
