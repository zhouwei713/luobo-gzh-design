import { useEffect, useRef, useState } from 'react';
import { interactionMarkdown } from '../../core/interactionCards';
import type { LayoutStyle } from '../../core/style';
import type { Theme } from '../../core/theme';
import { InteractionCard } from '../typesetter/InteractionCard';
import { cardForCatalogEntry, interactionCatalog, interactionKinds } from '../../features/interactions/catalog';

export function InteractionGallery({ theme, layoutStyle, onClose, onInsert }: {
  theme: Theme;
  layoutStyle: LayoutStyle;
  onClose: () => void;
  onInsert: (markdown: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(1);
  const entry = interactionCatalog[selected - 1];
  const card = cardForCatalogEntry(entry);
  const keyword = query.trim().toLowerCase();
  const groups = new Map<string, typeof interactionCatalog>();
  for (const item of interactionCatalog) {
    const index = String(item.id).padStart(2, '0');
    if (!`${index} ${item.name} ${item.group} ${interactionKinds[item.kind]}`.toLowerCase().includes(keyword)) continue;
    const group = groups.get(item.group);
    if (group) group.push(item);
    else groups.set(item.group, [item]);
  }
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return <dialog ref={dialog} data-ui-surface aria-labelledby="interaction-gallery-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    className="m-auto max-h-[calc(100dvh-2rem)] w-[940px] max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-stone-200 bg-[#fcfaf4] p-4 text-[#29483f] shadow-2xl backdrop:bg-black/40 sm:p-7">
    <div className="mb-5 flex items-start justify-between gap-3">
      <div>
        <h2 id="interaction-gallery-title" className="text-xl font-semibold">互动卡片</h2>
        <p className="mt-1 text-sm text-[#53685f]">60 种效果。先试玩，再插到 Markdown 光标处。</p>
      </div>
      <button type="button" aria-label="关闭互动卡片" onClick={onClose} className="rounded-md px-2 text-xl hover:bg-stone-100">×</button>
    </div>
    <div className="grid gap-5 md:grid-cols-[250px_minmax(0,1fr)]">
      <div className="min-w-0">
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="搜索互动卡片"
          placeholder="搜名称、编号或类型" className="mb-2 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm" />
        <div className="max-h-40 overflow-y-auto rounded-lg border border-stone-200 bg-white/70 p-2 md:max-h-[440px]" aria-label="全部互动卡片">
          {!groups.size && <p className="p-3 text-sm text-stone-600">没有匹配的卡片。</p>}
          {[...groups].map(([group, items]) => <div key={group} className="mb-2 last:mb-0">
            <p className="px-2 py-1 text-xs font-semibold text-stone-600">{group}</p>
            {items.map(item => <button type="button" key={item.id} aria-pressed={item.id === selected} data-catalog-option={item.id}
              onClick={() => setSelected(item.id)}
              className="flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-stone-100 aria-pressed:bg-[#dcebe2] aria-pressed:font-semibold">
              <span className="w-5 shrink-0 font-mono text-xs text-stone-600">{String(item.id).padStart(2, '0')}</span>
              <span>{item.name}</span>
            </button>)}
          </div>)}
        </div>
      </div>
      <div className="min-w-0 rounded-xl border border-stone-200 bg-white/70 p-3 sm:p-4">
        {card.kind !== 'sample' && <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-base font-semibold">{String(entry.id).padStart(2, '0')} · {entry.name}</h3>
          <span className="text-xs text-[#53685f]">{interactionKinds[entry.kind]}</span>
        </div>}
        <InteractionCard key={selected} card={card} theme={theme} layoutStyle={layoutStyle} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => onInsert(interactionMarkdown(card))} className="rounded-lg bg-[#376357] px-3 py-2 text-sm font-medium text-white hover:bg-[#29483f]">
            {card.kind === 'reveal' ? '插入揭晓卡' : card.kind === 'compare' ? '插入 A/B 对照卡' : '插入这张卡片'}
          </button>
          <span className="text-xs text-[#53685f]">插入后可在 Markdown 中修改文字。</span>
        </div>
      </div>
    </div>
    <p className="mt-4 text-xs leading-relaxed text-[#53685f]">公众号交互需在草稿中试贴。网页长按、拖动等效果在公众号稿中使用点播分镜。</p>
  </dialog>;
}
