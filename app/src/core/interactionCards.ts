import { safeImageUrl } from './safeHtml.ts';
import { sanitizeWechatSvg } from './wechatSvgSanitizer.ts';

export const DEFAULT_REVEAL_BUTTON = '点开看答案';
export const DEFAULT_REVEAL_LABEL = '答案';
export const DEFAULT_COMPARE_TAB_A = 'A';
export const DEFAULT_COMPARE_TAB_B = 'B';

export type EditableInteractionCard =
  | { kind: 'reveal'; title: string; answer: string; buttonText?: string; answerLabel?: string }
  | { kind: 'compare'; title: string; before: string; after: string; tabA?: string; tabB?: string; imageA?: string; imageB?: string };

export type CatalogCard = {
  kind: 'sample';
  id: number;
  title?: string;
  cue?: string;
  summary?: string;
  texts?: Record<string, string>;
};

export type CustomSvgTemplate = 'walker' | 'follow' | 'quiz' | 'gallery' | 'progress' | 'marquee' | 'ai';
export type CustomSvgSpeed = 'slow' | 'normal' | 'fast';

export interface CustomQuizOption {
  label: string;
  feedback: string;
}

export interface CustomGallerySlide {
  label: string;
  caption: string;
  imageUrl?: string;
}

export interface CustomProgressBar {
  label: string;
  value: number;
  unit?: string;
}

export interface CustomInteractionCard {
  kind: 'custom';
  template: CustomSvgTemplate;
  title: string;
  subtitle?: string;
  ctaText?: string;
  badgeText?: string;
  accentColor?: string;
  bgColor?: string;
  speed?: CustomSvgSpeed;
  radius?: number;
  options?: CustomQuizOption[];
  slides?: CustomGallerySlide[];
  bars?: CustomProgressBar[];
  svgCode?: string;
}

export type InteractionCardData = EditableInteractionCard | CatalogCard | CustomInteractionCard;

export const interactionExamples: EditableInteractionCard[] = [
  { kind: 'reveal', title: '这条封面提示词，还缺什么？', answer: '告诉模型读者是谁，以及要给标题留多少空间。' },
  { kind: 'compare', title: '同一张图，看看上色前后', before: '线稿', after: '彩稿' },
];

export function interactionMarkdown(card: InteractionCardData): string {
  const payload: Record<string, unknown> = { kind: card.kind };
  if (card.kind === 'reveal') {
    payload.title = card.title;
    payload.answer = card.answer;
    const buttonText = card.buttonText?.trim();
    if (buttonText && buttonText !== DEFAULT_REVEAL_BUTTON) payload.buttonText = buttonText;
    const answerLabel = card.answerLabel?.trim();
    if (answerLabel && answerLabel !== DEFAULT_REVEAL_LABEL) payload.answerLabel = answerLabel;
  } else if (card.kind === 'compare') {
    payload.title = card.title;
    payload.before = card.before;
    payload.after = card.after;
    const tabA = card.tabA?.trim();
    if (tabA && tabA !== DEFAULT_COMPARE_TAB_A) payload.tabA = tabA;
    const tabB = card.tabB?.trim();
    if (tabB && tabB !== DEFAULT_COMPARE_TAB_B) payload.tabB = tabB;
    if (card.imageA && card.imageB) {
      payload.imageA = card.imageA;
      payload.imageB = card.imageB;
    }
  } else if (card.kind === 'custom') {
    payload.template = card.template;
    payload.title = card.title.trim();
    if (card.subtitle?.trim()) payload.subtitle = card.subtitle.trim();
    if (card.ctaText?.trim()) payload.ctaText = card.ctaText.trim();
    if (card.badgeText?.trim()) payload.badgeText = card.badgeText.trim();
    if (card.accentColor?.trim()) payload.accentColor = card.accentColor.trim();
    if (card.bgColor?.trim()) payload.bgColor = card.bgColor.trim();
    if (card.speed && card.speed !== 'normal') payload.speed = card.speed;
    if (typeof card.radius === 'number' && Number.isFinite(card.radius)) payload.radius = Math.max(0, Math.min(28, Math.round(card.radius)));
    if (card.options?.length) {
      payload.options = card.options.slice(0, 4).map((o) => ({ label: o.label.trim(), feedback: o.feedback.trim() }));
    }
    if (card.slides?.length) {
      payload.slides = card.slides.slice(0, 4).map((s) => ({
        label: s.label.trim(),
        caption: s.caption.trim(),
        ...(s.imageUrl?.trim() ? { imageUrl: s.imageUrl.trim() } : {}),
      }));
    }
    if (card.bars?.length) {
      payload.bars = card.bars.slice(0, 4).map((b) => ({
        label: b.label.trim(),
        value: Math.max(0, Math.min(100, Math.round(b.value))),
        ...(b.unit?.trim() ? { unit: b.unit.trim() } : {}),
      }));
    }
    if (card.template === 'ai' && card.svgCode?.trim()) {
      const clean = sanitizeWechatSvg(card.svgCode);
      if (clean) payload.svgCode = clean.svg;
    }
  } else {
    payload.id = card.id;
    if (card.title?.trim()) payload.title = card.title.trim();
    if (card.cue?.trim()) payload.cue = card.cue.trim();
    if (card.summary?.trim()) payload.summary = card.summary.trim();
    if (card.texts) {
      const cleanedTexts = Object.fromEntries(
        Object.entries(card.texts)
          .map(([k, v]) => [k.trim(), v.trim()] as const)
          .filter(([k, v]) => k && v),
      );
      if (Object.keys(cleanedTexts).length) payload.texts = cleanedTexts;
    }
  }
  return `\`\`\`wechat-interaction\n${JSON.stringify(payload, null, 2)}\n\`\`\``;
}

