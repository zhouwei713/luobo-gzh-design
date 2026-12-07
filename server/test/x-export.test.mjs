import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateXArticleExport, generateXThreadExport } from '../../app/src/services/xExportService.ts';

const draft = [
  '# 01 | 发布草稿 | 副标题',
  '',
  '第一段有 **重点**、*斜体*、`item_id` 和[参考][source]。',
  '',
  '## 看结果',
  '',
  '> 引用内容',
  '',
  '- 列表内容',
  '',
  '![示例图][picture]',
  '',
  '~~~md',
  '## 代码里的标题',
  '  keep_indent()',
  '~~~',
  '',
  '[source]: /reference?a=1&b=2',
  '[picture]: /images/result.png',
].join('\n');

test('X Article preview and clipboard preserve the body Markdown structure and references', () => {
  const article = generateXArticleExport(draft, 'https://example.test/editor/');
  assert.equal(article.title, '发布草稿');
  for (const html of [article.bodyPreviewHtml, article.bodyClipboardHtml, article.combinedHtml]) {
    assert.match(html, /<strong>重点<\/strong>/);
    assert.match(html, /<em>斜体<\/em>/);
    assert.match(html, /href="https:\/\/example\.test\/reference\?a=1&amp;b=2"/);
    assert.match(html, /<img\b[^>]*src="https:\/\/example\.test\/images\/result\.png"[^>]*alt="示例图"/);
    assert.match(html, /<h2\b[^>]*>看结果<\/h2>/);
    assert.match(html, /<blockquote\b/);
    assert.match(html, /<ul\b/);
    assert.match(html, /<pre\b[^>]*><code\b[^>]*>## 代码里的标题\n  keep_indent\(\)/);
    assert.equal((html.match(/发布草稿/g) || []).length, html === article.combinedHtml ? 1 : 0);
  }
  assert.deepEqual(article.codeBlocks, [{
    id: 'x-article-code-1', language: 'md', label: 'MD', content: '## 代码里的标题\n  keep_indent()',
  }]);
  assert.match(article.bodyPreviewHtml, /data-copy-code="0">复制代码<\/button>[\s\S]*?<pre>/);
  assert.doesNotMatch(article.combinedHtml, /data-copy-code|复制代码/);
  assert.match(article.combinedText, /重点、斜体、item_id/);
  assert.match(article.combinedText, /\n  keep_indent\(\)/);
  assert.doesNotMatch(article.combinedText, /<strong>|<img\b|\[source\]:/);
});

test('X Article treats tag-like content in the title and code labels as text', () => {
  const article = generateXArticleExport('# <b>原样文字</b>\n\n```<strong>\n<em>代码</em>\n```');
  assert.match(article.combinedHtml, /&lt;b&gt;原样文字/);
  assert.match(article.bodyPreviewHtml, /&lt;STRONG&gt;/);
  assert.match(article.bodyPreviewHtml, /&lt;em&gt;代码&lt;\/em&gt;/);
  assert.doesNotMatch(article.combinedHtml, /<b>原样文字|<strong>|<em>代码/);
});

test('X Article flattens workbench cards and tables into pasteable text while retaining semantic lists', () => {
  const markdown = [
    '# X draft', '',
    '<InfoCard title="提示">', '有 **重点**。', '</InfoCard>', '',
    '<SummaryCard title="小结">', '- 甲', '- 乙', '</SummaryCard>', '',
    '<ScrollCard title="日志">', '```html', '<InfoCard>示例</InfoCard>', '```', '</ScrollCard>', '',
    '| 名称 | 状态 |', '| --- | --- |', '| 卡片 | 可用 |', '',
    '首行', '次行',
  ].join('\n');
  const article = generateXArticleExport(markdown);
  const pasted = article.bodyClipboardHtml;
  assert.match(pasted, /<p><strong>提示<\/strong><\/p>/);
  assert.match(pasted, /<ul>\s*<li>甲<\/li>\s*<li>乙<\/li>/);
  assert.match(pasted, /<pre><code[^>]*>&lt;InfoCard&gt;示例&lt;\/InfoCard&gt;/);
  assert.match(pasted, /<p>卡片 ｜ 可用<\/p>/);
  assert.match(pasted, /首行<br>\n次行/);
  assert.doesNotMatch(pasted, /&lt;(SummaryCard|ScrollCard)|&lt;InfoCard title|<table\b| style=/);
  assert.match(article.bodyPreviewHtml, /<p>卡片 ｜ 可用<\/p>/);
  assert.doesNotMatch(article.bodyPreviewHtml, /&lt;(SummaryCard|ScrollCard)|&lt;InfoCard title|<table\b/);
  assert.match(article.combinedHtml, /<p>卡片 ｜ 可用<\/p>/);
});

test('X Thread continues to generate plain posts', () => {
  const thread = generateXThreadExport('# 发布草稿\n\n**重点**和[资料](https://example.test/)。\n\n![配图](https://example.test/1.png)');
  assert.equal(thread.combinedText, '1/1\n发布草稿 重点和资料。');
});
