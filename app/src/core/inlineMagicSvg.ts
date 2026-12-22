export type BuiltinMagicIconId =
  | 'film'
  | 'spark'
  | 'rocket'
  | 'sprout'
  | 'code'
  | 'heart'
  | 'bolt'
  | 'radar';

export type InlineMagicIconId = BuiltinMagicIconId | 'emoji' | 'badge' | 'custom';
export type InlineMagicSpeed = 'slow' | 'normal' | 'fast';
export type InlineMagicMotion = 'pop' | 'flip' | 'wiggle' | 'pulse';

export interface InlineMagicPreset {
  id: BuiltinMagicIconId;
  name: string;
  sampleWord: string;
  desc: string;
  defaultColor: string;
}

export const INLINE_MAGIC_PRESETS: InlineMagicPreset[] = [
  { id: 'film', name: '胶片成片', sampleWord: '代码成片', desc: '胶片框弹性弹出 + 风景画幅 + 闪光星芒', defaultColor: '#0f766e' },
  { id: 'spark', name: '灵感星芒', sampleWord: '重磅灵感', desc: '三颗四角星弹性闪烁旋转，适合高亮关键词', defaultColor: '#d97706' },
  { id: 'rocket', name: '火箭起飞', sampleWord: '效率起飞', desc: '微型火箭蓄力微震 + 尾焰脉冲喷射', defaultColor: '#0f766e' },
  { id: 'sprout', name: '摇摆嫩芽', sampleWord: '持续生长', desc: '翠绿双叶随风弹性摇摆，清新自然', defaultColor: '#16a34a' },
  { id: 'code', name: '代码终端', sampleWord: '极客实战', desc: '迷你终端窗 + 闪烁命令行光标', defaultColor: '#0f766e' },
  { id: 'heart', name: '心跳点赞', sampleWord: '强烈推荐', desc: '双拍弹性心跳 + 顶角微星迸发', defaultColor: '#e11d48' },
  { id: 'bolt', name: '提效闪电', sampleWord: '秒级提效', desc: '高能闪电弹性切入 + 能量光晕', defaultColor: '#ca8a04' },
  { id: 'radar', name: 'AI 雷达', sampleWord: 'AI 洞察', desc: '双环脉冲雷达扫描，科技感十足', defaultColor: '#0284c7' },
];

export const INLINE_MAGIC_MOTIONS: Array<{ id: InlineMagicMotion; label: string }> = [
  { id: 'pop', label: '弹性缩放' },
  { id: 'flip', label: '上下滚翻' },
  { id: 'wiggle', label: '轻摇脉冲' },
  { id: 'pulse', label: '呼吸渐显' },
];

const BUILTIN_ICON_IDS = new Set<string>(INLINE_MAGIC_PRESETS.map((p) => p.id));
const VALID_MOTIONS = new Set<string>(INLINE_MAGIC_MOTIONS.map((m) => m.id));

