import type { InlineMagicBuildOptions } from '../../core/inlineMagicSvg';

export interface SavedMagicWordRecord {
  id: string;
  name: string;
  updatedAt: string;
  options: InlineMagicBuildOptions;
}

const STORAGE_KEY = 'gzh_custom_magic_words_v1';
const MAX_ITEMS = 30;

export function loadSavedMagicWords(): SavedMagicWordRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedMagicWordRecord =>
        Boolean(item) && typeof item.id === 'string' && typeof item.name === 'string' && Boolean(item.options),
    );
  } catch {
    return [];
  }
}

export function saveMagicWordRecord(record: {
  id?: string;
  name: string;
  options: InlineMagicBuildOptions;
}): SavedMagicWordRecord[] {
  const list = loadSavedMagicWords();
  const id = record.id || `mw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const nextItem: SavedMagicWordRecord = {
    id,
    name: record.name.trim() || record.options.text || '未命名灵动词',
    updatedAt: new Date().toISOString(),
    options: { ...record.options },
  };
  const next = [nextItem, ...list.filter((item) => item.id !== id)].slice(0, MAX_ITEMS);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function deleteMagicWordRecord(id: string): SavedMagicWordRecord[] {
  const next = loadSavedMagicWords().filter((item) => item.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
