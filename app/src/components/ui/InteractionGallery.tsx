import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy } from 'lucide-react';
import {
  DEFAULT_COMPARE_TAB_A,
  DEFAULT_COMPARE_TAB_B,
  DEFAULT_REVEAL_BUTTON,
  DEFAULT_REVEAL_LABEL,
  interactionMarkdown,
  type InteractionCardData,
} from '../../core/interactionCards';
import { safeImageUrl } from '../../core/safeHtml';
import type { LayoutStyle } from '../../core/style';
import type { Theme } from '../../core/theme';
import { loadArtwork, type Artwork } from '../../features/interactions/artworkLoader';
import { extractArtworkTextSlots } from '../../features/interactions/artworkText';
import { cardForCatalogEntry, interactionCatalog, interactionKinds } from '../../features/interactions/catalog';
import { AiSvgStudio } from '../../features/interactions/AiSvgStudio';
import { CustomSvgStudio } from '../../features/interactions/CustomSvgStudio';
import { InlineMagicWordStudio } from '../../features/interactions/InlineMagicWordStudio';
import { InteractionCard } from '../typesetter/InteractionCard';

const VALID_IMAGE_URL = /^(?:https?:\/\/|data:image\/)/i;

function normalizeDraftForRender(draft: InteractionCardData): InteractionCardData {
  if (draft.kind === 'reveal') {
    return {
      kind: 'reveal',
      title: draft.title.trim() || '未命名问题',
      answer: draft.answer.trim() || '请填写揭晓内容',
      buttonText: draft.buttonText?.trim() || undefined,
      answerLabel: draft.answerLabel?.trim() || undefined,
    };
  }
  if (draft.kind === 'compare') {
    const imgA = draft.imageA?.trim() || '';
    const imgB = draft.imageB?.trim() || '';
    const safeA = imgA ? safeImageUrl(imgA) : '';
    const safeB = imgB ? safeImageUrl(imgB) : '';
    const hasImages = VALID_IMAGE_URL.test(safeA) && VALID_IMAGE_URL.test(safeB);
    return {
      kind: 'compare',
      title: draft.title.trim() || '未命名对照',
      before: draft.before.trim() || '前',
      after: draft.after.trim() || '后',
      tabA: draft.tabA?.trim() || undefined,
      tabB: draft.tabB?.trim() || undefined,
      ...(hasImages ? { imageA: safeA, imageB: safeB } : {}),
    };
  }
  if (draft.kind === 'custom') {
    return draft;
  }
  const cleanedTexts = draft.texts
    ? Object.fromEntries(
        Object.entries(draft.texts)
          .map(([k, v]) => [k, v.trim()] as const)
          .filter(([, v]) => v.length > 0),
      )
    : undefined;
  return {
    kind: 'sample',
    id: draft.id,
    title: draft.title?.trim() || undefined,
    cue: draft.cue?.trim() || undefined,
    summary: draft.summary?.trim() || undefined,
    ...(cleanedTexts && Object.keys(cleanedTexts).length ? { texts: cleanedTexts } : {}),
  };
}