export function parseInteractionCard(source: string): InteractionCardData | null {
  try {
    const raw: unknown = JSON.parse(source);
    if (!raw || typeof raw !== 'object') return null;
    const fields = raw as Record<string, unknown>;
    const readText = (key: string, maxLen = 400) => {
      const value = typeof fields[key] === 'string' ? fields[key].trim() : '';
      return value.slice(0, maxLen);
    };
    const { kind } = fields;
    const title = readText('title');
    if (kind === 'sample') {
      const { id } = fields;
      if (typeof id !== 'number' || !Number.isInteger(id) || id < 2 || id > 60 || id === 11) return null;
      let texts: Record<string, string> | undefined;
      if (fields.texts && typeof fields.texts === 'object' && !Array.isArray(fields.texts)) {
        const entries = Object.entries(fields.texts as Record<string, unknown>)
          .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
          .map(([k, v]) => [k.trim().slice(0, 120), v.trim().slice(0, 200)] as const)
          .filter(([k, v]) => k.length > 0 && v.length > 0)
          .slice(0, 40);
        if (entries.length) texts = Object.fromEntries(entries);
      }
      return {
        kind,
        id,
        title: title || undefined,
        cue: readText('cue') || undefined,
        summary: readText('summary') || undefined,
        ...(texts ? { texts } : {}),
      };
    }
    if (kind === 'custom') {
      const template = fields.template;
      if (
        template !== 'walker' &&
        template !== 'follow' &&
        template !== 'quiz' &&
        template !== 'gallery' &&
        template !== 'progress' &&
        template !== 'marquee' &&
        template !== 'ai'
      ) {
        return null;
      }
      if (!title) return null;
      const safeHex = (key: string) => {
        const val = readText(key, 24);
        return /^#[0-9a-fA-F]{3,8}$/.test(val) ? val : undefined;
      };
      const speedVal = fields.speed;
      const speed: CustomSvgSpeed | undefined = speedVal === 'slow' || speedVal === 'normal' || speedVal === 'fast' ? speedVal : undefined;
      const radiusVal = typeof fields.radius === 'number' && Number.isFinite(fields.radius)
        ? Math.max(0, Math.min(28, Math.round(fields.radius)))
        : undefined;

      const result: CustomInteractionCard = {
        kind: 'custom',
        template,
        title,
        ...(readText('subtitle', 240) ? { subtitle: readText('subtitle', 240) } : {}),
        ...(readText('ctaText', 40) ? { ctaText: readText('ctaText', 40) } : {}),
        ...(readText('badgeText', 8) ? { badgeText: readText('badgeText', 8) } : {}),
        ...(safeHex('accentColor') ? { accentColor: safeHex('accentColor') } : {}),
        ...(safeHex('bgColor') ? { bgColor: safeHex('bgColor') } : {}),
        ...(speed ? { speed } : {}),
        ...(radiusVal !== undefined ? { radius: radiusVal } : {}),
      };

      if (template === 'quiz' && Array.isArray(fields.options)) {
        const options = fields.options
          .slice(0, 4)
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 60) : '';
            const feedback = typeof rec.feedback === 'string' ? rec.feedback.trim().slice(0, 200) : '';
            return label && feedback ? { label, feedback } : null;
          })
          .filter((item): item is CustomQuizOption => Boolean(item));
        if (options.length >= 2) result.options = options;
      }

      if (template === 'gallery' && Array.isArray(fields.slides)) {
        const imageSource = /^(?:https?:\/\/|data:image\/)/i;
        const slides = fields.slides
          .slice(0, 4)
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 24) : '';
            const caption = typeof rec.caption === 'string' ? rec.caption.trim().slice(0, 120) : '';
            const rawUrl = typeof rec.imageUrl === 'string' ? rec.imageUrl.trim().slice(0, 600000) : '';
            const safeUrl = rawUrl ? safeImageUrl(rawUrl) : '';
            return label
              ? {
                  label,
                  caption: caption || label,
                  ...(safeUrl && imageSource.test(safeUrl) ? { imageUrl: safeUrl } : {}),
                }
              : null;
          })
          .filter((item): item is CustomGallerySlide => Boolean(item));
        if (slides.length >= 2) result.slides = slides;
      }

      if (template === 'progress' && Array.isArray(fields.bars)) {
        const bars = fields.bars
          .slice(0, 4)
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 40) : '';
            const value = typeof rec.value === 'number' && Number.isFinite(rec.value)
              ? Math.max(0, Math.min(100, Math.round(rec.value)))
              : null;
            const unit = typeof rec.unit === 'string' ? rec.unit.trim().slice(0, 12) : '';
            return label && value !== null ? { label, value, ...(unit ? { unit } : {}) } : null;
          })
          .filter((item): item is CustomProgressBar => Boolean(item));
        if (bars.length >= 1) result.bars = bars;
      }

      if (template === 'ai') {
        const rawSvg = typeof fields.svgCode === 'string' ? fields.svgCode : '';
        const clean = sanitizeWechatSvg(rawSvg);
        if (!clean) return null;
        result.svgCode = clean.svg;
      }

      return result;
    }
    if (!title) return null;
    if (kind === 'reveal') {
      const answer = readText('answer', 1000);
      if (!answer) return null;
      const buttonText = readText('buttonText', 40);
      const answerLabel = readText('answerLabel', 20);
      return {
        kind,
        title,
        answer,
        ...(buttonText ? { buttonText } : {}),
        ...(answerLabel ? { answerLabel } : {}),
      };
    }
    if (kind === 'compare') {
      const before = readText('before', 120);
      const after = readText('after', 120);
      if (!before || !after) return null;
      const tabA = readText('tabA', 20);
      const tabB = readText('tabB', 20);
      const sourceA = readText('imageA', 2000);
      const sourceB = readText('imageB', 2000);
      const optionalTabs = {
        ...(tabA ? { tabA } : {}),
        ...(tabB ? { tabB } : {}),
      };
      if (!sourceA && !sourceB) return { kind, title, before, after, ...optionalTabs };
      const imageA = safeImageUrl(sourceA);
      const imageB = safeImageUrl(sourceB);
      const imageSource = /^(?:https?:\/\/|data:image\/)/i;
      return imageSource.test(imageA) && imageSource.test(imageB)
        ? { kind, title, before, after, ...optionalTabs, imageA, imageB }
        : null;
    }
  } catch {
    // Invalid blocks fall back to ordinary code so the source remains editable.
  }
  return null;
}
