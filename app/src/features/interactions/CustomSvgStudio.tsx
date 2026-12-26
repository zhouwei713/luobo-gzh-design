import { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, Cloud, Copy, Plus, RotateCcw, Sparkles, Trash2, Upload } from 'lucide-react';
import {
  interactionMarkdown,
  type CustomInteractionCard,
  type CustomSvgSpeed,
  type CustomSvgTemplate,
} from '../../core/interactionCards';
import type { LayoutStyle } from '../../core/style';
import type { Theme } from '../../core/theme';
import { CustomSvgCard } from './CustomSvgCard';
import {
  CUSTOM_SVG_TEMPLATES,
  defaultCardForTemplate,
  deleteCustomCardRecord,
  loadSavedCustomCards,
  saveCustomCardRecord,
  syncCustomCardsWithCloud,
  type SavedCustomCardRecord,
} from './customCards';
import { isCloudAssetSyncAvailable } from '../../services/userAssetsSync';

const ACCENT_SWATCHES = ['#0f766e', '#1d5fa7', '#c2410c', '#7c3aed', '#be123c', '#1a1917'];
const BG_SWATCHES = [
  { label: '纯白', value: '#ffffff' },
  { label: '暖白', value: '#f6f5f2' },
  { label: '青雾', value: '#f0fdf9' },
  { label: '暖杏', value: '#fffbeb' },
];

