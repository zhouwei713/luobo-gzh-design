import { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, Cloud, Copy, Sparkles, Trash2 } from 'lucide-react';
import {
  buildInlineMagicSvg,
  formatInlineMagicSyntax,
  INLINE_MAGIC_MOTIONS,
  INLINE_MAGIC_PRESETS,
  sanitizeCustomSvgSnippet,
  type BuiltinMagicIconId,
  type InlineMagicIconId,
  type InlineMagicMotion,
  type InlineMagicSpeed,
} from '../../core/inlineMagicSvg';
import {
  deleteMagicWordRecord,
  loadSavedMagicWords,
  saveMagicWordRecord,
  syncMagicWordsWithCloud,
  type SavedMagicWordRecord,
} from './customMagicWords';
import { isCloudAssetSyncAvailable } from '../../services/userAssetsSync';

type SideBMode = 'builtin' | 'emoji' | 'badge' | 'custom';

const COLOR_SWATCHES = ['#0f766e', '#d97706', '#16a34a', '#e11d48', '#0284c7', '#7c3aed', '#1a1917'];
const QUICK_EMOJIS = ['🎬', '🔥', '🚀', '💡', '✨', '🎯', '❤️', '⚡', '🎁', '📌'];
const SAMPLE_CUSTOM_SVG = '<svg viewBox="0 0 24 24"><path d="M12 2L14.8 8.5L22 9.3L16.5 14L18.2 21L12 17.3L5.8 21L7.5 14L2 9.3L9.2 8.5Z"/></svg>';

