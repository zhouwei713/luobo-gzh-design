import MarkdownIt from 'markdown-it';

export interface XThreadPost {
  id: string;
  index: number;
  content: string;
  charCount: number;
}

export interface XThreadExport {
  title: string;
  hook: string;
  posts: XThreadPost[];
  combinedText: string;
}

export interface XArticleExport {
  title: string;
  subtitle: string;
  body: string;
  combinedText: string;
  bodyPreviewHtml: string;
  bodyClipboardHtml: string;
  combinedHtml: string;
  codeBlocks: XArticleCodeBlock[];
}

export interface XArticleCodeBlock {
  id: string;
  language: string;
  label: string;
  content: string;
}

type Section = {
  heading: string;
  content: string;
};

type ArticleToken = ReturnType<MarkdownIt['parse']>[number];
const articleMarkdown = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: false,
  breaks: true,
});

const clipboardMarkdown = new MarkdownIt({ breaks: true });
const clipboardRules = clipboardMarkdown.renderer.rules;
const tableCellSeparator = ' ｜ ';
const cardTagPrefix = /^ {0,3}<\/?(?:SummaryCard|InfoCard|ScrollCard|LongImageCard|CoverCard|TocCard|AuthorCard)(?=[\s/>])/im;
const cardTagLine = /^ {0,3}<(\/?)(SummaryCard|InfoCard|ScrollCard|LongImageCard|CoverCard|TocCard|AuthorCard)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^'">])*)>(.*)$/i;

for (const type of ['table_open', 'table_close', 'thead_open', 'thead_close', 'tbody_open', 'tbody_close']) {
  clipboardRules[type] = () => '';
}
clipboardRules.tr_open = () => '<p>';
clipboardRules.tr_close = () => '</p>\n';
clipboardRules.th_open = (tokens, index) => (tokens[index - 1]?.type === 'tr_open' ? '' : tableCellSeparator) + '<strong>';
clipboardRules.th_close = () => '</strong>';
clipboardRules.td_open = (tokens, index) => tokens[index - 1]?.type === 'tr_open' ? '' : tableCellSeparator;
clipboardRules.td_close = () => '';

type ArticleRenderEnvironment = { previewCodeIndex?: number };

for (const type of ['fence', 'code_block'] as const) {
  const renderCode = clipboardRules[type]!;
  clipboardRules[type] = (tokens, index, options, env: ArticleRenderEnvironment, renderer) => {
    const html = renderCode(tokens, index, options, env, renderer);
    const token = tokens[index];
    if (env.previewCodeIndex === undefined || !token.content.trim()) return html;

    const codeIndex = env.previewCodeIndex++;
    const label = articleMarkdown.utils.escapeHtml(token.info.trim().toUpperCase() || 'TEXT');
    return `<div class="wb-x-article-code">
      <div class="wb-x-article-code-heading">
        <span>${label}</span>
        <button type="button" class="wb-x-export-button" data-copy-code="${codeIndex}">复制代码</button>
      </div>
      ${html}
    </div>\n`;
  };
}

function resolveArticleUrl(url: string, baseUrl?: string): string {
  if (!baseUrl || url.startsWith('#')) return url;
  try {
    return new URL(url, baseUrl).href;
  } catch {
    return url;
  }
}

