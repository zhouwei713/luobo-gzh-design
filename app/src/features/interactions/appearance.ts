import type { CSSProperties } from 'react';
import type { LayoutStyle } from '../../core/style';
import type { Theme } from '../../core/theme';

function blendHex(base: string, tint: string, amount: number): string {
  return '#' + [1, 3, 5].map(offset => {
    const left = parseInt(base.slice(offset, offset + 2), 16);
    const right = parseInt(tint.slice(offset, offset + 2), 16);
    return Math.round(left + (right - left) * amount).toString(16).padStart(2, '0');
  }).join('');
}

const layoutTones: Record<string, { paper: string; panel: string; ink: string; accentBase: string; themeWeight: number }> = {
  minimalist: { paper: '#ffffff', panel: '#f1f5f4', ink: '#172533', accentBase: '#101827', themeWeight: 0.68 },
  literary: { paper: '#f2f6ec', panel: '#e5eddc', ink: '#283b31', accentBase: '#33463c', themeWeight: 0.50 },
  tech: { paper: '#e8f1fc', panel: '#d4e5f9', ink: '#172943', accentBase: '#173c85', themeWeight: 0.45 },
  cute: { paper: '#fff0f7', panel: '#f8dfee', ink: '#40273c', accentBase: '#862f68', themeWeight: 0.46 },
  classic: { paper: '#f7e9d0', panel: '#ecd6b1', ink: '#3d291d', accentBase: '#853821', themeWeight: 0.35 },
  magazine: { paper: '#f3efe6', panel: '#e7e0d4', ink: '#27231f', accentBase: '#2c2525', themeWeight: 0.36 },
  dark: { paper: '#121a2b', panel: '#1d2940', ink: '#e2e8f0', accentBase: '#e0edff', themeWeight: 0.45 },
};

export function cardPalette(theme: Theme, layout: LayoutStyle) {
  const { paper, panel, ink, accentBase, themeWeight } = layoutTones[layout.id] ?? layoutTones.minimalist;
  const dark = layout.id === 'dark';
  return {
    ink,
    muted: blendHex(ink, paper, 0.24),
    paper: blendHex(paper, theme.primary, dark ? 0.12 : 0.035),
    panel: blendHex(panel, theme.primary, dark ? 0.18 : 0.08),
    line: blendHex(panel, theme.primary, dark ? 0.48 : 0.33),
    action: blendHex(accentBase, theme.primary, themeWeight),
    onAction: dark ? '#0f172a' : '#ffffff',
    wash: blendHex(panel, theme.highlight, dark ? 0.31 : 0.48),
    shade: blendHex(panel, theme.primary, dark ? 0.55 : 0.29),
    illustrationPaper: blendHex('#fffef9', dark ? theme.highlight : blendHex(panel, theme.primary, 0.18), 0.6),
  };
}

export function cardFrame(layout: LayoutStyle, palette: ReturnType<typeof cardPalette>) {
  const { line, ink } = palette;
  const border = `1px solid ${line}`;
  const frames: Record<string, { radius: number; style: CSSProperties }> = {
    minimalist: { radius: 4, style: { borderLeft: `3px solid ${line}`, borderRadius: 6 } },
    literary: { radius: 9, style: { border, borderRadius: 12, textAlign: 'center' } },
    tech: { radius: 0, style: { border, borderLeft: `4px solid ${palette.action}` } },
    cute: { radius: 18, style: { border, borderRadius: 22, textAlign: 'center' } },
    classic: { radius: 2, style: { borderTop: border, borderBottom: border, textAlign: 'center', fontFamily: '"Songti SC", SimSun, serif' } },
    magazine: { radius: 0, style: { borderTop: `3px solid ${ink}`, borderBottom: `1px solid ${ink}`, fontFamily: 'Georgia, "Songti SC", serif' } },
    dark: { radius: 8, style: { border, borderRadius: 12 } },
  };
  return frames[layout.id] ?? frames.minimalist;
}
