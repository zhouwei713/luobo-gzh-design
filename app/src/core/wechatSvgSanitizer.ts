const ALLOWED_TAGS = new Set([
  'svg',
  'g',
  'defs',
  'clippath',
  'mask',
  'lineargradient',
  'radialgradient',
  'pattern',
  'stop',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'title',
  'animate',
  'animatetransform',
  'animatemotion',
  'set',
  'mpath',
]);

const CANONICAL_TAG_CASE: Record<string, string> = {
  clippath: 'clipPath',
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  pattern: 'pattern',
  animatetransform: 'animateTransform',
  animatemotion: 'animateMotion',
};

const ALLOWED_ATTRS = new Set([
  'id',
  'xmlns',
  'viewbox',
  'width',
  'height',
  'preserveaspectratio',
  'role',
  'aria-label',
  'style',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'dx',
  'dy',
  'x1',
  'y1',
  'x2',
  'y2',
  'fx',
  'fy',
  'points',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'spreadmethod',
  'patternunits',
  'patterncontentunits',
  'patterntransform',
  'clip-path',
  'clip-rule',
  'mask',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'opacity',
  'visibility',
  'transform',
  'font-size',
  'font-weight',
  'font-family',
  'letter-spacing',
  'text-anchor',
  'dominant-baseline',
  'attributename',
  'attributetype',
  'type',
  'from',
  'to',
  'by',
  'values',
  'dur',
  'begin',
  'end',
  'repeatcount',
  'repeatdur',
  'calcmode',
  'keytimes',
  'keysplines',
  'additive',
  'accumulate',
  'path',
  'rotate',
  'href',
]);

const CANONICAL_ATTR_CASE: Record<string, string> = {
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  spreadmethod: 'spreadMethod',
  patternunits: 'patternUnits',
  patterncontentunits: 'patternContentUnits',
  patterntransform: 'patternTransform',
  attributename: 'attributeName',
  attributetype: 'attributeType',
  repeatcount: 'repeatCount',
  repeatdur: 'repeatDur',
  calcmode: 'calcMode',
  keytimes: 'keyTimes',
  keysplines: 'keySplines',
};

const SAFE_STYLE_PROPS = new Set([
  'display',
  'width',
  'height',
  'max-width',
  'margin',
  'vertical-align',
  'overflow',
  'visibility',
  'cursor',
  'opacity',
]);