const SPEED_SECONDS: Record<InlineMagicSpeed, number> = {
  slow: 5.2,
  normal: 4.0,
  fast: 2.8,
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function measureTextWidthPx(text: string, fontSize = 14.5): number {
  const ratio = fontSize / 14.5;
  let units = 0;
  for (const ch of text) {
    units += ch.charCodeAt(0) > 0x7f ? 14.5 * ratio : 8.2 * ratio;
  }
  return Math.max(24, Math.ceil(units + 6));
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(input: string): string {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

const ALLOWED_SVG_TAGS = new Set(['path', 'circle', 'rect', 'ellipse', 'line', 'polygon', 'polyline', 'g']);
const ALLOWED_SVG_ATTRS = new Set([
  'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points',
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-opacity', 'opacity', 'transform',
]);

/**
 * Strictly sanitizes user-pasted SVG snippet (either full `<svg viewBox="...">...</svg>` or raw shapes)
 * into a safe inner SVG group normalized to a 24x24 box centered at (0, 0).
 */
export function sanitizeCustomSvgSnippet(raw: string): { viewBox: string; inner: string } | null {
  const trimmed = raw.trim().slice(0, 6000);
  if (!trimmed) return null;

  let viewBox = '0 0 24 24';
  const vbMatch = trimmed.match(/viewBox\s*=\s*["']\s*([\d.\-\s,]+)\s*["']/i);
  if (vbMatch) {
    const nums = vbMatch[1].trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums.every((n) => Number.isFinite(n)) && nums[2] > 0 && nums[3] > 0) {
      viewBox = nums.join(' ');
    }
  }

  // Strip outer <svg ...> wrapper if present
  const body = trimmed
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<svg\b[^>]*>/i, '')
    .replace(/<\/svg>/i, '');

  const out: string[] = [];
  const tagRegex = /<(\/?)([a-zA-Z0-9]+)((?:\s+[^<>]*?)?)\s*(\/?)>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(body)) !== null) {
    const [, closing, rawTag, rawAttrs, selfClosing] = match;
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_SVG_TAGS.has(tag)) continue;
    if (closing) {
      out.push(`</${tag}>`);
      continue;
    }

    const safeAttrs: string[] = [];
    const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRegex.exec(rawAttrs || '')) !== null) {
      const attrName = attrMatch[1].toLowerCase();
      const attrVal = (attrMatch[2] ?? attrMatch[3] ?? '').trim();
      if (!ALLOWED_SVG_ATTRS.has(attrName)) continue;
      if (/url\s*\(|javascript:|expression\s*\(/i.test(attrVal)) continue;
      safeAttrs.push(`${attrName}="${escapeXml(attrVal)}"`);
    }

    out.push(`<${tag}${safeAttrs.length ? ' ' + safeAttrs.join(' ') : ''}${selfClosing ? '/' : ''}>`);
  }

  const inner = out.join('');
  if (!inner) return null;
  return { viewBox, inner };
}

