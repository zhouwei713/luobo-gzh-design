import catalog from './catalog.json';
import type { InteractionCardData } from '../../core/interactionCards';
import { interactionExamples } from '../../core/interactionCards';

export const interactionCatalog = catalog;
export type InteractionCatalogEntry = (typeof catalog)[number];

export const interactionKinds: Record<string, string> = {
  svg: 'SVG 试贴',
  scroll: '滚动试贴',
  gesture: '网页手势 · 公众号分镜',
};

export function cardForCatalogEntry(entry: InteractionCatalogEntry): InteractionCardData {
  if (entry.id === 1) return interactionExamples[0];
  if (entry.id === 11) return interactionExamples[1];
  return { kind: 'sample', id: entry.id, title: entry.name, cue: entry.cue, summary: entry.summary };
}