function stripMarkdown(value: string): string {
  return value
    .replace(/```[\s\S]*?```/g, (block) => {
      const inner = block.replace(/```/g, '').trim();
      return inner ? `\n${inner}\n` : '\n';
    })
    .replace(/!\[[^\]]*]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)]\(([^)]+)\)/g, '$1')
    .replace(/^>\s?/gm, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*+]\s+/gm, '• ')
    .replace(/^\d+\.\s+/gm, '• ')
    .replace(/[*_~`]/g, '')
    .replace(/\|/g, ' ')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function normalizeHeadingLabel(raw: string): string {
  const parts = raw.split('|').map((part) => stripMarkdown(part).trim()).filter(Boolean);
  return parts[1] || parts[0] || '本节';
}

function normalizeTitle(raw: string): string {
  const cleaned = normalizeHeadingLabel(raw)
    .replace(/^0?\d+\s*/, '')
    .replace(/[\\/]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || '未命名内容';
}

function splitSections(markdown: string): Section[] {
  const lines = markdown.split(/\n/);
  const sections: Section[] = [];
  let currentHeading = '';
  let currentContent: string[] = [];

  const pushCurrent = () => {
    const content = stripMarkdown(currentContent.join('\n'));
    if (!content && !currentHeading) return;
    sections.push({
      heading: currentHeading || '正文',
      content,
    });
  };

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      if (currentHeading || currentContent.length > 0) {
        pushCurrent();
      }
      currentHeading = normalizeHeadingLabel(headingMatch[2]);
      currentContent = [];
      continue;
    }

    currentContent.push(line);
  }

  pushCurrent();
  return sections.filter((section) => section.content || section.heading);
}

const sentenceBoundary = /(?<=[。！？!?.])\s+|\n+/;

function toSentences(value: string): string[] {
  return stripMarkdown(value)
    .split(sentenceBoundary)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function shorten(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function buildHook(title: string, sections: Section[]): string {
  const firstSection = sections.find((section) => section.content) || sections[0];
  const firstSentence = firstSection ? toSentences(firstSection.content)[0] : '';
  const normalizedSentence = firstSentence ? shorten(firstSentence, 92) : '';
  if (normalizedSentence && normalizedSentence !== title) {
    return `${title}\n\n${normalizedSentence}`;
  }
  return title;
}

function clampPostContent(value: string, maxChars: number): string[] {
  const sentences = toSentences(value);
  const posts: string[] = [];
  let current = '';

  const flush = () => {
    const normalized = current.trim();
    if (normalized) posts.push(normalized);
    current = '';
  };

  for (const sentence of sentences) {
    const next = current ? `${current} ${sentence}` : sentence;
    if (next.length <= maxChars) {
      current = next;
      continue;
    }

    if (current) {
      flush();
    }

    if (sentence.length <= maxChars) {
      current = sentence;
      continue;
    }

    let remaining = sentence;
    while (remaining.length > maxChars) {
      posts.push(`${remaining.slice(0, maxChars - 1).trimEnd()}…`);
      remaining = remaining.slice(maxChars - 1).trimStart();
    }
    current = remaining;
  }

  flush();
  return posts;
}

function isCodeBlock(token: ArticleToken): boolean {
  return token.type === 'fence' || token.type === 'code_block';
}

function parseArticleMarkdown(markdown: string): ArticleToken[] {
  const tokens = articleMarkdown.parse(markdown, {});
  if (!cardTagPrefix.test(markdown)) return tokens;

  const codeLines = new Set<number>();
  for (const token of tokens) {
    if (!isCodeBlock(token) || !token.map) continue;
    for (let line = token.map[0]; line < token.map[1]; line++) codeLines.add(line);
  }

  const expanded = markdown.split(/\r\n?|\n/).map((line, index) => {
    if (codeLines.has(index)) return line;
    const match = cardTagLine.exec(line);
    if (!match) return line;

    const [, closing, tag, attrs, remainder] = match;
    if (closing) return remainder.trimStart();

    const titleAttr = /\btitle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const nameAttr = tag.toLowerCase() === 'authorcard' ? /\bname\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs) : null;
    const title = (titleAttr?.[1] ?? titleAttr?.[2] ?? nameAttr?.[1] ?? nameAttr?.[2] ?? '').trim();
    const safeTitle = title.replace(/[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/g, '\\$&');
    const body = remainder.replace(new RegExp(`</${tag}>\\s*$`, 'i'), '').trimStart();
    return safeTitle ? `\n**${safeTitle}**\n\n${body}` : `\n${body}`;
  }).join('\n');

  return articleMarkdown.parse(expanded, {});
}

function resolveArticleLinks(tokens: ArticleToken[], baseUrl?: string) {
  if (!baseUrl) return;
  for (const token of tokens) {
    for (const child of token.children ?? []) {
      const attr = child.type === 'image' ? 'src' : child.type === 'link_open' ? 'href' : '';
      if (!attr) continue;
      const url = child.attrGet(attr);
      if (url) child.attrSet(attr, resolveArticleUrl(url, baseUrl));
    }
  }
}

function articleInlineText(tokens: ArticleToken[]): string {
  return tokens.map(token => {
    if (token.type === 'image') return articleInlineText(token.children ?? []);
    if (token.type === 'softbreak' || token.type === 'hardbreak') return '\n';
    if (token.type === 'text' || token.type === 'code_inline' || token.type === 'text_special') return token.content;
    return '';
  }).join('');
}

function extractCodeBlocks(tokens: ArticleToken[]): XArticleCodeBlock[] {
  return tokens.filter(token => isCodeBlock(token) && token.content.trim()).map((token, index) => {
    const language = token.info.trim() || 'text';
    return {
      id: `x-article-code-${index + 1}`,
      language,
      label: language.toUpperCase(),
      content: token.content.replace(/\n$/, ''),
    };
  });
}

export function generateXThreadExport(markdown: string): XThreadExport {
  const sections = splitSections(markdown);
  const title = normalizeTitle(sections[0]?.heading || '未命名内容');
  const hook = buildHook(title, sections);
  const maxChars = 245;
  const posts: XThreadPost[] = [];

  sections.forEach((section) => {
    const heading = normalizeTitle(section.heading);
    const content = section.content.trim();
    if (!content) return;

    const body = content.startsWith(heading)
      ? content
      : `${heading}\n\n${content}`;

    clampPostContent(body, maxChars).forEach((chunk) => {
      posts.push({
        id: `x-thread-${posts.length + 1}`,
        index: posts.length + 1,
        content: chunk,
        charCount: chunk.length,
      });
    });
  });

  if (posts.length === 0) {
    const fallback = stripMarkdown(markdown) || '暂无可导出的内容';
    posts.push({
      id: 'x-thread-1',
      index: 1,
      content: shorten(fallback, maxChars),
      charCount: shorten(fallback, maxChars).length,
    });
  }

  const numberedPosts = posts.map((post, index) => {
    const prefix = `${index + 1}/${posts.length}\n`;
    const nextContent = `${prefix}${post.content}`.trim();
    return {
      ...post,
      index: index + 1,
      content: nextContent,
      charCount: nextContent.length,
    };
  });

  return {
    title,
    hook,
    posts: numberedPosts,
    combinedText: numberedPosts.map((post) => post.content).join('\n\n---\n\n'),
  };
}

export function generateXArticleExport(markdown: string, baseUrl?: string): XArticleExport {
  const tokens = parseArticleMarkdown(markdown);
  const firstHeading = tokens[0]?.type === 'heading_open' && /^h[1-3]$/.test(tokens[0].tag) ? tokens[1] : undefined;
  const title = normalizeTitle(firstHeading?.content || (tokens.length ? '正文' : '未命名内容'));
  const bodyTokens = firstHeading ? tokens.slice(3) : tokens;
  resolveArticleLinks(bodyTokens, baseUrl);
  const codeBlocks = extractCodeBlocks(bodyTokens);
  const lead = bodyTokens.find((token, index) => token.type === 'inline' && bodyTokens[index - 1]?.type === 'paragraph_open');
  const leadText = articleInlineText(lead?.children ?? []).trim();
  const subtitle = shorten(leadText.split(sentenceBoundary)[0] || title, 90);
  const body = bodyTokens.map(token => {
    if (token.type === 'inline') return articleInlineText(token.children ?? []);
    if (isCodeBlock(token)) return token.content.replace(/\n$/, '');
    return '';
  }).filter(text => text.trim()).join('\n\n');
  const bodyClipboardHtml = clipboardMarkdown.renderer.render(bodyTokens, clipboardMarkdown.options, {});
  const bodyPreviewHtml = clipboardMarkdown.renderer.render(bodyTokens, clipboardMarkdown.options, {
    previewCodeIndex: 0,
  });
  const combinedText = [title, subtitle, body].filter(Boolean).join('\n\n');
  const combinedHtml = [
    `<h1>${articleMarkdown.utils.escapeHtml(title)}</h1>`,
    `<p>${articleMarkdown.utils.escapeHtml(subtitle)}</p>`,
    bodyClipboardHtml,
  ].join('\n');

  return {
    title,
    subtitle,
    body,
    combinedText,
    bodyPreviewHtml,
    bodyClipboardHtml,
    combinedHtml,
    codeBlocks,
  };
}
