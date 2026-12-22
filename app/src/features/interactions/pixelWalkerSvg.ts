import type { CustomSvgSpeed } from '../../core/interactionCards';

const SPEED_DUR: Record<CustomSvgSpeed, number> = {
  slow: 7.5,
  normal: 5.5,
  fast: 3.8,
};

/**
 * 16x22 pixel-art character palette:
 * K = outline/hair (#18181b), H = hair highlight (#334155),
 * S = skin (#f6b88f), D = skin shadow (#e2976b),
 * G = glasses frame (#1d4ed8), W = white eye/shirt-logo/shoe (#ffffff),
 * E = pupil (#0f172a), T = t-shirt (#1e293b), P = shorts (#64748b),
 * A = accent sneaker stripe (uses user accentColor).
 */
const HEAD_TORSO_GRID = [
  '....KKKKKKKK....',
  '...KKHKKKKHKK...',
  '..KKKKKKKKKKKK..',
  '..KKKSSSSSSKKK..',
  '..KKGGGGGGGGKK..',
  '.KSGWWGGWWGGSK..',
  '.KSGWEGGWEGGSK..',
  '..KGGGGGGGGGK...',
  '...KSSDDDDSSK...',
  '....KKSSSSKK....',
  '.....KTTTTK.....',
  '...KKTTTTTTKK...',
  '..KTTTTTTTTTTK..',
  '..KTTTWTTWTTTK..',
  '..KTTTTWWTTTTK..',
  '..KTTTTTTTTTTK..',
  '...KKPPPPPPKK...',
  '....KPPPPPPK....',
];

const LEGS_FRAME_A = [
  '....KPP..PPK....',
  '....KSS..SSK....',
  '...KWWK..KWWK...',
  '...KKKK..KKKK...',
];

const LEGS_FRAME_B = [
  '...KPP....PPK...',
  '...KSS....SSK...',
  '..KWWK....KWWK..',
  '..KKKK....KKKK..',
];

function renderPixelGrid(rows: string[], yOffset: number, pixelSize: number, accentColor: string): string {
  const palette: Record<string, string> = {
    K: '#18181b',
    H: '#334155',
    S: '#f6b88f',
    D: '#e2976b',
    G: '#1d4ed8',
    W: '#ffffff',
    E: '#0f172a',
    T: '#1e293b',
    P: '#64748b',
    A: accentColor,
  };
  const rects: string[] = [];
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    let c = 0;
    while (c < row.length) {
      const ch = row[c];
      const fill = palette[ch];
      if (!fill) {
        c += 1;
        continue;
      }
      let span = 1;
      while (c + span < row.length && row[c + span] === ch) span += 1;
      rects.push(
        `<rect x="${c * pixelSize}" y="${(yOffset + r) * pixelSize}" width="${span * pixelSize}" height="${pixelSize}" fill="${fill}"/>`,
      );
      c += span;
    }
  }
  return rects.join('');
}

interface DotPoint {
  x: number;
  y: number;
  highlight: boolean;
}

/**
 * Samples any Chinese/English string on an offscreen canvas into crisp LED dot-matrix coordinates.
 */
function sampleTextToDots(
  text: string,
  highlightText: string,
  cols: number,
  rows: number,
): DotPoint[] {
  if (typeof document === 'undefined') return [];
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  const fullText = (text.trim() + (highlightText.trim() ? ` ${highlightText.trim()}` : '')).slice(0, 18) || '萝卜AI笔记';
  const prefixText = text.trim();

  ctx.clearRect(0, 0, cols, rows);
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'middle';

  // Auto-fit font size so the full phrase fits comfortably in the LED matrix
  let fontSize = Math.floor(rows * 0.84);
  const fontFamily = '"Microsoft YaHei UI", "PingFang SC", "SimHei", sans-serif';
  ctx.font = `700 ${fontSize}px ${fontFamily}`;
  let measured = ctx.measureText(fullText).width;
  while (measured > cols - 4 && fontSize > 11) {
    fontSize -= 1;
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    measured = ctx.measureText(fullText).width;
  }

  const startX = Math.max(2, Math.floor((cols - measured) / 2));
  const prefixWidth = prefixText ? ctx.measureText(prefixText).width : 0;
  const splitX = highlightText.trim() ? startX + prefixWidth + 2 : cols + 10;

  ctx.fillText(fullText, startX, Math.round(rows * 0.54));

  const img = ctx.getImageData(0, 0, cols, rows).data;
  const dots: DotPoint[] = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const alpha = img[(y * cols + x) * 4 + 3];
      if (alpha >= 115) {
        dots.push({ x, y, highlight: x >= splitX });
      }
    }
  }
  return dots;
}

