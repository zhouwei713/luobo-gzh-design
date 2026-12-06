import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toWechatCompatibleHtml} from '../../app/src/core/wechatCompat.ts';
import {parseMarkdownToJSON} from '../../app/src/core/parser.ts';
import {interactionMarkdown} from '../../app/src/core/interactionCards.ts';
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
 const sample={kind:'sample',id:60,title:'长卷',cue:'点开试试',summary:'<script>原始示例文字</script>'};
 const [card]=parseMarkdownToJSON(interactionMarkdown(sample));
 assert.equal(card.type,'interaction_card');
 assert.deepEqual(card.content,sample);
 const [invalid]=parseMarkdownToJSON(interactionMarkdown({...sample,id:61}));
 assert.equal(invalid.type,'code_block');
});