export function InteractionGallery({ theme, layoutStyle, onClose, onInsert }: {
  theme: Theme;
  layoutStyle: LayoutStyle;
  onClose: () => void;
  onInsert: (markdown: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const presetPreviewRef = useRef<HTMLDivElement>(null);
  const [galleryTab, setGalleryTab] = useState<'presets' | 'studio' | 'inline' | 'ai'>('presets');
  const [copyNotice, setCopyNotice] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(1);
  const entry = interactionCatalog[selected - 1];
  const baseCard = useMemo(() => cardForCatalogEntry(entry), [entry]);
  const [draft, setDraft] = useState<InteractionCardData>(() => baseCard);
  const [artwork, setArtwork] = useState<Record<string, Artwork> | null>(null);

  useEffect(() => {
    setDraft(cardForCatalogEntry(interactionCatalog[selected - 1]));
  }, [selected]);

  useEffect(() => {
    let active = true;
    loadArtwork().then(
      catalog => { if (active) setArtwork(catalog); },
      () => {},
    );
    return () => { active = false; };
  }, []);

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

  const slots = useMemo(() => {
    if (draft.kind !== 'sample' || !artwork?.[draft.id]) return [];
    return extractArtworkTextSlots(draft.id, artwork[draft.id].live, artwork[draft.id].print);
  }, [draft, artwork]);

  const previewCard = useMemo(() => normalizeDraftForRender(draft), [draft]);

  let validationError = '';
  if (draft.kind === 'reveal') {
    if (!draft.title.trim() || !draft.answer.trim()) {
      validationError = '请填写卡片标题和揭晓答案内容。';
    }
  } else if (draft.kind === 'compare') {
    if (!draft.title.trim() || !draft.before.trim() || !draft.after.trim()) {
      validationError = '请填写卡片标题及 A/B 说明。';
    } else {
      const imgA = draft.imageA?.trim() || '';
      const imgB = draft.imageB?.trim() || '';
      if ((imgA && !imgB) || (!imgA && imgB)) {
        validationError = '自定义图片需同时填写 A 图和 B 图链接。';
      } else if (imgA && imgB) {
        const safeA = safeImageUrl(imgA);
        const safeB = safeImageUrl(imgB);
        if (!VALID_IMAGE_URL.test(safeA) || !VALID_IMAGE_URL.test(safeB)) {
          validationError = '图片链接仅支持 http(s):// 或 data:image/ 格式。';
        }
      }
    }
  }

  const hasChanges = JSON.stringify(previewCard) !== JSON.stringify(baseCard);

  const handleCopyPresetCode = async () => {
    const host = presetPreviewRef.current;
    if (!host) return;
    const printTpl = host.querySelector<HTMLTemplateElement>('template[data-interaction-print]');
    const svgEl = host.querySelector('svg');
    const code = (printTpl?.innerHTML?.trim() || svgEl?.outerHTML || '').trim();
    if (!code) {
      setCopyNotice('当前卡片暂无可复制的 SVG 代码');
      window.setTimeout(() => setCopyNotice(''), 2000);
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      setCopyNotice('已复制 SVG 代码到剪贴板');
    } catch {
      setCopyNotice('复制失败，请检查浏览器剪贴板权限');
    }
    window.setTimeout(() => setCopyNotice(''), 2200);
  };

  const handleInsert = () => {
    if (validationError) return;
    const outputCard: InteractionCardData = draft.kind === 'sample'
      ? previewCard
      : {
          ...previewCard,
          ...(draft.kind === 'reveal' ? { title: draft.title.trim(), answer: draft.answer.trim() } : {}),
          ...(draft.kind === 'compare' ? {
            title: draft.title.trim(),
            before: draft.before.trim(),
            after: draft.after.trim(),
          } : {}),
        };
    onInsert(interactionMarkdown(outputCard));
  };

  return <dialog ref={dialog} data-ui-surface aria-labelledby="interaction-gallery-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    className="m-auto max-h-[calc(100dvh-2rem)] w-[940px] max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-stone-200 bg-[#fcfaf4] p-4 text-[#29483f] shadow-2xl backdrop:bg-black/40 sm:p-7">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="interaction-gallery-title" className="text-xl font-semibold">互动卡片 &amp; 动图 SVG</h2>
        <p className="mt-1 text-sm text-[#53685f]">
          {galleryTab === 'presets'
            ? '60 种预设效果。可直接在下方修改文字并实时预览，再插到 Markdown 光标处。'
            : galleryTab === 'studio'
              ? '自由定制专属动态 SVG 与互动卡片，支持保存到「我的自制」并一键插入文章。'
              : galleryTab === 'inline'
                ? '在正文句子中嵌入「文字 ↔ 微动图」弹性 SVG 动效，支持内置 8 款与 Emoji / 徽章 / 自定义矢量。'
                : '一句话让 AI 生成专属公众号 SMIL 动图或点击互动 SVG，自动消毒防冲突并支持对话微调。'}
        </p>
      </div>
      <button type="button" aria-label="关闭互动卡片" onClick={onClose} className="rounded-md px-2 text-xl hover:bg-stone-100">×</button>
    </div>
    <div className="mb-5 inline-flex flex-wrap rounded-xl border border-stone-200 bg-stone-100/80 p-1 text-sm" role="tablist" aria-label="互动卡片模式">
      <button
        type="button"
        role="tab"
        aria-selected={galleryTab === 'presets'}
        onClick={() => setGalleryTab('presets')}
        className={`rounded-lg px-3.5 py-1.5 font-medium transition-colors ${
          galleryTab === 'presets' ? 'bg-white text-[#0f766e] shadow-sm font-semibold' : 'text-stone-600 hover:text-stone-900'
        }`}
      >
        预设卡片库（60）
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={galleryTab === 'studio'}
        onClick={() => setGalleryTab('studio')}
        className={`rounded-lg px-3.5 py-1.5 font-medium transition-colors ${
          galleryTab === 'studio' ? 'bg-white text-[#0f766e] shadow-sm font-semibold' : 'text-stone-600 hover:text-stone-900'
        }`}
      >
        ✦ 自定义工坊
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={galleryTab === 'inline'}
        onClick={() => setGalleryTab('inline')}
        className={`rounded-lg px-3.5 py-1.5 font-medium transition-colors ${
          galleryTab === 'inline' ? 'bg-white text-[#0f766e] shadow-sm font-semibold' : 'text-stone-600 hover:text-stone-900'
        }`}
      >
        ✨ 行内灵动词
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={galleryTab === 'ai'}
        onClick={() => setGalleryTab('ai')}
        className={`rounded-lg px-3.5 py-1.5 font-medium transition-colors ${
          galleryTab === 'ai' ? 'bg-white text-[#0f766e] shadow-sm font-semibold' : 'text-stone-600 hover:text-stone-900'
        }`}
      >
        🤖 AI 一句话生成 SVG
      </button>
    </div>
    {galleryTab === 'studio' ? (
      <CustomSvgStudio theme={theme} layoutStyle={layoutStyle} onInsert={onInsert} />
    ) : galleryTab === 'inline' ? (
      <InlineMagicWordStudio onInsert={onInsert} />
    ) : galleryTab === 'ai' ? (
      <AiSvgStudio theme={theme} layoutStyle={layoutStyle} onInsert={onInsert} />
    ) : (
    <div className="grid gap-5 md:grid-cols-[250px_minmax(0,1fr)]">
      <div className="min-w-0">
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="搜索互动卡片"
          placeholder="搜名称、编号或类型" className="mb-2 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm" />
        <div className="max-h-40 overflow-y-auto rounded-lg border border-stone-200 bg-white/70 p-2 md:max-h-[540px]" aria-label="全部互动卡片">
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
      <div className="min-w-0 space-y-4 rounded-xl border border-stone-200 bg-white/70 p-3 sm:p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-base font-semibold">{String(entry.id).padStart(2, '0')} · {entry.name}</h3>
          <span className="text-xs text-[#53685f]">{interactionKinds[entry.kind]}</span>
        </div>

        <div ref={presetPreviewRef}>
          <InteractionCard key={selected} card={previewCard} theme={theme} layoutStyle={layoutStyle} />
        </div>

        <div data-interaction-config className="space-y-3 rounded-lg border border-stone-200 bg-white p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-700">自定义文字配置</span>
            <button
              type="button"
              disabled={!hasChanges}
              onClick={() => setDraft(baseCard)}
              className="rounded border border-stone-200 px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              恢复默认
            </button>
          </div>

          {draft.kind === 'reveal' && (
            <div className="space-y-2.5">
              <label className="block">
                <span className="mb-1 block text-xs text-gray-600">卡片标题</span>
                <input
                  type="text"
                  aria-label="卡片标题"
                  value={draft.title}
                  onChange={event => setDraft({ ...draft, title: event.target.value })}
                  className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                />
              </label>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs text-gray-600">遮罩按钮文字</span>
                  <input
                    type="text"
                    aria-label="遮罩按钮文字"
                    maxLength={40}
                    placeholder={DEFAULT_REVEAL_BUTTON}
                    value={draft.buttonText ?? DEFAULT_REVEAL_BUTTON}
                    onChange={event => setDraft({ ...draft, buttonText: event.target.value })}
                    className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-gray-600">揭晓后标签</span>
                  <input
                    type="text"
                    aria-label="揭晓后标签"
                    maxLength={20}
                    placeholder={DEFAULT_REVEAL_LABEL}
                    value={draft.answerLabel ?? DEFAULT_REVEAL_LABEL}
                    onChange={event => setDraft({ ...draft, answerLabel: event.target.value })}
                    className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs text-gray-600">揭晓答案内容</span>
                <textarea
                  rows={2}
                  aria-label="揭晓答案内容"
                  value={draft.answer}
                  onChange={event => setDraft({ ...draft, answer: event.target.value })}
                  className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                />
              </label>
            </div>
          )}

          {draft.kind === 'compare' && (
            <div className="space-y-2.5">
              <label className="block">
                <span className="mb-1 block text-xs text-gray-600">卡片标题</span>
                <input
                  type="text"
                  aria-label="卡片标题"
                  value={draft.title}
                  onChange={event => setDraft({ ...draft, title: event.target.value })}
                  className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                />
              </label>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs text-gray-600">左侧按钮文字</span>
                  <input
                    type="text"
                    aria-label="左侧按钮文字"
                    maxLength={20}
                    placeholder={DEFAULT_COMPARE_TAB_A}
                    value={draft.tabA ?? DEFAULT_COMPARE_TAB_A}
                    onChange={event => setDraft({ ...draft, tabA: event.target.value })}
                    className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-gray-600">右侧按钮文字</span>
                  <input
                    type="text"
                    aria-label="右侧按钮文字"
                    maxLength={20}
                    placeholder={DEFAULT_COMPARE_TAB_B}
                    value={draft.tabB ?? DEFAULT_COMPARE_TAB_B}
                    onChange={event => setDraft({ ...draft, tabB: event.target.value })}
                    className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                  />
                </label>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs text-gray-600">A 说明</span>
                  <input
                    type="text"
                    aria-label="A 说明"
                    value={draft.before}
                    onChange={event => setDraft({ ...draft, before: event.target.value })}
                    className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-gray-600">B 说明</span>
                  <input
                    type="text"
                    aria-label="B 说明"
                    value={draft.after}
                    onChange={event => setDraft({ ...draft, after: event.target.value })}
                    className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                  />
                </label>
              </div>
              <details className="rounded-md border border-stone-200 p-2.5">
                <summary className="cursor-pointer text-xs font-medium text-gray-600">自定义 A/B 图片链接（可选）</summary>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-xs text-gray-600">A 图链接</span>
                    <input
                      type="url"
                      aria-label="A 图链接"
                      placeholder="https://..."
                      value={draft.imageA ?? ''}
                      onChange={event => setDraft({ ...draft, imageA: event.target.value })}
                      className="w-full rounded-md border border-stone-300 bg-white px-2 py-1 text-xs text-gray-800"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-gray-600">B 图链接</span>
                    <input
                      type="url"
                      aria-label="B 图链接"
                      placeholder="https://..."
                      value={draft.imageB ?? ''}
                      onChange={event => setDraft({ ...draft, imageB: event.target.value })}
                      className="w-full rounded-md border border-stone-300 bg-white px-2 py-1 text-xs text-gray-800"
                    />
                  </label>
                </div>
              </details>
            </div>
          )}

          {draft.kind === 'sample' && (
            <div className="space-y-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs text-gray-600">卡片标题</span>
                  <input
                    type="text"
                    aria-label="卡片标题"
                    placeholder={entry.name}
                    value={draft.title ?? entry.name}
                    onChange={event => setDraft({ ...draft, title: event.target.value })}
                    className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-gray-600">引导语</span>
                  <input
                    type="text"
                    aria-label="引导语"
                    placeholder={entry.cue}
                    value={draft.cue ?? entry.cue}
                    onChange={event => setDraft({ ...draft, cue: event.target.value })}
                    className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs text-gray-600">降级说明（不支持交互时显示）</span>
                <input
                  type="text"
                  aria-label="降级说明"
                  placeholder={entry.summary}
                  value={draft.summary ?? entry.summary}
                  onChange={event => setDraft({ ...draft, summary: event.target.value })}
                  className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
                />
              </label>

              {slots.length > 0 && (
                <div className="space-y-2 border-t border-stone-200 pt-2.5">
                  <p className="text-xs font-medium text-gray-600">
                    画面内文字（共 {slots.length} 处，建议贴近原字数避免超出画布）
                  </p>
                  <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                    {slots.map((slot, index) => {
                      const currentValue = draft.texts?.[slot.key] ?? slot.defaultText;
                      const labelText = slot.isTypewriter
                        ? `逐字打字机文案（最多 ${slot.maxHint} 字）`
                        : `原：${slot.defaultText}`;
                      return (
                        <label key={slot.key} className="block">
                          <span className="mb-0.5 flex items-baseline justify-between gap-2 text-xs text-gray-600">
                            <span className="truncate">{labelText}</span>
                            <span className="shrink-0 text-[11px] text-gray-400">建议 ≤{slot.maxHint}字</span>
                          </span>
                          <input
                            type="text"
                            data-slot-index={index}
                            data-slot-key={slot.key}
                            aria-label={labelText}
                            placeholder={slot.defaultText}
                            maxLength={slot.isTypewriter ? slot.maxHint : 200}
                            value={currentValue}
                            onChange={event => {
                              const value = event.target.value;
                              const nextTexts = { ...(draft.texts ?? {}) };
                              if (value === slot.defaultText) {
                                delete nextTexts[slot.key];
                              } else {
                                nextTexts[slot.key] = value;
                              }
                              setDraft({ ...draft, texts: nextTexts });
                            }}
                            className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1 text-sm text-gray-800"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {validationError && <p role="alert" className="text-xs text-red-600">{validationError}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={Boolean(validationError)}
            onClick={handleInsert}
            className="rounded-lg bg-[#0f766e] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#0d5e58] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {draft.kind === 'reveal' ? '插入揭晓卡' : draft.kind === 'compare' ? '插入 A/B 对照卡' : '插入这张卡片'}
          </button>
          <button
            type="button"
            disabled={Boolean(validationError)}
            onClick={() => void handleCopyPresetCode()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:border-[#0f766e] hover:text-[#0f766e] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Copy size={14} /> 复制 SVG 代码
          </button>
          <span className="text-xs text-[#0f766e]">
            {copyNotice || '插入后也可在 Markdown 中继续修改字段。'}
          </span>
        </div>
      </div>
    </div>
    )}
    <p className="mt-4 text-xs leading-relaxed text-[#53685f]">公众号交互需在草稿中试贴。网页长按、拖动等效果在公众号稿中使用点播分镜。</p>
  </dialog>;
}