function renderBuiltinIconArtwork(icon: BuiltinMagicIconId, color: string, dur: number): string {
  const half = (dur * 0.5).toFixed(2);
  switch (icon) {
    case 'film':
      return `
        <ellipse cx="0" cy="11.5" rx="13" ry="2" fill="#64748b" opacity="0.22"/>
        <g transform="skewY(5)">
          <rect x="-15" y="-9.5" width="30" height="19" rx="2.4" fill="#334155"/>
          <rect x="-13" y="-6" width="26" height="12" rx="1.2" fill="#bae6fd"/>
          <path d="M-13 6 L-6 0.5 L0 4 L6 -1 L13 3.5 L13 6 Z" fill="#22c55e"/>
          <circle cx="7.5" cy="-2.5" r="2.1" fill="#fde047"/>
          <g fill="#f8fafc" opacity="0.9">
            <rect x="-13" y="-8.4" width="2.2" height="1.5" rx="0.4"/>
            <rect x="-8.5" y="-8.4" width="2.2" height="1.5" rx="0.4"/>
            <rect x="-4" y="-8.4" width="2.2" height="1.5" rx="0.4"/>
            <rect x="0.5" y="-8.4" width="2.2" height="1.5" rx="0.4"/>
            <rect x="5" y="-8.4" width="2.2" height="1.5" rx="0.4"/>
            <rect x="9.5" y="-8.4" width="2.2" height="1.5" rx="0.4"/>
            <rect x="-13" y="6.9" width="2.2" height="1.5" rx="0.4"/>
            <rect x="-8.5" y="6.9" width="2.2" height="1.5" rx="0.4"/>
            <rect x="-4" y="6.9" width="2.2" height="1.5" rx="0.4"/>
            <rect x="0.5" y="6.9" width="2.2" height="1.5" rx="0.4"/>
            <rect x="5" y="6.9" width="2.2" height="1.5" rx="0.4"/>
            <rect x="9.5" y="6.9" width="2.2" height="1.5" rx="0.4"/>
          </g>
          <rect x="-13" y="-6" width="8" height="12" fill="#ffffff" opacity="0.28">
            <animate attributeName="x" values="-14;14;-14" dur="${half}s" repeatCount="indefinite"/>
          </rect>
        </g>
        <path d="M16 -9 Q16.6 -6.5 19 -6 Q16.6 -5.5 16 -3 Q15.4 -5.5 13 -6 Q15.4 -6.5 16 -9 Z" fill="${color}">
          <animateTransform attributeName="transform" type="scale" values="0.7;1.2;0.7" dur="${half}s" repeatCount="indefinite"/>
        </path>`;

    case 'spark':
      return `
        <g>
          <animateTransform attributeName="transform" type="rotate" values="-8;8;-8" dur="${half}s" repeatCount="indefinite"/>
          <path d="M0 -10.5 Q1.5 -1.5 10.5 0 Q1.5 1.5 0 10.5 Q-1.5 1.5 -10.5 0 Q-1.5 -1.5 0 -10.5 Z" fill="${color}"/>
        </g>
        <path d="M11 -9 Q11.7 -6.3 14.5 -5.5 Q11.7 -4.8 11 -2 Q10.3 -4.8 7.5 -5.5 Q10.3 -6.3 11 -9 Z" fill="#fbbf24">
          <animate attributeName="opacity" values="0.3;1;0.3" dur="${(dur * 0.35).toFixed(2)}s" repeatCount="indefinite"/>
        </path>
        <circle cx="-11" cy="6" r="2" fill="${color}" opacity="0.65">
          <animate attributeName="r" values="1.2;2.5;1.2" dur="${(dur * 0.4).toFixed(2)}s" repeatCount="indefinite"/>
        </circle>`;

    case 'rocket':
      return `
        <g transform="rotate(35)">
          <animateTransform attributeName="transform" type="translate" values="0 1;0 -2;0 1" dur="${(dur * 0.3).toFixed(2)}s" repeatCount="indefinite"/>
          <path d="M0 -11 C4 -6 4.5 1 3 6 L-3 6 C-4.5 1 -4 -6 0 -11 Z" fill="${color}"/>
          <circle cx="0" cy="-2" r="2.2" fill="#e0f2fe"/>
          <path d="M-3.5 3 L-7 7.5 L-3 6.5 Z" fill="#f97316"/>
          <path d="M3.5 3 L7 7.5 L3 6.5 Z" fill="#f97316"/>
          <path d="M-2 6.5 L0 12 L2 6.5 Z" fill="#fbbf24">
            <animate attributeName="opacity" values="1;0.35;1" dur="0.32s" repeatCount="indefinite"/>
          </path>
        </g>`;

    case 'sprout':
      return `
        <path d="M-10 9.5 H10" stroke="#86efac" stroke-width="1.4" stroke-linecap="round" opacity="0.7"/>
        <g transform="translate(0 9)">
          <animateTransform attributeName="transform" type="rotate" values="0;-10;12;-6;0" keyTimes="0;0.25;0.55;0.8;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.23 1 0.32 1;0.45 0 0.55 1;0.45 0 0.55 1" dur="${half}s" repeatCount="indefinite"/>
          <path d="M0 0 Q0 -8 0 -13" stroke="${color}" stroke-width="2" stroke-linecap="round" fill="none"/>
          <path d="M0 -9 C-7 -15 -12 -10 -7 -5 C-4 -2 -1 -5 0 -9 Z" fill="#4ade80"/>
          <path d="M0 -11 C7 -17 12 -12 7 -7 C4 -4 1 -7 0 -11 Z" fill="${color}"/>
        </g>`;

    case 'code':
      return `
        <rect x="-14" y="-9.5" width="28" height="19" rx="3" fill="#1e293b"/>
        <circle cx="-10" cy="-6" r="1.3" fill="#f87171"/>
        <circle cx="-6" cy="-6" r="1.3" fill="#fbbf24"/>
        <circle cx="-2" cy="-6" r="1.3" fill="#4ade80"/>
        <path d="M-9.5 0 L-5.5 2.6 L-9.5 5.2" stroke="#34d399" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <rect x="-2.5" y="3.5" width="7" height="2" rx="0.8" fill="#34d399">
          <animate attributeName="opacity" values="1;0;1" dur="0.75s" repeatCount="indefinite"/>
        </rect>`;

    case 'heart':
      return `
        <g>
          <animateTransform attributeName="transform" type="scale" values="1;1.18;0.96;1.12;1" keyTimes="0;0.2;0.4;0.6;1" dur="${(dur * 0.45).toFixed(2)}s" repeatCount="indefinite"/>
          <path d="M0 8.5 C-1.5 7 -10 1.5 -10 -3.5 C-10 -7.5 -6.5 -10 -3 -10 C-1.2 -10 0 -8.6 0 -7.2 C0 -8.6 1.2 -10 3 -10 C6.5 -10 10 -7.5 10 -3.5 C10 1.5 1.5 7 0 8.5 Z" fill="${color}"/>
        </g>
        <circle cx="11" cy="-7" r="1.8" fill="#fbbf24">
          <animate attributeName="opacity" values="0;1;0" dur="${(dur * 0.45).toFixed(2)}s" repeatCount="indefinite"/>
        </circle>`;

    case 'bolt':
      return `
        <circle cx="0" cy="0" r="10" fill="${color}" fill-opacity="0.16">
          <animate attributeName="r" values="7;12;7" dur="${half}s" repeatCount="indefinite"/>
        </circle>
        <path d="M2 -10.5 L-7.5 1 H-0.5 L-2.5 10.5 L7.5 -1 H0.5 Z" fill="${color}">
          <animate attributeName="opacity" values="1;0.75;1" dur="0.5s" repeatCount="indefinite"/>
        </path>`;

    case 'radar':
      return `
        <circle cx="0" cy="0" r="4" fill="none" stroke="${color}" stroke-width="1.6">
          <animate attributeName="r" values="4;11.5" dur="${(dur * 0.45).toFixed(2)}s" repeatCount="indefinite"/>
          <animate attributeName="stroke-opacity" values="0.85;0" dur="${(dur * 0.45).toFixed(2)}s" repeatCount="indefinite"/>
        </circle>
        <circle cx="0" cy="0" r="4" fill="none" stroke="${color}" stroke-width="1.3">
          <animate attributeName="r" values="4;11.5" begin="${(dur * 0.22).toFixed(2)}s" dur="${(dur * 0.45).toFixed(2)}s" repeatCount="indefinite"/>
          <animate attributeName="stroke-opacity" values="0.7;0" begin="${(dur * 0.22).toFixed(2)}s" dur="${(dur * 0.45).toFixed(2)}s" repeatCount="indefinite"/>
        </circle>
        <circle cx="0" cy="0" r="4.2" fill="${color}"/>`;
  }
}

