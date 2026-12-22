import { useId, useMemo } from 'react';
import type { CustomInteractionCard } from '../../core/interactionCards';
import { sanitizeWechatSvg, scopeWechatSvgIds } from '../../core/wechatSvgSanitizer';
import type { LayoutStyle } from '../../core/style';
import type { Theme } from '../../core/theme';
import { cardFrame, cardPalette } from './appearance';
import { buildPixelWalkerBannerSvg } from './pixelWalkerSvg';

const SPEED_DUR: Record<'slow' | 'normal' | 'fast', number> = {
  slow: 3.6,
  normal: 2.2,
  fast: 1.3,
};

function wrapLines(text: string, maxCharsPerLine: number, maxLines = 4): string[] {
  const result: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let cur = '';
    let width = 0;
    for (const ch of raw) {
      const w = ch.charCodeAt(0) > 0x7f ? 2 : 1;
      if (width + w > maxCharsPerLine * 2 && cur) {
        result.push(cur);
        cur = ch;
        width = w;
        if (result.length >= maxLines) return result;
      } else {
        cur += ch;
        width += w;
      }
    }
    if (cur || !raw) result.push(cur);
    if (result.length >= maxLines) return result.slice(0, maxLines);
  }
  return result.length ? result : [''];
}

export function CustomSvgCard({
  card,
  theme,
  layoutStyle,
  interactive = true,
}: {
  card: CustomInteractionCard;
  theme: Theme;
  layoutStyle: LayoutStyle;
  interactive?: boolean;
}) {
  const palette = cardPalette(theme, layoutStyle);
  const frame = cardFrame(layoutStyle, palette);
  const uid = `csvg${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const accent = card.accentColor || palette.action || '#0f766e';
  const bg = card.bgColor || palette.paper || '#ffffff';
  const ink = palette.ink || '#1a1917';
  const muted = palette.muted || '#6b675f';
  const radius = card.radius ?? Math.min(16, Math.max(8, frame.radius));
  const dur = SPEED_DUR[card.speed || 'normal'];

  if (!interactive) {
    return (
      <section data-interaction-card={`custom-${card.template}`} style={{ margin: '0 0 22px', padding: '14px', background: bg, color: ink, ...frame.style }}>
        <p style={{ fontSize: '15px', fontWeight: 700, margin: 0 }}>{card.title}</p>
        {card.subtitle && <p style={{ fontSize: '13px', color: muted, margin: '6px 0 0' }}>{card.subtitle}</p>}
      </section>
    );
  }

  const walkerSvg = useMemo(() => {
    if (card.template !== 'walker') return '';
    return buildPixelWalkerBannerSvg({
      title: card.title,
      highlight: card.subtitle,
      accentColor: accent,
      bgColor: bg,
      speed: card.speed,
      uid,
    });
  }, [card.template, card.title, card.subtitle, accent, bg, card.speed, uid]);

  if (card.template === 'walker' && walkerSvg) {
    return (
      <section
        data-interaction-card="custom-walker"
        style={{ margin: '0 0 22px', padding: 0, background: 'transparent' }}
        dangerouslySetInnerHTML={{ __html: walkerSvg }}
      />
    );
  }

  if (card.template === 'ai' && card.svgCode) {
    const clean = sanitizeWechatSvg(card.svgCode);
    if (!clean) return null;
    const scopedSvg = scopeWechatSvgIds(clean.svg, `${uid}_`);
    return (
      <section
        data-interaction-card="custom-ai"
        style={{ margin: '0 0 22px', padding: 0, background: 'transparent' }}
        dangerouslySetInnerHTML={{ __html: scopedSvg }}
      />
    );
  }

  return (
    <section
      data-interaction-card={`custom-${card.template}`}
      style={{ margin: '0 0 22px', padding: 0, background: 'transparent' }}
    >
      {card.template === 'follow' && (
        <svg
          data-interaction-art=""
          xmlns="http://www.w3.org/2000/svg"
          width="100%"
          viewBox="0 0 360 116"
          style={{ display: 'block', width: '100%', height: 'auto' }}
        >
          <rect x="1" y="1" width="358" height="114" rx={radius} fill={bg} stroke={accent} strokeOpacity="0.28" strokeWidth="1.5" />
          {/* Soft ambient corner wash */}
          <circle cx="56" cy="58" r="44" fill={accent} fillOpacity="0.07" />
          {/* Pulsing radar rings */}
          <circle cx="56" cy="58" r="22" fill="none" stroke={accent} strokeWidth="2" strokeOpacity="0.5">
            <animate attributeName="r" values="22;36" dur={`${dur}s`} repeatCount="indefinite" />
            <animate attributeName="stroke-opacity" values="0.55;0" dur={`${dur}s`} repeatCount="indefinite" />
          </circle>
          <circle cx="56" cy="58" r="22" fill="none" stroke={accent} strokeWidth="1.5" strokeOpacity="0.4">
            <animate attributeName="r" values="22;36" begin={`${(dur / 2).toFixed(2)}s`} dur={`${dur}s`} repeatCount="indefinite" />
            <animate attributeName="stroke-opacity" values="0.45;0" begin={`${(dur / 2).toFixed(2)}s`} dur={`${dur}s`} repeatCount="indefinite" />
          </circle>
          {/* Avatar badge */}
          <circle cx="56" cy="58" r="22" fill={accent} />
          <text x="56" y="65" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="800">
            {(card.badgeText || card.title.slice(0, 1) || '★').slice(0, 2)}
          </text>
          {/* Copy */}
          <text x="98" y="49" fill={ink} fontSize="16" fontWeight="700">
            {card.title.slice(0, 14)}
          </text>
          <text x="98" y="72" fill={muted} fontSize="12">
            {(card.subtitle || '点击关注，第一时间获取干货更新').slice(0, 22)}
          </text>
          {/* Animated CTA pill */}
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              values="0 0; -4 0; 0 0"
              dur={`${(dur * 0.7).toFixed(2)}s`}
              repeatCount="indefinite"
            />
            <rect x="266" y="40" width="76" height="34" rx="17" fill={accent} />
            <text x="304" y="61" textAnchor="middle" fill="#ffffff" fontSize="12.5" fontWeight="700">
              {(card.ctaText || '+ 关注').slice(0, 6)}
            </text>
          </g>
          {/* Bottom progress shimmer */}
          <rect x="24" y="102" width="312" height="3" rx="1.5" fill={accent} fillOpacity="0.12" />
          <rect x="24" y="102" width="64" height="3" rx="1.5" fill={accent} fillOpacity="0.65">
            <animate attributeName="x" values="24;272;24" dur={`${(dur * 1.6).toFixed(2)}s`} repeatCount="indefinite" />
          </rect>
        </svg>
      )}

      {card.template === 'quiz' && (() => {
        const options = (card.options?.length ? card.options : [
          { label: '选项 A · 视觉节奏与留白', feedback: '答对了！节奏和留白决定读者的前 3 秒停留。' },
          { label: '选项 B · 堆满特效与高饱和', feedback: '其实过载特效会分散注意力，克制更有高级感。' },
        ]).slice(0, 4);
        const btnStartY = 66;
        const btnGap = 44;
        const feedbackY = btnStartY + options.length * btnGap + 8;
        const totalHeight = feedbackY + 76;
        const ids = options.map((_, i) => `${uid}opt${i}`);
        const anyClick = ids.map((id) => `${id}.click`).join(';');

        return (
          <svg
            data-interaction-art=""
            xmlns="http://www.w3.org/2000/svg"
            width="100%"
            viewBox={`0 0 360 ${totalHeight}`}
            style={{ display: 'block', width: '100%', height: 'auto' }}
          >
            <rect x="1" y="1" width="358" height={totalHeight - 2} rx={radius} fill={bg} stroke={accent} strokeOpacity="0.25" strokeWidth="1.5" />
            <rect x="16" y="16" width="54" height="20" rx="10" fill={accent} fillOpacity="0.12" />
            <text x="43" y="30" textAnchor="middle" fill={accent} fontSize="11" fontWeight="700">互动问答</text>
            <text x="78" y="30" fill={muted} fontSize="11.5">{(card.subtitle || '点击选项查看解析').slice(0, 20)}</text>
            <text x="16" y="54" fill={ink} fontSize="15.5" fontWeight="700">{card.title.slice(0, 21)}</text>

            {/* Option buttons */}
            {options.map((opt, idx) => {
              const y = btnStartY + idx * btnGap;
              const myId = ids[idx];
              const otherClicks = ids.filter((_, j) => j !== idx).map((id) => `${id}.click`).join(';');
              return (
                <g key={myId} id={myId} style={{ cursor: 'pointer' }}>
                  <rect x="16" y={y} width="328" height="36" rx="8" fill="#ffffff" stroke={accent} strokeOpacity="0.28" strokeWidth="1.2">
                    <set attributeName="fill" to={accent} begin={`${myId}.click`} fill="freeze" />
                    {otherClicks && <set attributeName="fill" to="#ffffff" begin={otherClicks} fill="freeze" />}
                  </rect>
                  <text x="30" y={y + 23} fill={ink} fontSize="13" fontWeight="600">
                    <set attributeName="fill" to="#ffffff" begin={`${myId}.click`} fill="freeze" />
                    {otherClicks && <set attributeName="fill" to={ink} begin={otherClicks} fill="freeze" />}
                    {opt.label.slice(0, 24)}
                  </text>
                </g>
              );
            })}

            {/* Default prompt box before click */}
            <g>
              <set attributeName="visibility" to="hidden" begin={anyClick} fill="freeze" />
              <rect x="16" y={feedbackY} width="328" height="60" rx="8" fill={accent} fillOpacity="0.06" stroke={accent} strokeOpacity="0.18" strokeDasharray="4 3" />
              <text x="180" y={feedbackY + 35} textAnchor="middle" fill={muted} fontSize="12.5">
                👆 点击上方任意选项，立即展开对应解析
              </text>
            </g>

            {/* Feedback boxes per option */}
            {options.map((opt, idx) => {
              const myId = ids[idx];
              const otherClicks = ids.filter((_, j) => j !== idx).map((id) => `${id}.click`).join(';');
              const lines = wrapLines(opt.feedback, 22, 2);
              return (
                <g key={`${myId}fb`} visibility="hidden">
                  <set attributeName="visibility" to="visible" begin={`${myId}.click`} fill="freeze" />
                  {otherClicks && <set attributeName="visibility" to="hidden" begin={otherClicks} fill="freeze" />}
                  <rect x="16" y={feedbackY} width="328" height="60" rx="8" fill={accent} fillOpacity="0.10" stroke={accent} strokeOpacity="0.35" />
                  <text x="28" y={feedbackY + 24} fill={ink} fontSize="12.5" fontWeight="600">
                    {lines.map((line, li) => (
                      <tspan key={li} x="28" dy={li === 0 ? 0 : 19}>{line}</tspan>
                    ))}
                  </text>
                </g>
              );
            })}
          </svg>
        );
      })()}

      {card.template === 'gallery' && (() => {
        const slides = (card.slides?.length ? card.slides : [
          { label: '方案一', caption: '点击顶部标签，即可在公众号内无缝切换画面' },
          { label: '方案二', caption: '支持上传 2~4 张对比图或步骤图' },
        ]).slice(0, 4);
        const ids = slides.map((_, i) => `${uid}tab${i}`);
        const tabW = Math.floor((328 - (slides.length - 1) * 6) / slides.length);

        return (
          <svg
            data-interaction-art=""
            xmlns="http://www.w3.org/2000/svg"
            width="100%"
            viewBox="0 0 360 284"
            style={{ display: 'block', width: '100%', height: 'auto' }}
          >
            <rect x="1" y="1" width="358" height="282" rx={radius} fill={bg} stroke={accent} strokeOpacity="0.25" strokeWidth="1.5" />
            <text x="16" y="28" fill={ink} fontSize="15" fontWeight="700">{card.title.slice(0, 22)}</text>

            {/* Tab buttons */}
            {slides.map((slide, idx) => {
              const myId = ids[idx];
              const otherClicks = ids.filter((_, j) => j !== idx).map((id) => `${id}.click`).join(';');
              const x = 16 + idx * (tabW + 6);
              return (
                <g key={myId} id={myId} style={{ cursor: 'pointer' }}>
                  <rect x={x} y="40" width={tabW} height="28" rx="7" fill={idx === 0 ? accent : '#ffffff'} stroke={accent} strokeOpacity="0.3">
                    <set attributeName="fill" to={accent} begin={`${myId}.click`} fill="freeze" />
                    {otherClicks && <set attributeName="fill" to="#ffffff" begin={otherClicks} fill="freeze" />}
                  </rect>
                  <text x={x + tabW / 2} y="58" textAnchor="middle" fill={idx === 0 ? '#ffffff' : ink} fontSize="12" fontWeight="600">
                    <set attributeName="fill" to="#ffffff" begin={`${myId}.click`} fill="freeze" />
                    {otherClicks && <set attributeName="fill" to={ink} begin={otherClicks} fill="freeze" />}
                    {slide.label.slice(0, 8)}
                  </text>
                </g>
              );
            })}

            {/* Slide panels */}
            {slides.map((slide, idx) => {
              const myId = ids[idx];
              const otherClicks = ids.filter((_, j) => j !== idx).map((id) => `${id}.click`).join(';');
              return (
                <g key={`${myId}panel`} visibility={idx === 0 ? 'visible' : 'hidden'}>
                  <set attributeName="visibility" to="visible" begin={`${myId}.click`} fill="freeze" />
                  {otherClicks && <set attributeName="visibility" to="hidden" begin={otherClicks} fill="freeze" />}
                  <rect x="16" y="78" width="328" height="162" rx="8" fill={accent} fillOpacity="0.08" stroke={accent} strokeOpacity="0.18" />
                  {slide.imageUrl ? (
                    <image href={slide.imageUrl} x="16" y="78" width="328" height="162" preserveAspectRatio="xMidYMid slice" />
                  ) : (
                    <>
                      <circle cx="180" cy="146" r="28" fill={accent} fillOpacity="0.18" />
                      <text x="180" y="153" textAnchor="middle" fill={accent} fontSize="20" fontWeight="800">
                        0{idx + 1}
                      </text>
                      <text x="180" y="196" textAnchor="middle" fill={muted} fontSize="12">
                        {slide.label} · 可在右侧填入图片链接或本地选图
                      </text>
                    </>
                  )}
                  <text x="16" y="264" fill={muted} fontSize="12.5">
                    {slide.caption.slice(0, 26)}
                  </text>
                </g>
              );
            })}
          </svg>
        );
      })()}

      {card.template === 'progress' && (() => {
        const bars = (card.bars?.length ? card.bars : [
          { label: '阅读完读率', value: 86, unit: '%' },
          { label: '互动点击率', value: 64, unit: '%' },
          { label: '收藏转发率', value: 48, unit: '%' },
        ]).slice(0, 4);
        const rowH = 44;
        const startY = 66;
        const totalHeight = startY + bars.length * rowH + 16;

        return (
          <svg
            data-interaction-art=""
            xmlns="http://www.w3.org/2000/svg"
            width="100%"
            viewBox={`0 0 360 ${totalHeight}`}
            style={{ display: 'block', width: '100%', height: 'auto' }}
          >
            <rect x="1" y="1" width="358" height={totalHeight - 2} rx={radius} fill={bg} stroke={accent} strokeOpacity="0.25" strokeWidth="1.5" />
            <text x="18" y="30" fill={ink} fontSize="15.5" fontWeight="700">{card.title.slice(0, 22)}</text>
            <text x="18" y="49" fill={muted} fontSize="11.5">{(card.subtitle || '动态数据对比 · 自动循环演示').slice(0, 28)}</text>

            {bars.map((bar, idx) => {
              const y = startY + idx * rowH;
              const targetW = Math.max(10, Math.round((bar.value / 100) * 324));
              const cycle = (dur * 2.2).toFixed(2);
              return (
                <g key={idx}>
                  <text x="18" y={y + 13} fill={ink} fontSize="12.5" fontWeight="600">{bar.label.slice(0, 16)}</text>
                  <text x="342" y={y + 13} textAnchor="end" fill={accent} fontSize="13" fontWeight="700">
                    {bar.value}{bar.unit ?? '%'}
                  </text>
                  <rect x="18" y={y + 21} width="324" height="10" rx="5" fill={accent} fillOpacity="0.12" />
                  <rect x="18" y={y + 21} width={targetW} height="10" rx="5" fill={accent}>
                    <animate
                      attributeName="width"
                      values={`0;${targetW};${targetW};0`}
                      keyTimes="0;0.35;0.88;1"
                      dur={`${cycle}s`}
                      begin={`${(idx * 0.18).toFixed(2)}s`}
                      repeatCount="indefinite"
                    />
                  </rect>
                </g>
              );
            })}
          </svg>
        );
      })()}

      {card.template === 'marquee' && (() => {
        const quoteLines = wrapLines(card.subtitle || '把复杂的排版交给工具，把时间留给真正打动人的观点。', 20, 3);
        const totalHeight = 90 + quoteLines.length * 24;
        return (
          <svg
            data-interaction-art=""
            xmlns="http://www.w3.org/2000/svg"
            width="100%"
            viewBox={`0 0 360 ${totalHeight}`}
            style={{ display: 'block', width: '100%', height: 'auto' }}
          >
            <rect x="1" y="1" width="358" height={totalHeight - 2} rx={radius} fill={bg} stroke={accent} strokeOpacity="0.28" strokeWidth="1.5" />
            {/* Breathing left accent bar */}
            <rect x="16" y="18" width="4" height={totalHeight - 36} rx="2" fill={accent}>
              <animate attributeName="fill-opacity" values="1;0.35;1" dur={`${dur}s`} repeatCount="indefinite" />
            </rect>
            {/* Pulsing status dot + tag */}
            <circle cx="34" cy="26" r="4" fill={accent}>
              <animate attributeName="r" values="3;5;3" dur={`${dur}s`} repeatCount="indefinite" />
              <animate attributeName="opacity" values="1;0.45;1" dur={`${dur}s`} repeatCount="indefinite" />
            </circle>
            <text x="46" y="30" fill={accent} fontSize="12" fontWeight="700">{card.title.slice(0, 18)}</text>

            {/* Quote body */}
            <text x="30" y="58" fill={ink} fontSize="15" fontWeight="600">
              {quoteLines.map((line, i) => (
                <tspan key={i} x="30" dy={i === 0 ? 0 : 24}>{line}</tspan>
              ))}
            </text>

            {/* Footer credit */}
            <text x="340" y={totalHeight - 16} textAnchor="end" fill={muted} fontSize="11.5">
              {(card.ctaText || '—— 划重点').slice(0, 18)}
            </text>
          </svg>
        );
      })()}
    </section>
  );
}
