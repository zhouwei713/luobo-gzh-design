import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toWechatCompatibleHtml,validateWechatHtml} from '../../app/src/core/wechatCompat.ts';
import {parseMarkdownToJSON} from '../../app/src/core/parser.ts';
import {interactionMarkdown} from '../../app/src/core/interactionCards.ts';
import {TYPEWRITER_KEY,applyArtworkTexts,extractArtworkTextSlots} from '../../app/src/features/interactions/artworkText.ts';
test('preformatted HTML keeps blank lines between inline code spans',()=>{
 const html=toWechatCompatibleHtml('<pre><code><span>first</span>\n\n<span>  second</span>\n</code></pre>');
 assert.equal(html.replace(/<[^>]*>/g,''),'first\n\n  second\n');
});
test('Markdown references retain their destination when rendered',()=>{
 const paragraph=parseMarkdownToJSON('[参考链接](https://example.com/reference?a=1&b=2)').find(c=>c.type==='paragraph');
 assert.match(paragraph.content,/href="https:\/\/example.com\/reference\?a=1&amp;b=2"/);
});
test('interactive card fences preserve plain text and require safe comparison images',()=>{
 const reveal={kind:'reveal',title:'点开后显示什么？',answer:'<script>是一段普通文字</script>'};
 const compare={kind:'compare',title:'同位对照',before:'线稿',after:'彩稿',imageA:'https://example.com/a.png',imageB:'https://example.com/b.png'};
 const article=parseMarkdownToJSON(`${interactionMarkdown(reveal)}\n\n${interactionMarkdown(compare)}`);
 assert.deepEqual(article.map(block=>block.type),['interaction_card','interaction_card']);
 assert.deepEqual(article.map(block=>block.content),[reveal,compare]);
 const invalid=parseMarkdownToJSON(interactionMarkdown({...compare,imageB:'javascript:alert(1)'}));
 assert.equal(invalid[0].type,'code_block');
});
test('catalog fences accept built-in artwork IDs and treat custom text as data',()=>{
 const sample={kind:'sample',id:60,title:'长卷',cue:'点开试试',summary:'<script>原始示例文字</script>',texts:{'揭开封皮':'打开看看'}};
 const [card]=parseMarkdownToJSON(interactionMarkdown(sample));
 assert.equal(card.type,'interaction_card');
 assert.deepEqual(card.content,sample);
 const [invalid]=parseMarkdownToJSON(interactionMarkdown({...sample,id:61}));
 assert.equal(invalid.type,'code_block');
});
test('editable reveal and compare cards support custom button and tab labels',()=>{
 const reveal={kind:'reveal',title:'标题',answer:'内容',buttonText:'点击展开',answerLabel:'解析'};
 const compare={kind:'compare',title:'对比',before:'旧版',after:'新版',tabA:'原图',tabB:'改后'};
 const parsed=parseMarkdownToJSON(`${interactionMarkdown(reveal)}\n\n${interactionMarkdown(compare)}`);
 assert.deepEqual(parsed.map(b=>b.content),[reveal,compare]);
 const defaultsOnly=interactionMarkdown({kind:'reveal',title:'题',answer:'答',buttonText:'点开看答案',answerLabel:'答案'});
 assert.equal(defaultsOnly.includes('buttonText'),false);
 assert.equal(defaultsOnly.includes('answerLabel'),false);
});
test('artworkText extracts slots, applies safe replacements, scales long text, and handles card 37',()=>{
 const sampleHtml='<svg><text x="10" y="20" font-size="18">轻点纸面，读一条批注</text></svg><p class="normal-after">交稿标记 · 互动样张</p>';
 const slots=extractArtworkTextSlots(4,sampleHtml,sampleHtml);
 assert.deepEqual(slots.map(s=>s.key),['轻点纸面，读一条批注','交稿标记 · 互动样张']);
 const replaced=applyArtworkTexts(4,sampleHtml,{
  '轻点纸面，读一条批注':'<script>这是一个比原来长很多很多的新提示语</script>',
  '交稿标记 · 互动样张':'审校完成',
 });
 assert.equal(replaced.includes('<script>'),false);
 assert.ok(replaced.includes('&lt;script&gt;'));
 assert.ok(replaced.includes('审校完成'));
 assert.match(replaced,/font-size="1\d"/);

 const card37Html='<svg><text>把</text><text>提</text><text>示</text><text>词</text><text>写</text><text>给</text><text>一</text><text>个</text><text>具</text><text>体</text><text>的</text><text>人</text><text>。</text><text>轻点重播</text></svg>';
 const slots37=extractArtworkTextSlots(37,card37Html,card37Html);
 assert.equal(slots37[0].key,TYPEWRITER_KEY);
 assert.equal(slots37[0].defaultText,'把提示词写给一个具体的人。');
 const replaced37=applyArtworkTexts(37,card37Html,{[TYPEWRITER_KEY]:'写给具体读者','轻点重播':'重新播放'});
 assert.ok(replaced37.includes('<text>写</text><text>给</text><text>具</text><text>体</text><text>读</text><text>者</text><text></text>'));
 assert.ok(replaced37.includes('重新播放'));
});
test('ScrollCard renders Plain Text fences as paragraphs without nested code or section',()=>{
 const [card]=parseMarkdownToJSON('<ScrollCard title="45 秒完整提示词" height="360">\n```Plain Text\n【画幅】<tag>第一行</tag>\n第二行\n\n【参考绑定】第二段\n```\n</ScrollCard>');
 assert.equal(card.type,'scroll_card');
 assert.doesNotMatch(card.content,/<(?:code|pre|section)\b/);
 assert.match(card.content,/<p style="[^"]*margin:\s*0 0 12px[^"]*">【画幅】&lt;tag&gt;第一行&lt;\/tag&gt;<br\s*\/?>第二行<\/p>/);
 assert.match(card.content,/<p style="[^"]*margin:\s*0[^"]*">【参考绑定】第二段<\/p>/);
 const compatible=toWechatCompatibleHtml(`<section style="max-height:360px;overflow-y:auto">${card.content}</section>`);
 const errors=validateWechatHtml(compatible).filter(issue=>issue.level==='error');
 assert.deepEqual(errors,[]);
});
test('ScrollCard handles missing blank lines, case, full-width/unquoted attrs, trailing text, and prompt fences',()=>{
 const noBlank=parseMarkdownToJSON('上一行正文\n<ScrollCard title="提示词" height="360">\n内容\n</ScrollCard>');
 assert.deepEqual(noBlank.map(b=>b.type),['paragraph','scroll_card']);
 const [lower]=parseMarkdownToJSON('<scrollcard height=360 title=“测试标题”>\n```prompt\n第一段\n\n第二段\n```\n</scrollcard> 补充说明');
 const withTrailing=parseMarkdownToJSON('<scrollcard height=360 title=“测试标题”>\n```prompt\n第一段\n\n第二段\n```\n</scrollcard> 补充说明');
 assert.equal(lower.type,'scroll_card');
 assert.equal(lower.metadata.height,360);
 assert.equal(lower.metadata.title,'测试标题');
 assert.doesNotMatch(lower.content,/<(?:code|section)\b/);
 assert.deepEqual(withTrailing.map(b=>b.type),['scroll_card','paragraph']);
 assert.equal(withTrailing[1].content,'补充说明');
});