function escapeAttrValue(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeInlineStyle(rawStyle: string): string {
  const safeDecls: string[] = [];
  for (const part of rawStyle.split(';')) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    if (!SAFE_STYLE_PROPS.has(prop)) continue;
    if (/url\s*\(|expression\s*\(|javascript:|import/i.test(val)) continue;
    if (!/^[a-zA-Z0-9\s.%#(),\-]+$/.test(val)) continue;
    safeDecls.push(`${prop}:${val}`);
  }
  return safeDecls.join(';');
}

function isSafeAttrValue(name: string, value: string): boolean {
  if (/javascript:|vbscript:|data:|expression\s*\(/i.test(value)) return false;
  if (name === 'href') {
    return /^#[\w-]+$/.test(value);
  }
  if (/url\s*\(/i.test(value)) {
    // Only allow internal url(#id) references
    return /^url\(#[\w-]+\)$/i.test(value.trim());
  }
  return true;
}

export interface SanitizedWechatSvg {
  svg: string;
  warnings: string[];
  hasAnimation: boolean;
  hasClickInteraction: boolean;
  sizeBytes: number;
}

/**
 * Extracts and strictly sanitizes an SVG string for WeChat Official Account SMIL compatibility.
 * Strips scripts, styles, foreignObject, external URLs, and unknown tags/attributes.
 */
export function sanitizeWechatSvg(rawInput: string): SanitizedWechatSvg | null {
  const raw = String(rawInput || '').trim();
  if (!raw) return null;

  // Extract <svg ...>...</svg> block from markdown fences or prose
  const match = raw.match(/<svg\b[\s\S]*?<\/svg>/i);
  if (!match) return null;

  const source = match[0].slice(0, 120000);
  const warnings: string[] = [];

  if (/<script\b/i.test(source)) warnings.push('已移除不支持的 <script> 标签');
  if (/<style\b/i.test(source)) warnings.push('已移除公众号不支持的 <style> 标签');
  if (/<foreignObject\b/i.test(source)) warnings.push('已移除公众号不支持的 <foreignObject> 标签');
  if (/\son[a-z]+\s*=/i.test(source)) warnings.push('已移除内联事件属性');

  // Remove disallowed container tags together with their contents
  const stripped = source
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const output: string[] = [];
  let hasRootSvg = false;
  let hasAnimation = false;
  let hasClickInteraction = false;

  const tokenRegex = /<(\/?)([a-zA-Z0-9:-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let tok: RegExpExecArray | null;

  while ((tok = tokenRegex.exec(stripped)) !== null) {
    if (tok[5] !== undefined) {
      // Plain text node (inside <text> / <tspan> / <title>)
      output.push(tok[5]);
      continue;
    }

    const [, closing, rawTag, rawAttrs, selfClosing] = tok;
    const tagLower = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tagLower)) continue;

    const canonicalTag = CANONICAL_TAG_CASE[tagLower] || tagLower;
    if (closing) {
      output.push(`</${canonicalTag}>`);
      continue;
    }

    if (tagLower === 'animate' || tagLower === 'animatetransform' || tagLower === 'animatemotion' || tagLower === 'set') {
      hasAnimation = true;
    }

    const attrMap = new Map<string, string>();
    const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRegex.exec(rawAttrs || '')) !== null) {
      let attrName = attrMatch[1].toLowerCase();
      if (attrName === 'xlink:href') attrName = 'href';
      const attrVal = (attrMatch[2] ?? attrMatch[3] ?? '').trim();
      if (!ALLOWED_ATTRS.has(attrName)) continue;
      if (!isSafeAttrValue(attrName, attrVal)) continue;

      if (attrName === 'style') {
        const cleanStyle = sanitizeInlineStyle(attrVal);
        if (cleanStyle) attrMap.set('style', cleanStyle);
        continue;
      }

      if ((attrName === 'begin' || attrName === 'end') && /\.click\b/i.test(attrVal)) {
        hasClickInteraction = true;
      }

      const canonicalAttr = CANONICAL_ATTR_CASE[attrName] || attrName;
      attrMap.set(canonicalAttr, attrVal);
    }

    if (tagLower === 'svg' && !hasRootSvg) {
      hasRootSvg = true;
      attrMap.set('xmlns', 'http://www.w3.org/2000/svg');
      if (!attrMap.has('viewBox')) {
        attrMap.set('viewBox', '0 0 360 180');
      }
      attrMap.set('width', '100%');
      attrMap.delete('height');
      attrMap.set('style', 'display:block;width:100%;height:auto;visibility:visible;');
      attrMap.set('data-interaction-art', '');
    }

    const attrStr = [...attrMap.entries()]
      .map(([k, v]) => `${k}="${escapeAttrValue(v)}"`)
      .join(' ');
    output.push(`<${canonicalTag}${attrStr ? ' ' + attrStr : ''}${selfClosing ? '/' : ''}>`);
  }

  const svg = output.join('').trim();
  if (!hasRootSvg || !svg.startsWith('<svg') || !svg.endsWith('</svg>')) return null;

  return {
    svg,
    warnings,
    hasAnimation,
    hasClickInteraction,
    sizeBytes: new TextEncoder().encode(svg).length,
  };
}

/**
 * Rewrites all internal `id`, `url(#id)`, `href="#id"`, and SMIL `begin/end="id.click"`
 * with a unique prefix so multiple AI SVGs in the same WeChat article never collide.
 */
export function scopeWechatSvgIds(svg: string, prefix: string): string {
  const ids = new Set<string>();
  svg.replace(/\bid="([\w-]+)"/g, (_m, id: string) => {
    ids.add(id);
    return _m;
  });
  if (!ids.size) return svg;

  let scoped = svg.replace(/\bid="([\w-]+)"/g, (_m, id: string) => `id="${prefix}${id}"`);
  scoped = scoped.replace(/url\(#([\w-]+)\)/g, (m, id: string) => (ids.has(id) ? `url(#${prefix}${id})` : m));
  scoped = scoped.replace(/\bhref="#([\w-]+)"/g, (m, id: string) => (ids.has(id) ? `href="#${prefix}${id}"` : m));
  scoped = scoped.replace(/\b(begin|end)="([^"]*)"/g, (_m, attr: string, val: string) => {
    const nextVal = val.replace(/(^|;\s*)([\w-]+)\./g, (seg, sep: string, id: string) =>
      ids.has(id) ? `${sep}${prefix}${id}.` : seg,
    );
    return `${attr}="${nextVal}"`;
  });
  return scoped;
}