export interface InlineMagicBuildOptions {
  text: string;
  icon?: InlineMagicIconId;
  alt?: string;
  customSvg?: string;
  color?: string;
  speed?: InlineMagicSpeed;
  motion?: InlineMagicMotion;
}

function renderSideBContent(options: {
  icon: InlineMagicIconId;
  alt: string;
  customSvg: string;
  color: string;
  dur: number;
  badgeWidth: number;
}): string {
  const { icon, alt, customSvg, color, dur, badgeWidth } = options;

  if (icon === 'emoji') {
    const safeEmoji = escapeXml(alt.trim().slice(0, 4) || '✨');
    return `<text x="0" y="6" text-anchor="middle" font-size="16">${safeEmoji}</text>`;
  }

  if (icon === 'badge') {
    const label = escapeXml(alt.trim().slice(0, 10) || '亮点');
    const bw = Math.max(36, badgeWidth);
    return `<rect x="${(-bw / 2).toFixed(1)}" y="-9.5" width="${bw}" height="19" rx="9.5" fill="${color}"/>` +
      `<text x="0" y="4.5" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700">${label}</text>`;
  }

  if (icon === 'custom') {
    const clean = sanitizeCustomSvgSnippet(customSvg);
    if (clean) {
      const [vx, vy, vw, vh] = clean.viewBox.split(' ').map(Number);
      const scale = 20 / Math.max(vw || 24, vh || 24);
      const tx = -((vx || 0) + (vw || 24) / 2);
      const ty = -((vy || 0) + (vh || 24) / 2);
      return `<g fill="${color}" stroke="${color}" transform="scale(${scale.toFixed(4)}) translate(${tx.toFixed(2)} ${ty.toFixed(2)})">${clean.inner}</g>`;
    }
    return renderBuiltinIconArtwork('spark', color, dur);
  }

  const builtin: BuiltinMagicIconId = BUILTIN_ICON_IDS.has(icon) ? (icon as BuiltinMagicIconId) : 'film';
  return renderBuiltinIconArtwork(builtin, color, dur);
}

