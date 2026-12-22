import { useRef, useState } from 'react';
import { BookmarkPlus, Code2, Copy, Loader2, RotateCcw, Send, Sparkles, Square, Wand2 } from 'lucide-react';
import { generateWechatSvgWithAi, type AiSvgAspect, type AiSvgStyle } from '../../ai/svgGenerator';
import { interactionMarkdown, type CustomInteractionCard } from '../../core/interactionCards';
import { sanitizeWechatSvg, type SanitizedWechatSvg } from '../../core/wechatSvgSanitizer';
import type { LayoutStyle } from '../../core/style';
import type { Theme } from '../../core/theme';
import { CustomSvgCard } from './CustomSvgCard';
import { saveCustomCardRecord } from './customCards';

const PROMPT_EXAMPLES: Array<{ label: string; aspect: AiSvgAspect; style: AiSvgStyle; prompt: string }> = [
  {
    label: '像素小人行走揭幕',
    aspect: 'wide',
    style: 'pixel',
    prompt: '一个戴蓝框眼镜、穿黑T恤运动鞋的像素风小人从左向右行走，每走一步用 clipPath 在背后点阵显示屏上依次揭幕文字「萝卜AI笔记」，下方带淡出倒影',
  },
  {
    label: '脉冲引导关注条',
    aspect: 'banner',
    style: 'editorial',
    prompt: '做一个高级扁平插画风的引导关注动图条，深青色主调，左侧脉冲光圈与小图标，中间写「每周分享 AI 提效实战」，右侧有弹性跳动的「+ 关注」胶囊按钮和底部流动微光条',
  },
  {
    label: '点击拆盲盒卡',
    aspect: 'card',
    style: 'handdrawn',
    prompt: '做一个可点击拆开的精致盲盒互动卡：初始显示暖白丝带礼盒与星芒和「点击拆开今日彩蛋」按钮，点击后礼盒淡出，展开卡片显示「恭喜解锁：公众号动图 SVG 工作流已就绪」',
  },
  {
    label: '数据增长柱状图',
    aspect: 'card',
    style: 'editorial',
    prompt: '做一个现代杂志风动态数据增长柱状图卡片，标题「AI 工作流效率提升对比」，4 根渐变圆角柱子从底部依次弹性长高，带顶部数值标签与底部坐标刻度',
  },
  {
    label: '复古电脑敲代码',
    aspect: 'wide',
    style: 'cyber',
    prompt: '画一台精致复古电脑插画动图，屏幕里绿色代码行依次浮现、光标闪烁，代码字符飘出变成闪烁星芒，构图大气留白舒适',
  },
  {
    label: '微光波浪分割线',
    aspect: 'wide',
    style: 'editorial',
    prompt: '做一个高级极简的文章章节过渡动图横幅，中央写「PART 02 · 实战拆解」，两侧有轻柔流动的渐隐波浪线与呼吸小圆点',
  },
];

const STYLE_OPTIONS: Array<{ id: AiSvgStyle; label: string }> = [
  { id: 'pixel', label: '像素点阵潮酷' },
  { id: 'editorial', label: '编辑部扁平插画' },
  { id: 'cyber', label: '赛博微光科技' },
  { id: 'handdrawn', label: '温暖手绘杂志' },
];

const ACCENT_SWATCHES = ['#0f766e', '#1d5fa7', '#c2410c', '#7c3aed', '#be123c', '#1a1917'];