export function InlineMagicWordStudio({
  onInsert,
}: {
  onInsert: (markdown: string) => void;
}) {
  const [sideBMode, setSideBMode] = useState<SideBMode>('builtin');
  const [builtinIcon, setBuiltinIcon] = useState<BuiltinMagicIconId>('film');
  const [displayMode, setDisplayMode] = useState<'morph' | 'icon-only'>('morph');
  const [word, setWord] = useState('代码成片');
  const [altEmoji, setAltEmoji] = useState('🎬');
  const [altBadge, setAltBadge] = useState('一键直出');
  const [customSvg, setCustomSvg] = useState(SAMPLE_CUSTOM_SVG);
  const [color, setColor] = useState('#0f766e');
  const [speed, setSpeed] = useState<InlineMagicSpeed>('normal');
  const [motion, setMotion] = useState<InlineMagicMotion>('pop');

  const [savedList, setSavedList] = useState<SavedMagicWordRecord[]>(() => loadSavedMagicWords());
  const [cloudSynced, setCloudSynced] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    let active = true;
    void syncMagicWordsWithCloud().then((merged) => {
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

  const resolvedIcon: InlineMagicIconId =
    sideBMode === 'builtin' ? builtinIcon : sideBMode;
  const resolvedAlt = sideBMode === 'emoji' ? altEmoji : sideBMode === 'badge' ? altBadge : '';
  const activeText = displayMode === 'icon-only' ? '' : word.trim() || '代码成片';

  const customSvgValid = sideBMode !== 'custom' || Boolean(sanitizeCustomSvgSnippet(customSvg));

  const currentOptions = useMemo(
    () => ({
      text: activeText,
      icon: resolvedIcon,
      alt: resolvedAlt,
      customSvg: sideBMode === 'custom' ? customSvg : undefined,
      color,
      speed,
      motion,
    }),
    [activeText, resolvedIcon, resolvedAlt, sideBMode, customSvg, color, speed, motion],
  );

  const previewSvg = useMemo(() => buildInlineMagicSvg(currentOptions), [currentOptions]);
  const syntax = useMemo(() => formatInlineMagicSyntax(currentOptions), [currentOptions]);

  const selectBuiltinPreset = (presetId: BuiltinMagicIconId) => {
    const preset = INLINE_MAGIC_PRESETS.find((p) => p.id === presetId);
    setSideBMode('builtin');
    setBuiltinIcon(presetId);
    setEditingId(null);
    if (preset) {
      setColor(preset.defaultColor);
      if (displayMode === 'morph' && (!word.trim() || INLINE_MAGIC_PRESETS.some((p) => p.sampleWord === word.trim()))) {
        setWord(preset.sampleWord);
      }
    }
  };

  const handleCopySvg = async () => {
    if (!customSvgValid || !previewSvg) return;
    try {
      await navigator.clipboard.writeText(previewSvg);
      showStatus('已复制行内 SVG 代码到剪贴板');
    } catch {
      showStatus('复制失败，请检查浏览器剪贴板权限');
    }
  };

  const handleSave = () => {
    if (!customSvgValid) {
      showStatus('请粘贴有效的 SVG 图标代码');
      return;
    }
    const label = activeText || (sideBMode === 'badge' ? altBadge : sideBMode === 'emoji' ? altEmoji : '自定义微动图');
    const next = saveMagicWordRecord({
      id: editingId ?? undefined,
      name: label,
      options: currentOptions,
    });
    setSavedList(next);
    setEditingId(next[0]?.id ?? null);
    showStatus('已保存到「我的灵动词」');
  };

  const loadRecord = (rec: SavedMagicWordRecord) => {
    const opt = rec.options;
    setEditingId(rec.id);
    setDisplayMode(opt.text ? 'morph' : 'icon-only');
    setWord(opt.text || '代码成片');
    setColor(opt.color || '#0f766e');
    setSpeed(opt.speed || 'normal');
    setMotion(opt.motion || 'pop');
    if (opt.icon === 'emoji') {
      setSideBMode('emoji');
      setAltEmoji(opt.alt || '🎬');
    } else if (opt.icon === 'badge') {
      setSideBMode('badge');
      setAltBadge(opt.alt || '一键直出');
    } else if (opt.icon === 'custom') {
      setSideBMode('custom');
      setCustomSvg(opt.customSvg || SAMPLE_CUSTOM_SVG);
    } else {
      setSideBMode('builtin');
      setBuiltinIcon((opt.icon as BuiltinMagicIconId) || 'film');
    }
  };

  return (
    <div className="space-y-4">
      {/* Live In-Sentence Preview */}
      <div className="rounded-xl border border-stone-200 bg-[#f6f5f2] p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f766e]">
            <Sparkles size={13} /> 正文行内实时预览（纯内联 SMIL · 公众号直接生效）
          </span>
          <span className="text-[11px] text-stone-500">
            {sideBMode === 'custom' ? '自定义矢量 SVG（已自动安全清洗）' : '支持与正文同基线无缝混排'}
          </span>
        </div>
        <div className="rounded-lg border border-stone-200 bg-white px-5 py-4 text-[15px] leading-8 text-stone-800">
          最新上线的这个功能叫
          <span dangerouslySetInnerHTML={{ __html: previewSvg }} />
          （Beta），把动图小细节自然融进句子里，节奏和趣味性一下就拉满了。
        </div>
      </div>

      {/* B-Side Customization Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap rounded-xl border border-stone-200 bg-stone-100/80 p-1 text-xs">
          {([
            ['builtin', '内置 8 款动图'],
            ['emoji', '自定义 Emoji'],
            ['badge', '双词彩底徽章'],
            ['custom', '粘贴 SVG 图标'],
          ] as Array<[SideBMode, string]>).map(([modeId, label]) => (
            <button
              key={modeId}
              type="button"
              onClick={() => {
                setSideBMode(modeId);
                setEditingId(null);
              }}
              className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                sideBMode === modeId ? 'bg-white text-[#0f766e] shadow-sm font-semibold' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100/80 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setDisplayMode('morph')}
            className={`rounded-md px-2.5 py-1 font-medium ${
              displayMode === 'morph' ? 'bg-white text-[#0f766e] shadow-sm font-semibold' : 'text-stone-600'
            }`}
          >
            文字 ↔ 动图变身
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('icon-only')}
            className={`rounded-md px-2.5 py-1 font-medium ${
              displayMode === 'icon-only' ? 'bg-white text-[#0f766e] shadow-sm font-semibold' : 'text-stone-600'
            }`}
          >
            纯行内小动图
          </button>
        </div>
      </div>

      {/* Mode-Specific Editor */}
      {sideBMode === 'builtin' && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {INLINE_MAGIC_PRESETS.map((preset) => {
            const active = preset.id === builtinIcon;
            const thumbSvg = buildInlineMagicSvg({ text: '', icon: preset.id, color: preset.defaultColor, speed: 'normal' });
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectBuiltinPreset(preset.id)}
                className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                  active
                    ? 'border-[#0f766e] bg-[#0f766e]/8 shadow-sm'
                    : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f6f5f2] border border-stone-200/80"
                  dangerouslySetInnerHTML={{ __html: thumbSvg }}
                />
                <div className="min-w-0">
                  <div className={`text-xs font-bold truncate ${active ? 'text-[#0f766e]' : 'text-stone-800'}`}>
                    {preset.name}
                  </div>
                  <div className="mt-0.5 text-[11px] text-stone-500 truncate">{preset.sampleWord}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {sideBMode === 'emoji' && (
        <div className="rounded-xl border border-stone-200 bg-white/85 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-medium text-stone-600">B 面 Emoji / 符号：</label>
            <input
              type="text"
              maxLength={4}
              value={altEmoji}
              onChange={(e) => setAltEmoji(e.target.value)}
              className="w-24 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-center text-base"
            />
            <div className="flex flex-wrap gap-1">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setAltEmoji(em)}
                  className={`h-8 w-8 rounded-lg border text-base transition-colors ${
                    altEmoji === em ? 'border-[#0f766e] bg-[#0f766e]/10' : 'border-stone-200 bg-stone-50 hover:bg-stone-100'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {sideBMode === 'badge' && (
        <div className="rounded-xl border border-stone-200 bg-white/85 p-3.5 space-y-2">
          <label className="block text-xs font-medium text-stone-600">B 面彩底徽章文案（建议 2~6 字，例如：一键直出 / 限时免费 / 已上线）</label>
          <input
            type="text"
            maxLength={10}
            value={altBadge}
            onChange={(e) => setAltBadge(e.target.value)}
            placeholder="输入 B 面高亮短词"
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
          />
        </div>
      )}

      {sideBMode === 'custom' && (
        <div className="rounded-xl border border-stone-200 bg-white/85 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-stone-600">
              粘贴自定义矢量图标代码（支持从 Lucide / iconfont 复制的 &lt;svg&gt; 或 &lt;path&gt;）
            </label>
            <button
              type="button"
              onClick={() => setCustomSvg(SAMPLE_CUSTOM_SVG)}
              className="text-xs text-[#0f766e] hover:underline"
            >
              填入示例五角星
            </button>
          </div>
          <textarea
            rows={3}
            value={customSvg}
            onChange={(e) => setCustomSvg(e.target.value)}
            placeholder='<svg viewBox="0 0 24 24"><path d="..."/></svg>'
            className="w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 font-mono text-xs"
          />
          {!customSvgValid && (
            <p className="text-xs text-red-600">未识别到有效的矢量图形标签（仅支持 path / circle / rect / polygon 等安全几何标签）。</p>
          )}
        </div>
      )}

      {/* Common Controls: Word + Motion + Color + Speed */}
      <div className="grid gap-3 rounded-xl border border-stone-200 bg-white/85 p-4 sm:grid-cols-2">
        <div className="space-y-3">
          {displayMode === 'morph' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">A 面正文关键词（建议 2~6 字）</label>
              <input
                type="text"
                maxLength={12}
                value={word}
                onChange={(e) => setWord(e.target.value)}
                placeholder="例如：代码成片"
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <span className="mb-1.5 block text-xs font-medium text-stone-600">切换动效风格</span>
            <div className="flex flex-wrap gap-1.5">
              {INLINE_MAGIC_MOTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMotion(m.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    motion === m.id
                      ? 'border-[#0f766e] bg-[#0f766e] text-white'
                      : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-stone-600">动图 / 徽章主色</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`颜色 ${hex}`}
                  onClick={() => setColor(hex)}
                  className={`h-6 w-6 rounded-full border-2 transition-transform ${
                    color === hex ? 'scale-110 border-stone-900' : 'border-white shadow-sm'
                  }`}
                  style={{ background: hex }}
                />
              ))}
              <input
                type="color"
                aria-label="自定义颜色"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-6 w-7 cursor-pointer rounded border border-stone-300 bg-white p-0.5"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-stone-600">动画节奏</span>
            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100/80 p-0.5 text-xs">
              {(['slow', 'normal', 'fast'] as InlineMagicSpeed[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeed(sp)}
                  className={`rounded-md px-3 py-1 ${
                    speed === sp ? 'bg-[#0f766e] font-semibold text-white' : 'text-stone-600'
                  }`}
                >
                  {sp === 'slow' ? '舒缓' : sp === 'normal' ? '标准' : '轻快'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Saved Custom Magic Words Shelf */}
      {savedList.length > 0 && (
        <div className="rounded-xl border border-stone-200 bg-white/80 p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold text-stone-600">我的灵动词（{savedList.length}）</p>
            <span className="inline-flex items-center gap-1 text-[10px] text-[#0f766e]">
              {cloudSynced || isCloudAssetSyncAvailable() ? <><Cloud size={11} /> 已开启云同步</> : '本机保存（登录后可云同步）'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {savedList.map((rec) => (
              <div
                key={rec.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                  editingId === rec.id
                    ? 'border-[#0f766e] bg-[#0f766e]/10 text-[#0f766e] font-semibold'
                    : 'border-stone-200 bg-stone-50 text-stone-700'
                }`}
              >
                <button type="button" onClick={() => loadRecord(rec)} className="hover:underline">
                  {rec.name}
                </button>
                <button
                  type="button"
                  aria-label={`删除 ${rec.name}`}
                  onClick={() => {
                    const next = deleteMagicWordRecord(rec.id);
                    setSavedList(next);
                    if (editingId === rec.id) setEditingId(null);
                  }}
                  className="text-stone-400 hover:text-red-600"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3">
        <span className="text-xs text-[#0f766e]">
          {statusMsg || '不换行直接嵌入当前句子，复制到公众号自动保留 SMIL 动效'}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!customSvgValid}
            onClick={() => void handleCopySvg()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:border-[#0f766e] hover:text-[#0f766e] disabled:opacity-50"
          >
            <Copy size={14} /> 复制 SVG 代码
          </button>
          <button
            type="button"
            disabled={!customSvgValid}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:border-[#0f766e] hover:text-[#0f766e] disabled:opacity-50"
          >
            <BookmarkPlus size={14} /> 保存到我的灵动词
          </button>
          <button
            type="button"
            disabled={!customSvgValid}
            onClick={() => onInsert(syntax)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f766e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d5e58] disabled:opacity-50"
          >
            插入到文章光标处
          </button>
        </div>
      </div>
    </div>
  );
}
