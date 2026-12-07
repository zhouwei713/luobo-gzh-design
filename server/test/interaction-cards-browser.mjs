import { createServer } from 'node:http';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { createApplication } from '../application.mjs';

const root = resolve(import.meta.dirname, '../..');
const out = join(root, 'output/interaction-cards');
const dir = await mkdtemp(join(tmpdir(), 'gzh-interaction-'));
let app, server, browser;
const errors = [];
const requests = [];
const warnings = [];

try {
  await mkdir(out, { recursive: true });
  server = createServer((req, res) => app.handle(req, res));
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const base = `http://127.0.0.1:${server.address().port}`;
  app = await createApplication({
    dataDir: dir,
    staticDir: join(root, 'app/dist'),
    publicUrl: base,
    config: { NODE_ENV: 'production' },
  });
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.setViewport({ width: 1440, height: 1000 });
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (request.url().startsWith(base) || request.url().startsWith('data:') || request.url().startsWith('blob:')) {
      void request.continue();
    } else {
      void request.abort();
    }
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', async msg => {
    if (msg.type() === 'warn' || msg.type() === 'warning') {
      const values = await Promise.all(msg.args().map(arg => arg.jsonValue().catch(() => '')));
      warnings.push(JSON.stringify(values));
    }
  });
  page.on('request', request => requests.push(new URL(request.url()).pathname));

  await page.goto(base, { waitUntil: 'networkidle0' });
  const initialJs = [...new Set(requests.filter(path => path.endsWith('.js')))];
  assert.ok(initialJs.length > 0);
  assert.ok(!initialJs.some(path => /InteractionGallery|artwork/.test(path)), 'Interaction gallery and artwork chunks must lazy-load');
  assert.ok(await page.$('[data-action="interaction-cards"]'), 'Interactive cards button should be visible in production');
  assert.equal(await page.$('[data-action="image-export"]'), null, 'Image export remains hidden in production');

  // Place caret near the top of the editor and verify inserting a card keeps caret & scroll position there.
  await page.evaluate(() => {
    const ta = document.querySelector('textarea[aria-label="Markdown 正文"]');
    ta.focus();
    ta.setSelectionRange(120, 120);
    ta.scrollTop = 40;
  });

  // Open gallery, search for card 02, wait for catalog SVG preview to mount, and insert it.
  await page.click('[data-action="interaction-cards"]');
  await page.waitForSelector('dialog[open] #interaction-gallery-title');
  await page.waitForFunction(() => document.querySelectorAll('[data-catalog-option]').length === 60);

  await page.$eval('dialog[open] input[aria-label="搜索互动卡片"]', input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '02');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelectorAll('[data-catalog-option]').length === 1);
  await page.click('dialog[open] [data-catalog-option="2"]');
  await page.waitForSelector('dialog[open] [data-catalog-card-id="2"] [data-interaction-preview] svg');
  await page.waitForSelector('dialog[open] [data-interaction-config] [data-slot-key="轻点纸面，读一条批注"]');
  await page.$eval('dialog[open] [data-interaction-config] [data-slot-key="轻点纸面，读一条批注"]', input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '点这里看核心结论');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(() => (document.querySelector('dialog[open] [data-catalog-card-id="2"] [data-interaction-preview] svg')?.textContent || '').includes('点这里看核心结论'));
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('dialog[open] button')].find(item => item.textContent.trim() === '插入这张卡片');
    if (!button) throw new Error('Missing insert catalog card button');
    button.click();
  });
  await page.waitForSelector('dialog[open]', { hidden: true });
  await page.waitForSelector('#wechat-article-preview [data-catalog-card-id="2"] [data-interaction-preview] svg');
  await page.waitForSelector('#wechat-article-preview [data-catalog-card-id="2"] template[data-interaction-print]');

  const editorAfterFirstInsert = await page.evaluate(() => {
    const ta = document.querySelector('textarea[aria-label="Markdown 正文"]');
    return {
      insertedAt: ta.value.indexOf('wechat-interaction'),
      selectionStart: ta.selectionStart,
      selectionEnd: ta.selectionEnd,
      length: ta.value.length,
      scrollTop: ta.scrollTop,
      maxScroll: ta.scrollHeight - ta.clientHeight,
    };
  });
  assert.ok(editorAfterFirstInsert.insertedAt >= 120 && editorAfterFirstInsert.insertedAt <= 126, 'Card must insert at cursor near top');
  assert.equal(editorAfterFirstInsert.selectionStart, editorAfterFirstInsert.selectionEnd);
  assert.ok(editorAfterFirstInsert.selectionStart < editorAfterFirstInsert.length - 100, 'Caret must stay near inserted card, not jump to bottom');
  assert.ok(editorAfterFirstInsert.scrollTop < editorAfterFirstInsert.maxScroll - 200, 'Editor scrollTop must not jump to bottom');

  // Open gallery again, customize card 01 (reveal) button text and title, verify live preview, and insert.
  await page.click('[data-action="interaction-cards"]');
  await page.waitForSelector('dialog[open] #interaction-gallery-title');
  await page.$eval('dialog[open] [data-interaction-config] input[aria-label="卡片标题"]', input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '我的测试问题');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.$eval('dialog[open] [data-interaction-config] input[aria-label="遮罩按钮文字"]', input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '点我揭晓玩法');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(() => {
    const preview = document.querySelector('dialog[open] [data-interaction-card="reveal"]');
    return Boolean(preview && preview.textContent.includes('我的测试问题') && preview.textContent.includes('点我揭晓玩法'));
  });
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('dialog[open] button')].find(item => item.textContent.trim() === '插入揭晓卡');
    if (!button) throw new Error('Missing insert reveal card button');
    button.click();
  });
  await page.waitForSelector('dialog[open]', { hidden: true });
  await page.waitForSelector('#wechat-article-preview [data-interaction-card="reveal"] svg[data-interaction-art]');

  const previewReady = await page.evaluate(() => {
    const preview = document.querySelector('#wechat-article-preview');
    const revealCard = preview?.querySelector('[data-interaction-card="reveal"]');
    const sampleSvg = preview?.querySelector('[data-catalog-card-id="2"] [data-interaction-preview] svg');
    return {
      text: preview?.textContent || '',
      hasRevealSvg: Boolean(revealCard?.querySelector('svg[data-interaction-art]')),
      revealCustomButton: Boolean(revealCard?.textContent?.includes('点我揭晓玩法')),
      hasSampleSvg: Boolean(sampleSvg),
      sampleCustomText: Boolean(sampleSvg?.textContent?.includes('点这里看核心结论')),
    };
  });
  assert.equal(previewReady.hasRevealSvg, true);
  assert.equal(previewReady.revealCustomButton, true);
  assert.equal(previewReady.hasSampleSvg, true);
  assert.equal(previewReady.sampleCustomText, true);
  assert.equal(previewReady.text.includes('正在加载互动预览'), false);

  // Verify lazy chunks loaded only after opening gallery.
  assert.ok(requests.some(path => /InteractionGallery.*\.js$/.test(path)));
  assert.ok(requests.some(path => /artwork.*\.js$/.test(path)));

  // Mock clipboard and test WeChat copy output.
  await page.evaluate(() => {
    window.__interactionCopy = {};
    document.execCommand = () => false;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        write: async items => {
          const item = items[0];
          window.__interactionCopy = {
            html: await (await item.getType('text/html')).text(),
            text: await (await item.getType('text/plain')).text(),
          };
        },
        writeText: async text => {
          window.__interactionCopy = { text };
        },
      },
    });
  });

  await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent.trim() === '复制到公众号');
    if (!button) throw new Error('Missing copy button');
    button.click();
  });
  await page.waitForFunction(() => Boolean(window.__interactionCopy?.html));
  await page.waitForFunction(() => /复制成功|已复制，请核对内容/.test(document.body.textContent || ''));
  assert.ok(warnings.some(text => text.includes('interaction-trial') && text.includes('互动卡片请在公众号草稿中保存后重新打开')), 'Expected WeChat compatibility console warning for interaction cards');

  const copied = await page.evaluate(() => window.__interactionCopy);
  assert.match(copied.html, /data-interaction-art/);
  assert.match(copied.html, /id="gzh[a-z0-9]+/i);
  assert.equal(copied.html.includes('wGZHCARDn'), false, 'Catalog SMIL IDs must be namespaced');
  assert.equal(copied.html.includes('wemptyn'), false, 'Empty SMIL IDs must be namespaced');
  assert.ok(copied.html.includes('先用一句话交代用途'), 'Catalog fallback summary should survive WeChat export');
  assert.ok(copied.html.includes('点这里看核心结论'), 'Custom catalog SVG text should survive WeChat export');
  assert.ok(copied.html.includes('点我揭晓玩法'), 'Custom reveal button text should survive WeChat export');
  assert.ok(copied.html.includes('我的测试问题'), 'Custom reveal title should survive WeChat export');
  assert.ok(copied.html.includes('答案：告诉模型读者是谁'), 'Reveal fallback answer should survive WeChat export');
  assert.ok(copied.text.includes('渐显与渐隐'));

  // Mobile viewport check for main page and opened gallery dialog.
  await page.setViewport({ width: 390, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, 'Mobile page should not overflow');
  await page.click('[data-action="interaction-cards"]');
  await page.waitForSelector('dialog[open] #interaction-gallery-title');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, 'Mobile dialog should not overflow');
  await page.screenshot({ path: join(out, 'mobile-gallery.png') });
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { hidden: true });

  assert.deepEqual(errors, []);
  const report = {
    productionBuild: true,
    lazyLoadedGalleryAndArtwork: true,
    catalogSearchAndPreview: true,
    revealAndCatalogInserted: true,
    wechatCopyIncludesScopedArt: true,
    mobileNoOverflow: true,
    pageErrors: errors,
    paidRequests: 0,
  };
  await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  if (browser) await browser.close();
  if (server) {
    server.closeAllConnections();
    await new Promise(resolveClose => server.close(resolveClose));
  }
  if (app) await app.close();
  await rm(dir, { recursive: true, force: true });
}