function wrapWithMotion(
  side: 'A' | 'B',
  motion: InlineMagicMotion,
  durStr: string,
  cx: string,
  inner: string,
): string {
  if (motion === 'flip') {
    if (side === 'A') {
      return `<g>` +
        `<animate attributeName="opacity" values="1;1;0;0;1;1" keyTimes="0;0.14;0.19;0.81;0.86;1" dur="${durStr}" repeatCount="indefinite"/>` +
        `<g transform="translate(${cx} 11)"><g>` +
          `<animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -10;0 10;0 0;0 0" keyTimes="0;0.12;0.19;0.80;0.87;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.7 0 0.84 0;0 0 1 1;0.16 1 0.3 1;0.45 0 0.55 1" dur="${durStr}" repeatCount="indefinite"/>` +
          inner +
        `</g></g></g>`;
    }
    return `<g opacity="0">` +
      `<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;0.17;0.22;0.78;0.83;1" dur="${durStr}" repeatCount="indefinite"/>` +
      `<g transform="translate(${cx} 11)"><g>` +
        `<animateTransform attributeName="transform" type="translate" values="0 10;0 10;0 0;0 0;0 -10;0 -10" keyTimes="0;0.16;0.23;0.77;0.84;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.16 1 0.3 1;0.45 0 0.55 1;0.7 0 0.84 0;0.45 0 0.55 1" dur="${durStr}" repeatCount="indefinite"/>` +
        inner +
      `</g></g></g>`;
  }

  if (motion === 'pulse') {
    if (side === 'A') {
      return `<g>` +
        `<animate attributeName="opacity" values="1;1;0;0;1;1" keyTimes="0;0.16;0.24;0.76;0.84;1" dur="${durStr}" repeatCount="indefinite"/>` +
        `<g transform="translate(${cx} 11)">${inner}</g></g>`;
    }
    return `<g opacity="0">` +
      `<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;0.20;0.28;0.72;0.80;1" dur="${durStr}" repeatCount="indefinite"/>` +
      `<g transform="translate(${cx} 11)"><g>` +
        `<animateTransform attributeName="transform" type="scale" values="0.92 0.92;1.06 1.06;0.96 0.96;1.04 1.04;0.92 0.92" dur="${durStr}" repeatCount="indefinite"/>` +
        inner +
      `</g></g></g>`;
  }

  if (motion === 'wiggle') {
    if (side === 'A') {
      return `<g>` +
        `<animate attributeName="opacity" values="1;1;0;0;1;1" keyTimes="0;0.12;0.16;0.82;0.86;1" dur="${durStr}" repeatCount="indefinite"/>` +
        `<g transform="translate(${cx} 11)"><g>` +
          `<animateTransform attributeName="transform" type="scale" values="1 1;1 1;0.35 0.35;0.35 0.35;1.06 1.06;1 1;1 1" keyTimes="0;0.10;0.16;0.82;0.88;0.92;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.7 0 0.84 0;0.45 0 0.55 1;0.16 1 0.3 1;0.45 0 0.55 1;0.45 0 0.55 1" dur="${durStr}" repeatCount="indefinite"/>` +
          inner +
        `</g></g></g>`;
    }
    return `<g opacity="0">` +
      `<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;0.15;0.19;0.79;0.83;1" dur="${durStr}" repeatCount="indefinite"/>` +
      `<g transform="translate(${cx} 11)"><g>` +
        `<animateTransform attributeName="transform" type="rotate" values="0;0;-10;10;-7;6;0;0" keyTimes="0;0.19;0.30;0.42;0.54;0.66;0.78;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.23 1 0.32 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1" dur="${durStr}" repeatCount="indefinite"/>` +
        inner +
      `</g></g></g>`;
  }

  // Default: 'pop' — elastic scale overshoot
  if (side === 'A') {
    return `<g>` +
      `<animate attributeName="opacity" values="1;1;0;0;1;1" keyTimes="0;0.12;0.16;0.82;0.86;1" dur="${durStr}" repeatCount="indefinite"/>` +
      `<g transform="translate(${cx} 11)"><g>` +
        `<animateTransform attributeName="transform" type="scale" values="1 1;1 1;0.3 0.3;0.3 0.3;1.07 1.07;1 1;1 1" keyTimes="0;0.10;0.16;0.82;0.88;0.92;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.7 0 0.84 0;0.45 0 0.55 1;0.16 1 0.3 1;0.45 0 0.55 1;0.45 0 0.55 1" dur="${durStr}" repeatCount="indefinite"/>` +
        inner +
      `</g></g></g>`;
  }
  return `<g opacity="0">` +
    `<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;0.15;0.19;0.79;0.83;1" dur="${durStr}" repeatCount="indefinite"/>` +
    `<g transform="translate(${cx} 11)"><g>` +
      `<animateTransform attributeName="transform" type="scale" values="0.2 0.2;0.2 0.2;1.18 1.18;1 1;1 1;0.2 0.2;0.2 0.2" keyTimes="0;0.15;0.22;0.27;0.77;0.83;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.16 1 0.3 1;0.45 0 0.55 1;0.45 0 0.55 1;0.7 0 0.84 0;0.45 0 0.55 1" dur="${durStr}" repeatCount="indefinite"/>` +
      inner +
    `</g></g></g>`;
}