export function AiSvgStudio({
  theme,
  layoutStyle,
  onInsert,
}: {
  theme: Theme;
  layoutStyle: LayoutStyle;
  onInsert: (markdown: string) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [refinePrompt, setRefinePrompt] = useState('');
  const [aspect, setAspect] = useState<AiSvgAspect>('wide');
  const [style, setStyle] = useState<AiSvgStyle>('pixel');
  const [accentColor, setAccentColor] = useState('#0f766e');
  const [result, setResult] = useState<SanitizedWechatSvg | null>(null);
  const [cardTitle, setCardTitle] = useState('AI 生成动态 SVG');
  const [showCode, setShowCode] = useState(false);
  const [rawCodeDraft, setRawCodeDraft] = useState('');
  const [previewKey, setPreviewKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const abortRef = useRef<AbortController | null>(null);

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 2400);
  };

  const runGenerate = async (inputPrompt: string, previousSvg?: string) => {
    const cleanPrompt = inputPrompt.trim();
    if (!cleanPrompt) {
      setErrorMsg('请先输入你想生成的 SVG 动画或互动效果描述');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg('');
    try {
      const generated = await generateWechatSvgWithAi({
        prompt: cleanPrompt,
        aspect,
        style,
        accentColor,
        previousSvg,
        signal: controller.signal,
      });
      setResult(generated);
      setRawCodeDraft(generated.svg);
      setPreviewKey((k) => k + 1);
      if (!previousSvg) {
        setCardTitle(cleanPrompt.slice(0, 18));
      } else {
        setRefinePrompt('');
      }
      showStatus(previousSvg ? '已按新要求更新 SVG' : '生成完成，已通过公众号 SMIL 合规消毒');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('已取消生成');
      } else {
        setErrorMsg(err instanceof Error ? err.message : '生成失败，请稍后重试');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleApplyRawCode = () => {
    const clean = sanitizeWechatSvg(rawCodeDraft);
    if (!clean) {
      setErrorMsg('未识别到有效的 <svg>...</svg> 代码');
      return;
    }
    setErrorMsg('');
    setResult(clean);
    setRawCodeDraft(clean.svg);
    setPreviewKey((k) => k + 1);
    showStatus('已清洗并更新预览');
  };

  const buildCardData = (): CustomInteractionCard | null => {
    if (!result) return null;
    return {
      kind: 'custom',
      template: 'ai',
      title: cardTitle.trim() || 'AI 生成动态 SVG',
      accentColor,
      svgCode: result.svg,
    };
  };

  const handleCopySvg = async () => {
    if (!result?.svg) return;
    try {
      await navigator.clipboard.writeText(result.svg);
      showStatus('已复制 SVG 代码到剪贴板');
    } catch {
      showStatus('复制失败，请展开源码手动复制');
    }
  };

  const handleSave = () => {
    const cardData = buildCardData();
    if (!cardData) return;
    saveCustomCardRecord({ name: cardData.title, card: cardData });
    showStatus('已保存到「自定义工坊 → 我的自制」');
  };

  const handleInsert = () => {
    const cardData = buildCardData();
    if (!cardData) return;
    onInsert(interactionMarkdown(cardData));
  };

  const previewCard = buildCardData();

  return (
    <div className="space-y-4">
      {/* Quick Prompt Chips */}
      <div>
        <p className="mb-1.5 text-xs font-semibold text-stone-600">一句话灵感示例（点击直接填入）</p>
        <div className="flex flex-wrap gap-1.5">
          {PROMPT_EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              disabled={loading}
              onClick={() => {
                setPrompt(ex.prompt);
                setAspect(ex.aspect);
                setStyle(ex.style);
                setErrorMsg('');
              }}
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs text-stone-700 transition-colors hover:border-[#0f766e] hover:text-[#0f766e] disabled:opacity-50"
            >
              ✦ {ex.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Prompt Input + Options */}
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white/85 p-4">
        <textarea
          rows={3}
          value={prompt}
          disabled={loading}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void runGenerate(prompt);
            }
          }}
          placeholder="一句话描述你想要的公众号动态 SVG 或互动卡片（例如：做一个深青色科技感引导关注条，带脉冲光圈和跳动箭头）…"
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm leading-relaxed focus:border-[#0f766e] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex flex-wrap rounded-lg border border-stone-200 bg-stone-100/80 p-0.5 text-xs">
              {([
                ['wide', '超宽片头 720×180'],
                ['banner', '横幅 540×160'],
                ['card', '标准 480×280'],
                ['square', '插画 420×340'],
              ] as Array<[AiSvgAspect, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  disabled={loading}
                  onClick={() => setAspect(id)}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    aspect === id ? 'bg-white text-[#0f766e] shadow-sm font-semibold' : 'text-stone-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="inline-flex flex-wrap rounded-lg border border-stone-200 bg-stone-100/80 p-0.5 text-xs">
              {STYLE_OPTIONS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  disabled={loading}
                  onClick={() => setStyle(st.id)}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    style === st.id ? 'bg-white text-[#0f766e] shadow-sm font-semibold' : 'text-stone-600'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`主色 ${hex}`}
                  onClick={() => setAccentColor(hex)}
                  className={`h-5 w-5 rounded-full border-2 transition-transform ${
                    accentColor === hex ? 'scale-110 border-stone-900' : 'border-white shadow-sm'
                  }`}
                  style={{ background: hex }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {loading ? (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Square size={12} /> 取消生成
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void runGenerate(prompt)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f766e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d5e58]"
              >
                <Wand2 size={14} /> AI 生成动图 SVG
              </button>
            )}
          </div>
        </div>

        {loading && (
          <div className="flex items-center gap-2 rounded-lg bg-[#0f766e]/8 px-3 py-2 text-xs text-[#0f766e]">
            <Loader2 size={14} className="animate-spin" />
            <span>正在按公众号 SMIL 规范绘制矢量动画与交互逻辑…</span>
          </div>
        )}

        {errorMsg && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Live Preview + Conversational Refinement */}
      {result && previewCard && (
        <div className="space-y-3 rounded-xl border border-stone-200 bg-white/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-[#0f766e]">
                <Sparkles size={13} /> 实时预览（可直接点击测试）
              </span>
              {result.hasAnimation && (
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 border border-emerald-200">
                  SMIL 动效 ✓
                </span>
              )}
              {result.hasClickInteraction && (
                <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 border border-sky-200">
                  点击交互 ✓
                </span>
              )}
              <span className="text-[11px] text-stone-500">
                {(result.sizeBytes / 1024).toFixed(1)} KB
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewKey((k) => k + 1)}
                className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-xs text-stone-600 hover:border-[#0f766e] hover:text-[#0f766e]"
              >
                <RotateCcw size={12} /> 重置演示
              </button>
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-xs text-stone-600 hover:border-[#0f766e] hover:text-[#0f766e]"
              >
                <Code2 size={12} /> {showCode ? '收起源码' : '查看 / 编辑源码'}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-[#f6f5f2] p-4">
            <div className={`mx-auto ${aspect === 'wide' || aspect === 'banner' ? 'max-w-[640px]' : 'max-w-[440px]'}`} key={previewKey}>
              <CustomSvgCard card={previewCard} theme={theme} layoutStyle={layoutStyle} interactive />
            </div>
          </div>

          {result.warnings.length > 0 && (
            <p className="text-[11px] text-amber-700">合规消毒提示：{result.warnings.join('；')}</p>
          )}

          {/* Conversational Refinement Bar */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={refinePrompt}
              disabled={loading}
              onChange={(e) => setRefinePrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && refinePrompt.trim()) {
                  e.preventDefault();
                  void runGenerate(refinePrompt, result.svg);
                }
              }}
              placeholder="继续对话微调（例如：把主色改成暖橙色、动画再快一点、标题字号加大）"
              className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs focus:border-[#0f766e] focus:outline-none"
            />
            <button
              type="button"
              disabled={loading || !refinePrompt.trim()}
              onClick={() => void runGenerate(refinePrompt, result.svg)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#0f766e] bg-[#0f766e]/10 px-3 py-2 text-xs font-semibold text-[#0f766e] hover:bg-[#0f766e]/20 disabled:opacity-50"
            >
              <Send size={12} /> 微调
            </button>
          </div>

          {/* Optional Raw SVG Code Editor */}
          {showCode && (
            <div className="space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-3">
              <textarea
                rows={6}
                value={rawCodeDraft}
                onChange={(e) => setRawCodeDraft(e.target.value)}
                className="w-full rounded-md border border-stone-300 bg-white p-2 font-mono text-[11px] leading-relaxed"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleApplyRawCode}
                  className="rounded-md border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-700 hover:border-[#0f766e] hover:text-[#0f766e]"
                >
                  应用并重新消毒预览
                </button>
              </div>
            </div>
          )}

          {/* Save & Insert Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3">
            <span className="text-xs text-[#0f766e]">
              {statusMsg || '使用你配置的个人 AI API 生成，已自动隔离 id 防多卡冲突'}
            </span>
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
      )}

      {/* Paste-External-SVG shortcut when no AI output yet */}
      {!result && (
        <div className="flex items-center justify-between rounded-lg border border-dashed border-stone-300 bg-white/60 px-3.5 py-2.5 text-xs text-stone-500">
          <span>已有外部公众号 SVG 代码？也可以直接粘贴进来做安全消毒与预览。</span>
          <button
            type="button"
            onClick={() => {
              setResult({
                svg: '<svg data-interaction-art="" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 120" width="100%" style="display:block;width:100%;height:auto;visibility:visible;"><rect x="1" y="1" width="358" height="118" rx="14" fill="#ffffff" stroke="#0f766e" stroke-opacity="0.25"/><text x="180" y="65" text-anchor="middle" fill="#6b675f" font-size="13">在下方源码框粘贴你的 SVG 代码后点击「应用」</text></svg>',
                warnings: [],
                hasAnimation: false,
                hasClickInteraction: false,
                sizeBytes: 320,
              });
              setRawCodeDraft('');
              setShowCode(true);
            }}
            className="shrink-0 font-semibold text-[#0f766e] hover:underline"
          >
            粘贴 SVG 源码 →
          </button>
        </div>
      )}
    </div>
  );
}