async function compressImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxW = 720;
  const scale = bitmap.width > maxW ? maxW / bitmap.width : 1;
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法读取图片');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function CustomSvgStudio({
  theme,
  layoutStyle,
  onInsert,
}: {
  theme: Theme;
  layoutStyle: LayoutStyle;
  onInsert: (markdown: string) => void;
}) {
  const [card, setCard] = useState<CustomInteractionCard>(() => defaultCardForTemplate('walker'));
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<SavedCustomCardRecord[]>(() => loadSavedCustomCards());
  const [cloudSynced, setCloudSynced] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const previewHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void syncCustomCardsWithCloud().then((merged) => {
      if (!active || !merged) return;
      setSavedList(merged);
      setCloudSynced(true);
    });
    return () => { active = false; };
  }, []);

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 2200);
  };

  const selectTemplate = (template: CustomSvgTemplate) => {
    setEditingRecordId(null);
    setCard(defaultCardForTemplate(template));
    setPreviewKey((k) => k + 1);
  };

  const loadSaved = (record: SavedCustomCardRecord) => {
    setEditingRecordId(record.id);
    setCard(JSON.parse(JSON.stringify(record.card)) as CustomInteractionCard);
    setPreviewKey((k) => k + 1);
  };

  const handleSave = () => {
    if (!card.title.trim()) {
      showStatus('请先填写主标题');
      return;
    }
    const next = saveCustomCardRecord({
      id: editingRecordId ?? undefined,
      name: card.title.trim(),
      card,
    });
    setSavedList(next);
    setEditingRecordId(next[0]?.id ?? null);
    showStatus('已保存到「我的自制」');
  };

  const handleDeleteSaved = (id: string) => {
    const next = deleteCustomCardRecord(id);
    setSavedList(next);
    if (editingRecordId === id) setEditingRecordId(null);
  };

  const handleCopySvg = async () => {
    const svgEl = previewHostRef.current?.querySelector('svg');
    if (!svgEl) {
      showStatus('未找到可复制的 SVG');
      return;
    }
    try {
      await navigator.clipboard.writeText(svgEl.outerHTML);
      showStatus('已复制 SVG 代码到剪贴板');
    } catch {
      showStatus('复制失败，请检查浏览器剪贴板权限');
    }
  };

  const handleInsert = () => {
    if (!card.title.trim()) {
      showStatus('请先填写主标题');
      return;
    }
    onInsert(interactionMarkdown(card));
  };

  const supportsSpeed = card.template === 'walker' || card.template === 'follow' || card.template === 'progress' || card.template === 'marquee';

  return (
    <div className="grid gap-5 md:grid-cols-[240px_minmax(0,1fr)]">
      {/* Left: Template Picker + My Saved Cards */}
      <div className="min-w-0 space-y-4">
        <div className="rounded-xl border border-stone-200 bg-white/80 p-2.5">
          <p className="px-2 pb-1.5 text-xs font-semibold text-stone-500">选择动图 / 互动模板</p>
          <div className="space-y-1">
            {CUSTOM_SVG_TEMPLATES.map((tpl) => {
              const active = card.template === tpl.template && !editingRecordId;
              return (
                <button
                  key={tpl.template}
                  type="button"
                  onClick={() => selectTemplate(tpl.template)}
                  aria-pressed={active}
                  className="w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-stone-100 aria-pressed:bg-[#0f766e]/10"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-semibold ${active ? 'text-[#0f766e]' : 'text-stone-800'}`}>
                      {tpl.name}
                    </span>
                    <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                      {tpl.tag}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-stone-500">{tpl.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* My Saved Custom Cards */}
        <div className="rounded-xl border border-stone-200 bg-white/80 p-2.5">
          <div className="flex items-center justify-between px-2 pb-1.5">
            <p className="text-xs font-semibold text-stone-500">我的自制（{savedList.length}）</p>
            <span className="inline-flex items-center gap-1 text-[10px] text-[#0f766e]">
              {cloudSynced || isCloudAssetSyncAvailable() ? <><Cloud size={11} /> 云同步</> : '本机'}
            </span>
          </div>
          {savedList.length === 0 ? (
            <p className="px-2 py-3 text-xs text-stone-400">配置好卡片后点「保存到我的自制」，下次写文章可直接复用。</p>
          ) : (
            <div className="max-h-48 space-y-1 overflow-y-auto">
              {savedList.map((rec) => {
                const active = editingRecordId === rec.id;
                return (
                  <div
                    key={rec.id}
                    className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-xs ${
                      active ? 'bg-[#0f766e]/10 font-semibold text-[#0f766e]' : 'hover:bg-stone-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => loadSaved(rec)}
                      className="min-w-0 flex-1 truncate text-left"
                      title={rec.name}
                    >
                      {rec.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`删除 ${rec.name}`}
                      onClick={() => handleDeleteSaved(rec.id)}
                      className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Live Preview + Configurator */}
      <div className="min-w-0 space-y-4 rounded-xl border border-stone-200 bg-white/85 p-4">
        {/* Live Interactive Preview */}
        <div className="rounded-xl border border-stone-200 bg-[#f6f5f2] p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f766e]">
              <Sparkles size={13} /> 实时预览（纯内联 SMIL · 公众号直接生效）
            </span>
            <button
              type="button"
              onClick={() => setPreviewKey((k) => k + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-xs text-stone-600 hover:border-[#0f766e] hover:text-[#0f766e]"
            >
              <RotateCcw size={12} /> 重置演示
            </button>
          </div>
          <div ref={previewHostRef} className={`mx-auto ${card.template === 'walker' ? 'max-w-[600px]' : 'max-w-[380px]'}`} key={previewKey}>
            <CustomSvgCard card={card} theme={theme} layoutStyle={layoutStyle} interactive />
          </div>
        </div>

        {/* Visual Style Bar */}
        <div className="grid gap-3 rounded-lg border border-stone-200 bg-stone-50/70 p-3 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-stone-600">主色调</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`主色 ${hex}`}
                  onClick={() => setCard((prev) => ({ ...prev, accentColor: hex }))}
                  className={`h-6 w-6 rounded-full border-2 transition-transform ${
                    card.accentColor === hex ? 'scale-110 border-stone-900' : 'border-white shadow-sm'
                  }`}
                  style={{ background: hex }}
                />
              ))}
              <input
                type="color"
                aria-label="自定义主色"
                value={card.accentColor || '#0f766e'}
                onChange={(e) => setCard((prev) => ({ ...prev, accentColor: e.target.value }))}
                className="h-6 w-7 cursor-pointer rounded border border-stone-300 bg-white p-0.5"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-stone-600">卡片底色</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {BG_SWATCHES.map((sw) => (
                <button
                  key={sw.value}
                  type="button"
                  onClick={() => setCard((prev) => ({ ...prev, bgColor: sw.value }))}
                  className={`rounded-md border px-2 py-1 text-xs ${
                    card.bgColor === sw.value
                      ? 'border-[#0f766e] bg-[#0f766e]/10 font-semibold text-[#0f766e]'
                      : 'border-stone-200 bg-white text-stone-600'
                  }`}
                >
                  {sw.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-medium text-stone-600">
              <span>圆角</span>
              <span className="font-mono text-stone-500">{card.radius ?? 14}px</span>
            </label>
            <input
              type="range"
              min={0}
              max={24}
              value={card.radius ?? 14}
              onChange={(e) => setCard((prev) => ({ ...prev, radius: Number(e.target.value) }))}
              className="w-full accent-[#0f766e]"
            />
          </div>

          {supportsSpeed && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-stone-600">动画节奏</span>
              <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 text-xs">
                {(['slow', 'normal', 'fast'] as CustomSvgSpeed[]).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => {
                      setCard((prev) => ({ ...prev, speed: sp }));
                      setPreviewKey((k) => k + 1);
                    }}
                    className={`rounded-md px-2.5 py-1 ${
                      (card.speed || 'normal') === sp ? 'bg-[#0f766e] font-semibold text-white' : 'text-stone-600'
                    }`}
                  >
                    {sp === 'slow' ? '舒缓' : sp === 'normal' ? '标准' : '轻快'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Content Form */}
        <div className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600">主标题</label>
            <input
              type="text"
              value={card.title}
              onChange={(e) => setCard((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              placeholder="输入卡片标题"
            />
          </div>

          {(card.template === 'walker' || card.template === 'follow' || card.template === 'quiz' || card.template === 'progress' || card.template === 'marquee') && (
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">
                {card.template === 'marquee'
                  ? '金句正文'
                  : card.template === 'walker'
                    ? '彩色高亮后半句（可留空）'
                    : '副标题 / 提示语'}
              </label>
              {card.template === 'marquee' ? (
                <textarea
                  rows={2}
                  value={card.subtitle || ''}
                  onChange={(e) => setCard((prev) => ({ ...prev, subtitle: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                />
              ) : (
                <input
                  type="text"
                  value={card.subtitle || ''}
                  onChange={(e) => setCard((prev) => ({ ...prev, subtitle: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                />
              )}
            </div>
          )}

          {card.template === 'follow' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">右侧按钮文案</label>
                <input
                  type="text"
                  maxLength={8}
                  value={card.ctaText || ''}
                  onChange={(e) => setCard((prev) => ({ ...prev, ctaText: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  placeholder="+ 关注"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">左侧头像字 / 符号</label>
                <input
                  type="text"
                  maxLength={2}
                  value={card.badgeText || ''}
                  onChange={(e) => setCard((prev) => ({ ...prev, badgeText: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  placeholder="萝"
                />
              </div>
            </div>
          )}

          {card.template === 'marquee' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">右下角署名 / 出处</label>
              <input
                type="text"
                value={card.ctaText || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, ctaText: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                placeholder="—— 划重点"
              />
            </div>
          )}

          {/* Quiz Options Editor */}
          {card.template === 'quiz' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-stone-600">选项与点击解析（2~4 项）</span>
                {(card.options?.length || 0) < 4 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCard((prev) => ({
                        ...prev,
                        options: [...(prev.options || []), { label: `选项 ${(prev.options?.length || 0) + 1}`, feedback: '这里填写点击该选项后显示的解析。' }],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-xs text-stone-700 hover:border-[#0f766e]"
                  >
                    <Plus size={12} /> 添加选项
                  </button>
                )}
              </div>
              {(card.options || []).map((opt, idx) => (
                <div key={idx} className="grid gap-2 rounded-lg border border-stone-200 bg-stone-50/70 p-2.5 sm:grid-cols-[1fr_1.3fr_auto]">
                  <input
                    type="text"
                    value={opt.label}
                    onChange={(e) =>
                      setCard((prev) => ({
                        ...prev,
                        options: (prev.options || []).map((o, i) => (i === idx ? { ...o, label: e.target.value } : o)),
                      }))
                    }
                    className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                    placeholder="选项文字"
                  />
                  <input
                    type="text"
                    value={opt.feedback}
                    onChange={(e) =>
                      setCard((prev) => ({
                        ...prev,
                        options: (prev.options || []).map((o, i) => (i === idx ? { ...o, feedback: e.target.value } : o)),
                      }))
                    }
                    className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                    placeholder="点击后的解析反馈"
                  />
                  {(card.options?.length || 0) > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCard((prev) => ({
                          ...prev,
                          options: (prev.options || []).filter((_, i) => i !== idx),
                        }))
                      }
                      className="rounded p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Progress Bars Editor */}
          {card.template === 'progress' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-stone-600">进度指标（1~4 条）</span>
                {(card.bars?.length || 0) < 4 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCard((prev) => ({
                        ...prev,
                        bars: [...(prev.bars || []), { label: `指标 ${(prev.bars?.length || 0) + 1}`, value: 75, unit: '%' }],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-xs text-stone-700 hover:border-[#0f766e]"
                  >
                    <Plus size={12} /> 添加指标
                  </button>
                )}
              </div>
              {(card.bars || []).map((bar, idx) => (
                <div key={idx} className="grid items-center gap-2 rounded-lg border border-stone-200 bg-stone-50/70 p-2.5 sm:grid-cols-[1.2fr_90px_70px_auto]">
                  <input
                    type="text"
                    value={bar.label}
                    onChange={(e) =>
                      setCard((prev) => ({
                        ...prev,
                        bars: (prev.bars || []).map((b, i) => (i === idx ? { ...b, label: e.target.value } : b)),
                      }))
                    }
                    className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                    placeholder="指标名"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={bar.value}
                    onChange={(e) =>
                      setCard((prev) => ({
                        ...prev,
                        bars: (prev.bars || []).map((b, i) => (i === idx ? { ...b, value: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } : b)),
                      }))
                    }
                    className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={bar.unit ?? '%'}
                    onChange={(e) =>
                      setCard((prev) => ({
                        ...prev,
                        bars: (prev.bars || []).map((b, i) => (i === idx ? { ...b, unit: e.target.value } : b)),
                      }))
                    }
                    className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                    placeholder="单位"
                  />
                  {(card.bars?.length || 0) > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCard((prev) => ({
                          ...prev,
                          bars: (prev.bars || []).filter((_, i) => i !== idx),
                        }))
                      }
                      className="rounded p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Gallery Slides Editor */}
          {card.template === 'gallery' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-stone-600">画廊页签与配图（2~4 页）</span>
                {(card.slides?.length || 0) < 4 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCard((prev) => ({
                        ...prev,
                        slides: [...(prev.slides || []), { label: `页面 ${(prev.slides?.length || 0) + 1}`, caption: '点击切换说明文字' }],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-xs text-stone-700 hover:border-[#0f766e]"
                  >
                    <Plus size={12} /> 添加页面
                  </button>
                )}
              </div>
              {(card.slides || []).map((slide, idx) => (
                <div key={idx} className="space-y-2 rounded-lg border border-stone-200 bg-stone-50/70 p-2.5">
                  <div className="grid gap-2 sm:grid-cols-[120px_1fr_auto]">
                    <input
                      type="text"
                      value={slide.label}
                      onChange={(e) =>
                        setCard((prev) => ({
                          ...prev,
                          slides: (prev.slides || []).map((s, i) => (i === idx ? { ...s, label: e.target.value } : s)),
                        }))
                      }
                      className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                      placeholder="标签名"
                    />
                    <input
                      type="text"
                      value={slide.caption}
                      onChange={(e) =>
                        setCard((prev) => ({
                          ...prev,
                          slides: (prev.slides || []).map((s, i) => (i === idx ? { ...s, caption: e.target.value } : s)),
                        }))
                      }
                      className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                      placeholder="底部说明文案"
                    />
                    {(card.slides?.length || 0) > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCard((prev) => ({
                            ...prev,
                            slides: (prev.slides || []).filter((_, i) => i !== idx),
                          }))
                        }
                        className="rounded p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={slide.imageUrl?.startsWith('data:') ? '（已选择本地图片）' : slide.imageUrl || ''}
                      onChange={(e) => {
                        if (e.target.value === '（已选择本地图片）') return;
                        setCard((prev) => ({
                          ...prev,
                          slides: (prev.slides || []).map((s, i) => (i === idx ? { ...s, imageUrl: e.target.value } : s)),
                        }));
                      }}
                      className="min-w-0 flex-1 rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                      placeholder="贴入图片链接 https://... 或点右侧本地选图"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700 hover:border-[#0f766e]">
                      <Upload size={12} /> 选图
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void compressImageToDataUrl(file).then((dataUrl) => {
                            setCard((prev) => ({
                              ...prev,
                              slides: (prev.slides || []).map((s, i) => (i === idx ? { ...s, imageUrl: dataUrl } : s)),
                            }));
                            setPreviewKey((k) => k + 1);
                          });
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3">
          <span className="text-xs text-[#0f766e]">{statusMsg || '支持保存复用，插入后自动适配公众号排版'}</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopySvg()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:border-[#0f766e] hover:text-[#0f766e]"
            >
              <Copy size={14} /> 复制 SVG 代码
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:border-[#0f766e] hover:text-[#0f766e]"
            >
              <BookmarkPlus size={14} /> 保存到我的自制
            </button>
            <button
              type="button"
              onClick={handleInsert}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f766e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d5e58]"
            >
              插入到文章光标处
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