export function buildInlineMagicSvg(options: InlineMagicBuildOptions): string {
  const icon: InlineMagicIconId =
    options.icon && (BUILTIN_ICON_IDS.has(options.icon) || options.icon === 'emoji' || options.icon === 'badge' || options.icon === 'custom')
      ? options.icon
      : 'film';
  const preset = INLINE_MAGIC_PRESETS.find((p) => p.id === icon);
  const color = options.color && /^#[0-9a-fA-F]{3,8}$/.test(options.color) ? options.color : preset?.defaultColor || '#0f766e';
  const speed: InlineMagicSpeed = options.speed === 'slow' || options.speed === 'fast' ? options.speed : 'normal';
  const motion: InlineMagicMotion = options.motion && VALID_MOTIONS.has(options.motion) ? options.motion : 'pop';
  const dur = SPEED_SECONDS[speed];
  const durStr = `${dur.toFixed(2)}s`;
  const text = options.text.trim().slice(0, 12);
  const alt = (options.alt || '').trim().slice(0, 12);
  const customSvg = options.customSvg || '';

  const badgeWidth = icon === 'badge' ? Math.max(36, measureTextWidthPx(alt || '亮点', 12) + 14) : 0;
  const sideBArtwork = renderSideBContent({ icon, alt, customSvg, color, dur, badgeWidth });

  // Pure standalone inline micro-icon when text is empty
  if (!text) {
    const w = icon === 'badge' ? Math.max(40, badgeWidth + 4) : 24;
    const cx = (w / 2).toFixed(1);
    return `<svg data-interaction-art="" xmlns="http://www.w3.org/2000/svg" width="${w}" height="22" viewBox="0 0 ${w} 22" style="display:inline-block;vertical-align:-5px;overflow:visible;margin:0 2px;visibility:visible;" role="img" aria-label="${escapeXml(alt || preset?.name || '微动图')}"><g transform="translate(${cx} 11) scale(${icon === 'badge' ? '1' : '0.88'})">${sideBArtwork}</g></svg>`;
  }

  const widthA = measureTextWidthPx(text);
  const width = Math.max(36, widthA, badgeWidth);
  const cx = (width / 2).toFixed(1);
  const safeText = escapeXml(text);
  const sideAText = `<text x="0" y="5" text-anchor="middle" fill="currentColor" font-size="14.5" font-weight="600">${safeText}</text>`;

  return `<svg data-interaction-art="" xmlns="http://www.w3.org/2000/svg" width="${width}" height="22" viewBox="0 0 ${width} 22" style="display:inline-block;vertical-align:-5.5px;overflow:visible;margin:0 2px;visibility:visible;" role="img" aria-label="${safeText}">` +
    wrapWithMotion('A', motion, durStr, cx, sideAText) +
    wrapWithMotion('B', motion, durStr, cx, sideBArtwork) +
  `</svg>`;
}

