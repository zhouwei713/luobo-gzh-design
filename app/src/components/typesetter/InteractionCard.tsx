import { useId, type KeyboardEvent } from 'react';
import {
  DEFAULT_COMPARE_TAB_A,
  DEFAULT_COMPARE_TAB_B,
  DEFAULT_REVEAL_BUTTON,
  DEFAULT_REVEAL_LABEL,
  type EditableInteractionCard,
  type InteractionCardData,
} from '../../core/interactionCards';
import { cardFrame, cardPalette } from '../../features/interactions/appearance';
import { CatalogInteractionCard } from '../../features/interactions/CatalogInteractionCard';
import { CustomSvgCard } from '../../features/interactions/CustomSvgCard';
import type { LayoutStyle } from '../../core/style';
import type { Theme } from '../../core/theme';

function activateOnKey(event: KeyboardEvent<SVGRectElement>) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  event.currentTarget.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

function InkStudy({ colored, palette, radius }: { colored: boolean; palette: ReturnType<typeof cardPalette>; radius: number }) {
  return <g transform="translate(0 4)" stroke={palette.ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="19" y="62" width="322" height="137" rx={radius} fill={colored ? palette.wash : palette.paper} stroke="none" />
    <circle cx="250" cy="110" r="22" fill={colored ? palette.action : 'none'} />
    <path d="M52 175 121 106 180 166 214 139 289 175Z" fill={colored ? palette.shade : 'none'} />
    <path d="M82 175 137 146 175 172 216 156 263 175Z" fill={colored ? palette.line : 'none'} />
    <path d="M44 181H304 M104 187H256 M119 109l-8 23 13-5 7 9" fill="none" />
  </g>;
}

export function InteractionCard(props: {
  card: InteractionCardData;
  theme: Theme;
  layoutStyle: LayoutStyle;
  interactive?: boolean;
}) {
  if (props.card.kind === 'sample') return <CatalogInteractionCard {...props} card={props.card} />;
  if (props.card.kind === 'custom') return <CustomSvgCard {...props} card={props.card} />;
  return <EditableCard {...props} card={props.card} />;
}

function visualWidth(text: string): number {
  let width = 0;
  for (const ch of text) width += ch.charCodeAt(0) > 0x7f ? 2 : 1;
  return width;
}

function EditableCard({ card, theme, layoutStyle, interactive = true }: {
  card: EditableInteractionCard;
  theme: Theme;
  layoutStyle: LayoutStyle;
  interactive?: boolean;
}) {
  const palette = cardPalette(theme, layoutStyle);
  const frame = cardFrame(layoutStyle, palette);
  const { radius } = frame;
  const prefix = `interaction${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const firstId = `${prefix}a`;
  const secondId = `${prefix}b`;
  const firstClick = `${firstId}.click`;
  const secondClick = `${secondId}.click`;
  const buttonText = card.kind === 'reveal' ? (card.buttonText || DEFAULT_REVEAL_BUTTON) : '';
  const answerLabel = card.kind === 'reveal' ? (card.answerLabel || DEFAULT_REVEAL_LABEL) : '';
  const buttonWidth = visualWidth(buttonText);
  const buttonFontSize = buttonWidth <= 20 ? 17 : buttonWidth <= 32 ? 14 : 12;
  const tabA = card.kind === 'compare' ? (card.tabA || DEFAULT_COMPARE_TAB_A) : 'A';
  const tabB = card.kind === 'compare' ? (card.tabB || DEFAULT_COMPARE_TAB_B) : 'B';
  const maxTabWidth = Math.max(visualWidth(tabA), visualWidth(tabB));
  const tabFontSize = maxTabWidth <= 12 ? 15 : maxTabWidth <= 20 ? 13 : 11;
  const answerLines = card.kind === 'reveal'
    ? card.answer.split(/\r?\n/).flatMap(line => line.match(/.{1,19}/gu) || [''])
    : [];
  const height = card.kind === 'reveal' ? Math.max(100, 46 + answerLines.length * 23) : 218;

  return (
    <section data-interaction-card={card.kind} style={{ margin: '0 0 22px', padding: '14px', background: palette.paper, color: palette.ink, ...frame.style }}>
      <p style={{ fontSize: '16px', fontWeight: 650, margin: '0 0 9px', overflowWrap: 'anywhere' }}>{card.title}</p>
      {interactive && <svg data-interaction-art="" xmlns="http://www.w3.org/2000/svg" width="100%" viewBox={`0 0 360 ${height}`} style={{ display: 'block', width: '100%', height: 'auto' }}>
        <rect width="360" height={height} rx={radius} fill={palette.panel} />
        {card.kind === 'reveal' ? <>
          {/* Adapted from wechat-crayon-interactions sample 01 (MIT). */}
          <g visibility="hidden">
            <set attributeName="visibility" to="visible" begin={firstClick} fill="freeze" />
            <text x="17" y="24" fill={palette.muted} fontSize="12">{answerLabel}</text>
            <text x="17" fill={palette.ink} fontSize="16">{answerLines.map((line, index) => <tspan key={index} x="17" y={46 + index * 23}>{line}</tspan>)}</text>
          </g>
          <g>
            <set attributeName="visibility" to="hidden" begin={firstClick} fill="freeze" />
            <rect x="10" y="10" width="340" height={height - 20} rx={radius} fill={palette.action} />
            {[22, 30, 38].map((y, index) => <path key={y} d={`M26 ${y} Q148 ${y + index * 3} 332 ${y - 1}`} stroke={palette.onAction} strokeOpacity=".24" fill="none" />)}
            <text x="180" y={height / 2 + 6} textAnchor="middle" fill={palette.onAction} fontSize={buttonFontSize}>{buttonText}</text>
            <rect id={firstId} x="10" y="10" width="340" height={height - 20} rx={radius} fill="transparent" role="button" tabIndex={0} aria-label={buttonText} onKeyDown={activateOnKey} style={{ cursor: 'pointer' }} />
          </g>
        </> : <>
          {/* Same-position A/B switching adapted from upstream sample 11 (MIT). */}
          {[false, true].map(colored => <g key={String(colored)} visibility={colored ? 'hidden' : 'visible'}>
            <set attributeName="visibility" to="visible" begin={colored ? secondClick : firstClick} fill="freeze" />
            <set attributeName="visibility" to="hidden" begin={colored ? firstClick : secondClick} fill="freeze" />
            <rect x={colored ? '180' : '12'} y="10" width="168" height="40" rx={radius} fill={palette.action} />
            <text x="96" y="35" textAnchor="middle" fontSize={tabFontSize} fill={colored ? palette.ink : palette.onAction}>{tabA}</text>
            <text x="264" y="35" textAnchor="middle" fontSize={tabFontSize} fill={colored ? palette.onAction : palette.ink}>{tabB}</text>
            {card.imageA && card.imageB
              ? <image href={colored ? card.imageB : card.imageA} x="19" y="62" width="322" height="141" preserveAspectRatio="xMidYMid meet" />
              : <InkStudy colored={colored} palette={palette} radius={radius} />}
          </g>)}
          {[{ id: firstId, x: 12, label: `${tabA} ${card.before}` }, { id: secondId, x: 180, label: `${tabB} ${card.after}` }].map(({ id, x, label }) =>
            <rect key={id} id={id} x={x} y="10" width="168" height="40" rx={radius} fill="transparent" role="button" tabIndex={0} aria-label={label} onKeyDown={activateOnKey} style={{ cursor: 'pointer' }} />
          )}
        </>}
      </svg>}
      {card.kind === 'compare' && <p style={{ fontSize: '13px', margin: '6px 0 0', overflowWrap: 'anywhere' }}>{tabA} · {card.before} / {tabB} · {card.after}</p>}
      <section data-interaction-fallback="" style={interactive ? { display: 'none' } : undefined}>
        {card.kind === 'reveal'
          ? <p style={{ margin: '8px 0 0', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{answerLabel}：{card.answer}</p>
          : card.imageA && card.imageB && <p style={{ margin: '8px 0 0' }}>静态查看：<a style={{ color: palette.ink, textDecoration: 'underline' }} href={card.imageA}>{tabA} 图</a>、<a style={{ color: palette.ink, textDecoration: 'underline' }} href={card.imageB}>{tabB} 图</a></p>}
      </section>
    </section>
  );
}
