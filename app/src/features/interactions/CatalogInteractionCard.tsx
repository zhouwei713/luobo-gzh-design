import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { CatalogCard } from '../../core/interactionCards';
import type { LayoutStyle } from '../../core/style';
import type { Theme } from '../../core/theme';
import { cardFrame, cardPalette } from './appearance';
import { interactionCatalog, interactionKinds } from './catalog';
import { mountArtwork } from './mountArtwork';
import './catalogArtwork.css';

type Artwork = { live: string; print: string };
let artworkImport: Promise<Record<string, Artwork>> | undefined;
function loadArtwork() {
  artworkImport ??= import('./artwork.json').then(module => module.default).catch(error => {
    artworkImport = undefined;
    throw error;
  });
  return artworkImport;
}

export function CatalogInteractionCard({ card, theme, layoutStyle, interactive = true }: {
  card: CatalogCard;
  theme: Theme;
  layoutStyle: LayoutStyle;
  interactive?: boolean;
}) {
  const entry = interactionCatalog[card.id - 1];
  const title = card.title ?? entry.name;
  const cue = card.cue ?? entry.cue;
  const summary = card.summary ?? entry.summary;
  const palette = cardPalette(theme, layoutStyle);
  const frame = cardFrame(layoutStyle, palette);
  const prefix = `wcatalog${useId().replace(/[^a-z0-9]/gi, '')}`;
  const stage = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<{ id: number; art: Artwork | null }>();
  const [reset, setReset] = useState(0);
  const art = result?.id === card.id ? result.art : undefined;

  useEffect(() => {
    if (!interactive) return;
    let current = true;
    loadArtwork().then(
      catalog => { if (current) setResult({ id: card.id, art: catalog[card.id] ?? null }); },
      () => { if (current) setResult({ id: card.id, art: null }); },
    );
    return () => { current = false; };
  }, [interactive, card.id]);

  useEffect(() => {
    if (!interactive || !art || !stage.current) return;
    return mountArtwork(stage.current, title);
  }, [interactive, art, title, reset, palette.illustrationPaper]);

  const namespace = (html: string, variant: string) => html
    .replace(/w(?:GZHCARD|empty)n/g, `${prefix}${variant}n`)
    .replaceAll('#fffef9', palette.illustrationPaper);
  const style = {
    margin: '0 0 22px', padding: '14px', color: palette.ink, background: palette.paper,
    ...frame.style,
  };
  return <section data-interaction-card="sample" data-catalog-card-id={card.id} style={style}>
    <p style={{ fontSize: '16px', fontWeight: 650, margin: '0 0 6px', overflowWrap: 'anywhere' }}>{title}</p>
    <p style={{ fontSize: '14px', margin: '0 0 10px', overflowWrap: 'anywhere' }}>{cue}</p>
    {interactive && art && <>
      <div key={reset} ref={stage} data-interaction-preview="" data-n={card.id} data-kind={entry.kind}
        className="crayon-catalog-work" style={{ '--interaction-accent': palette.action } as CSSProperties}>
        <div className="work" dangerouslySetInnerHTML={{ __html: namespace(art.live, 'live') }} />
        <div className="play-tools">
          {card.id >= 35 && card.id <= 39 && <button className="mini" type="button" data-catalog-play="">暂停动画</button>}
          <button className="mini" type="button" onClick={() => setReset(value => value + 1)}>重置预览</button>
        </div>
        <p style={{ fontSize: '12px', color: palette.muted, margin: '4px 0 0' }}>{interactionKinds[entry.kind]}</p>
      </div>
      <template data-interaction-print="" dangerouslySetInnerHTML={{ __html: namespace(art.print, 'print') }} />
    </>}
    {interactive && !art && <p role="status" data-interaction-preview="" style={{ fontSize: '13px', margin: 0 }}>
      {art === null ? '互动预览加载失败，可刷新后重试。' : '正在加载互动预览…'}
    </p>}
    <section data-interaction-fallback="" style={interactive && art ? { display: 'none' } : undefined}>
      <p style={{ fontSize: '14px', margin: '8px 0 0', overflowWrap: 'anywhere' }}>{summary}</p>
      {entry.kind === 'gesture' && <p style={{ fontSize: '13px', margin: '4px 0 0' }}>
        <a style={{ color: palette.ink, textDecoration: 'underline' }} href={`https://xintiaostark.github.io/wechat-crayon-interactions/#s${String(card.id).padStart(2, '0')}`}>
          打开原样刊体验完整手势
        </a>
      </p>}
    </section>
  </section>;
}
