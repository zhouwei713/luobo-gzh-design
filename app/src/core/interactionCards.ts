import { safeImageUrl } from './safeHtml.ts';

export type EditableInteractionCard =
  | { kind: 'reveal'; title: string; answer: string }
  | { kind: 'compare'; title: string; before: string; after: string; imageA?: string; imageB?: string };

export type CatalogCard = { kind: 'sample'; id: number; title?: string; cue?: string; summary?: string };
export type InteractionCardData = EditableInteractionCard | CatalogCard;

export const interactionExamples: EditableInteractionCard[] = [
  { kind: 'reveal', title: '这条封面提示词，还缺什么？', answer: '告诉模型读者是谁，以及要给标题留多少空间。' },
  { kind: 'compare', title: '同一张图，看看上色前后', before: '线稿', after: '彩稿' },
];

export function interactionMarkdown(card: InteractionCardData): string {
  return `\`\`\`wechat-interaction\n${JSON.stringify(card, null, 2)}\n\`\`\``;
}

export function parseInteractionCard(source: string): InteractionCardData | null {
  try {
    const raw: unknown = JSON.parse(source);
    if (!raw || typeof raw !== 'object') return null;
    const fields = raw as Record<string, unknown>;
    const readText = (key: string) => typeof fields[key] === 'string' ? fields[key].trim() : '';
    const { kind } = fields;
    const title = readText('title');
    if (kind === 'sample') {
      const { id } = fields;
      if (typeof id !== 'number' || !Number.isInteger(id) || id < 2 || id > 60 || id === 11) return null;
      return { kind, id, title: title || undefined, cue: readText('cue') || undefined, summary: readText('summary') || undefined };
    }
    if (!title) return null;
    if (kind === 'reveal') {
      const answer = readText('answer');
      return answer ? { kind, title, answer } : null;
    }
    if (kind === 'compare') {
      const before = readText('before');
      const after = readText('after');
      if (!before || !after) return null;
      const sourceA = readText('imageA');
      const sourceB = readText('imageB');
      if (!sourceA && !sourceB) return { kind, title, before, after };
      const imageA = safeImageUrl(sourceA);
      const imageB = safeImageUrl(sourceB);
      const imageSource = /^(?:https?:\/\/|data:image\/)/i;
      return imageSource.test(imageA) && imageSource.test(imageB) ? { kind, title, before, after, imageA, imageB } : null;
    }
  } catch {
    // Invalid blocks fall back to ordinary code so the source remains editable.
  }
  return null;
}