/**
 * Generates a museum-grade pure inline WeChat SMIL SVG:
 * A pixel-art character with glasses & sneakers walks left-to-right across a glowing LED dot-matrix board,
 * progressively revealing the user's custom text (with a subtle mirror reflection below).
 */
export function buildPixelWalkerBannerSvg(options: {
  title: string;
  highlight?: string;
  accentColor?: string;
  bgColor?: string;
  speed?: CustomSvgSpeed;
  uid: string;
}): string {
  const accent = options.accentColor || '#0f766e';
  const bg = options.bgColor || '#ffffff';
  const dur = SPEED_DUR[options.speed || 'normal'];
  const durStr = `${dur.toFixed(2)}s`;
  const stepDur = '0.36s';
  const uid = options.uid.replace(/[^a-zA-Z0-9]/g, '') || 'pw';

  const boardX = 86;
  const boardY = 34;
  const cols = 128;
  const rows = 20;
  const pitch = 4.5; // 128 * 4.5 = 576px wide, 20 * 4.5 = 90px tall
  const boardW = cols * pitch;
  const boardH = rows * pitch;

  const dots = sampleTextToDots(options.title, options.highlight || '', cols, rows);

  // Build main LED dots & mirror reflection dots as compact <path> (far smaller than 1000 <circle> elements!)
  const darkPaths: string[] = [];
  const accentPaths: string[] = [];
  const reflDarkPaths: string[] = [];
  const reflAccentPaths: string[] = [];
  const r = 1.45;
  const reflBaseY = boardY + boardH + 8;

  for (const pt of dots) {
    const cx = (boardX + pt.x * pitch + pitch / 2).toFixed(1);
    const cy = (boardY + pt.y * pitch + pitch / 2).toFixed(1);
    const seg = `M${cx} ${cy}m-${r},0a${r},${r} 0 1,0 ${(r * 2).toFixed(2)},0a${r},${r} 0 1,0 -${(r * 2).toFixed(2)},0`;
    if (pt.highlight) accentPaths.push(seg);
    else darkPaths.push(seg);

    // Mirror reflection (top 55% of flipped rows, compressed vertically)
    const mirrorRow = rows - 1 - pt.y;
    if (mirrorRow < 12) {
      const ry = (reflBaseY + mirrorRow * (pitch * 0.62)).toFixed(1);
      const rSeg = `M${cx} ${ry}m-${r},0a${r},${r} 0 1,0 ${(r * 2).toFixed(2)},0a${r},${r} 0 1,0 -${(r * 2).toFixed(2)},0`;
      if (pt.highlight) reflAccentPaths.push(rSeg);
      else reflDarkPaths.push(rSeg);
    }
  }

  const pixelSize = 4.4; // 16*4.4 = 70.4w, 22*4.4 = 96.8h
  const headTorso = renderPixelGrid(HEAD_TORSO_GRID, 0, pixelSize, accent);
  const legsA = renderPixelGrid(LEGS_FRAME_A, 18, pixelSize, accent);
  const legsB = renderPixelGrid(LEGS_FRAME_B, 18, pixelSize, accent);

  const clipId = `${uid}reveal`;
  const patId = `${uid}grid`;
  const reflGradId = `${uid}fade`;
  const reflMaskId = `${uid}mask`;

  // Walk choreography:
  // 0~10%: stand at left; 10~62%: walk left -> right revealing LED text behind; 62~86%: hold full reveal; 86~100%: fade & loop
  return `<svg data-interaction-art="" xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 720 184" style="display:block;width:100%;height:auto;visibility:visible;" role="img" aria-label="${(options.title + ' ' + (options.highlight || '')).trim()}">` +
    `<defs>` +
      `<pattern id="${patId}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse">` +
        `<circle cx="${(pitch / 2).toFixed(2)}" cy="${(pitch / 2).toFixed(2)}" r="1.15" fill="#94a3b8" fill-opacity="0.22"/>` +
      `</pattern>` +
      `<linearGradient id="${reflGradId}" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/>` +
        `<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>` +
      `</linearGradient>` +
      `<mask id="${reflMaskId}">` +
        `<rect x="${boardX}" y="${reflBaseY - 4}" width="${boardW}" height="48" fill="url(#${reflGradId})"/>` +
      `</mask>` +
      `<clipPath id="${clipId}">` +
        `<rect x="${boardX}" y="${boardY - 4}" width="0" height="${boardH + 62}">` +
          `<animate attributeName="width" values="0;0;${boardW};${boardW};0" keyTimes="0;0.10;0.62;0.90;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.35 0 0.25 1;0.45 0 0.55 1;0.45 0 0.55 1" dur="${durStr}" repeatCount="indefinite"/>` +
        `</rect>` +
      `</clipPath>` +
    `</defs>` +
    // Clean stage background
    `<rect width="720" height="184" rx="14" fill="${bg}"/>` +
    // Subtle LED matrix grid background
    `<rect x="${boardX}" y="${boardY}" width="${boardW}" height="${boardH}" fill="url(#${patId})"/>` +
    // Horizon reflection divider line
    `<line x1="${boardX}" y1="${boardY + boardH + 4}" x2="${boardX + boardW}" y2="${boardY + boardH + 4}" stroke="#cbd5e1" stroke-width="1" stroke-opacity="0.65"/>` +
    // Progressively revealed LED dot-matrix text + reflection
    `<g clip-path="url(#${clipId})">` +
      (darkPaths.length ? `<path d="${darkPaths.join('')}" fill="#334155"/>` : '') +
      (accentPaths.length ? `<path d="${accentPaths.join('')}" fill="${accent}"/>` : '') +
      `<g mask="url(#${reflMaskId})">` +
        (reflDarkPaths.length ? `<path d="${reflDarkPaths.join('')}" fill="#475569"/>` : '') +
        (reflAccentPaths.length ? `<path d="${reflAccentPaths.join('')}" fill="${accent}"/>` : '') +
      `</g>` +
    `</g>` +
    // Pixel character walking smoothly left -> right
    `<g>` +
      `<animateTransform attributeName="transform" type="translate" values="14 36;14 36;642 36;642 36;14 36" keyTimes="0;0.10;0.62;0.90;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.35 0 0.25 1;0.45 0 0.55 1;0.45 0 0.55 1" dur="${durStr}" repeatCount="indefinite"/>` +
      // Ground shadow
      `<ellipse cx="35" cy="99" rx="22" ry="4" fill="#0f172a" fill-opacity="0.16"/>` +
      // Vertical walking bob
      `<g>` +
        `<animateTransform attributeName="transform" type="translate" values="0 0;0 -2.6;0 0" dur="${stepDur}" repeatCount="indefinite"/>` +
        headTorso +
        // Alternating leg frames
        `<g>` +
          `<animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;0.49;0.50;0.99;1" dur="${stepDur}" repeatCount="indefinite"/>` +
          legsA +
        `</g>` +
        `<g opacity="0">` +
          `<animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;0.49;0.50;0.99;1" dur="${stepDur}" repeatCount="indefinite"/>` +
          legsB +
        `</g>` +
      `</g>` +
    `</g>` +
  `</svg>`;
}