export function formatInlineMagicSyntax(options: InlineMagicBuildOptions): string {
  const icon = options.icon || 'film';
  const attrs: string[] = [`icon=${icon}`];
  const preset = INLINE_MAGIC_PRESETS.find((p) => p.id === icon);
  if ((icon === 'emoji' || icon === 'badge') && options.alt?.trim()) {
    // Strip spaces/braces from alt or quote it safely
    const safeAlt = options.alt.trim().replace(/[{}"]/g, '');
    attrs.push(`alt="${safeAlt}"`);
  }
  if (icon === 'custom' && options.customSvg?.trim()) {
    const clean = sanitizeCustomSvgSnippet(options.customSvg);
    if (clean) {
      const payload = `<svg viewBox="${clean.viewBox}">${clean.inner}</svg>`;
      attrs.push(`svg=${encodeBase64Url(payload)}`);
    }
  }
  if (options.color && options.color !== (preset?.defaultColor || '#0f766e')) {
    attrs.push(`color=${options.color}`);
  }
  if (options.speed && options.speed !== 'normal') {
    attrs.push(`speed=${options.speed}`);
  }
  if (options.motion && options.motion !== 'pop') {
    attrs.push(`motion=${options.motion}`);
  }
  return `::magic[${options.text.trim()}]{${attrs.join(' ')}}`;
}

const INLINE_MAGIC_REGEX = /::magic\[([^\]]*)\]\{([^}]*)\}/g;

function parseInlineAttrs(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrPattern = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(rawAttrs)) !== null) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attrs;
}

/**
 * Expands `::magic[代码成片]{icon=film ...}` tokens in already-sanitized HTML into pure inline SMIL SVG.
 */
export function expandInlineMagicTokens(sanitizedHtml: string, fallbackColor?: string): string {
  if (!sanitizedHtml.includes('::magic[')) return sanitizedHtml;
  return sanitizedHtml.replace(INLINE_MAGIC_REGEX, (_full, rawText: string, rawAttrs: string) => {
    const unescapedAttrs = rawAttrs
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
    const attrs = parseInlineAttrs(unescapedAttrs);
    const icon = (attrs.icon || 'film') as InlineMagicIconId;
    const color = attrs.color || fallbackColor;
    const speed = (attrs.speed || 'normal') as InlineMagicSpeed;
    const motion = (attrs.motion || 'pop') as InlineMagicMotion;
    const alt = attrs.alt || '';
    const customSvg = attrs.svg ? decodeBase64Url(attrs.svg) : '';
    const cleanText = rawText
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
    return buildInlineMagicSvg({ text: cleanText, icon, alt, customSvg, color, speed, motion });
  });
}
