import { safeImageUrl } from './safeHtml.ts';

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

export type InteractionCardData = EditableInteractionCard | CatalogCard;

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
