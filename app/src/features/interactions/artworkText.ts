export const TYPEWRITER_KEY = '__typewriter__';

export type ArtworkTextSlot = {
  key: string;
  defaultText: string;
  maxHint: number;
  isTypewriter?: boolean;
};

const SVG_TEXT_RE = /<text\b([^>]*)>([^<]+)<\/text>/g;
const HTML_TEXT_RE = /<(p|button)\b([^>]*class="[^"]*\b(?:normal-after|extra-sheet|action)\b[^"]*"[^>]*)>([^<]+)<\/\1>/g;

function decodeXmlText(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function visualLength(text: string): number {
  let len = 0;
  for (const ch of text) {
    len += ch.charCodeAt(0) > 0x7f ? 2 : 1;
  }
  return len;
}

function scaleFontSize(attrs: string, original: string, replacement: string): string {
  const origLen = visualLength(original);
  const nextLen = visualLength(replacement);
  if (origLen <= 0 || nextLen <= origLen * 1.15) return attrs;
  return attrs.replace(/font-size="(\d+(?:\.\d+)?)"/, (_match, rawSize: string) => {
    const size = Number(rawSize);
    if (!Number.isFinite(size) || size <= 10) return `font-size="${rawSize}"`;
    const scaled = Math.max(10, Math.floor(size * (origLen / nextLen)));
    return `font-size="${scaled}"`;
  });
}

function collectRawTexts(html: string): string[] {
  const list: string[] = [];
  SVG_TEXT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = SVG_TEXT_RE.exec(html)) !== null) {
    const text = decodeXmlText(match[2]).trim();
    if (text) list.push(text);
  }
  HTML_TEXT_RE.lastIndex = 0;
  while ((match = HTML_TEXT_RE.exec(html)) !== null) {
    const text = decodeXmlText(match[3]).trim();
    if (text) list.push(text);
  }
  return list;
}

export function extractArtworkTextSlots(cardId: number, live: string, print: string): ArtworkTextSlot[] {
  const slots: ArtworkTextSlot[] = [];
  const seen = new Set<string>();

  if (cardId === 37) {
    const liveTexts = collectRawTexts(live);
    const charTokens = liveTexts.filter(t => [...t].length === 1);
    const sentence = charTokens.join('');
    if (sentence) {
      slots.push({
        key: TYPEWRITER_KEY,
        defaultText: sentence,
        maxHint: charTokens.length,
        isTypewriter: true,
      });
      seen.add(TYPEWRITER_KEY);
    }
    for (const raw of [...liveTexts, ...collectRawTexts(print)]) {
      if ([...raw].length === 1 || seen.has(raw)) continue;
      seen.add(raw);
      slots.push({ key: raw, defaultText: raw, maxHint: Math.max(2, [...raw].length) });
    }
    return slots;
  }

  for (const raw of [...collectRawTexts(live), ...collectRawTexts(print)]) {
    if (seen.has(raw)) continue;
    seen.add(raw);
    slots.push({ key: raw, defaultText: raw, maxHint: Math.max(2, [...raw].length) });
  }
  return slots;
}

export function applyArtworkTexts(cardId: number, html: string, texts?: Record<string, string>): string {
  if (!texts || !Object.keys(texts).length) return html;

  let result = html;

  if (cardId === 37 && typeof texts[TYPEWRITER_KEY] === 'string' && texts[TYPEWRITER_KEY].trim()) {
    const chars = [...texts[TYPEWRITER_KEY].trim()];
    let charIndex = 0;
    result = result.replace(SVG_TEXT_RE, (full, attrs: string, rawText: string) => {
      const decoded = decodeXmlText(rawText).trim();
      if ([...decoded].length === 1 && charIndex < 13) {
        const nextChar = chars[charIndex++] ?? '';
        return `<text${attrs}>${escapeXmlText(nextChar)}</text>`;
      }
      return full;
    });
  }

  result = result.replace(SVG_TEXT_RE, (full, attrs: string, rawText: string) => {
    const decoded = decodeXmlText(rawText).trim();
    if (!decoded || !Object.prototype.hasOwnProperty.call(texts, decoded)) return full;
    const replacement = texts[decoded];
    if (typeof replacement !== 'string') return full;
    const nextAttrs = scaleFontSize(attrs, decoded, replacement);
    return `<text${nextAttrs}>${escapeXmlText(replacement)}</text>`;
  });

  result = result.replace(HTML_TEXT_RE, (full, tag: string, attrs: string, rawText: string) => {
    const decoded = decodeXmlText(rawText).trim();
    if (!decoded || !Object.prototype.hasOwnProperty.call(texts, decoded)) return full;
    const replacement = texts[decoded];
    if (typeof replacement !== 'string') return full;
    return `<${tag}${attrs}>${escapeXmlText(replacement)}</${tag}>`;
  });

  return result;
}
