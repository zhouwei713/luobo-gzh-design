import { createServer } from 'node:http';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { createApplication } from '../application.mjs';

const root = resolve(import.meta.dirname, '../..');
const out = join(root, 'output/release-scope');
const dir = await mkdtemp(join(tmpdir(), 'gzh-release-ui-'));
let app, server, browser;
const errors = [];
const blockedRequests = [];

try {
  await mkdir(out, { recursive: true });
  server = createServer((request, response) => app.handle(request, response));
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const base = `http://127.0.0.1:${server.address().port}`;
  app = await createApplication({
    dataDir: dir,
    staticDir: join(root, 'app/dist'),
    publicUrl: base,
    config: { NODE_ENV: 'production', ENABLE_PHASE2: '1' },
  });
  const seed = await createApplication({ dataDir: dir, staticDir: dir, publicUrl: base });
  const seedServer = createServer(seed.handle);
  await new Promise(resolveSeed => seedServer.listen(0, '127.0.0.1', resolveSeed));
  const seedBase = `http://127.0.0.1:${seedServer.address().port}`;
  const auth = await (await fetch(seedBase + '/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'scope-admin@example.test', password: 'Scope-test123' }),
  })).json();
  seedServer.closeAllConnections();
  await new Promise(resolveClose => seedServer.close(resolveClose));
  await seed.close();
  await app.db.prepare("UPDATE users SET role='admin' WHERE id=?").bind(auth.user.id).run();
  auth.user.role = 'admin';

  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });

  for (const role of ['guest', 'admin']) {
    const context = await browser.createBrowserContext();
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      await page.setViewport({ width: 1440, height: 1000 });
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => {
        const pathname = new URL(request.url()).pathname;
        if (/^\/api\/(discovery|topics|admin|feishu|user\/presets)(\/|$)/.test(pathname)) {
          blockedRequests.push(request.url());
        }
      });

      await page.goto(base, { waitUntil: 'networkidle0' });
      if (role === 'admin') {
        await page.evaluate(a => {
          localStorage.setItem('auth_token', a.token);
          localStorage.setItem('auth_user', JSON.stringify(a.user));
          localStorage.setItem('dev_identity_role', 'admin');
        }, auth);
        await page.reload({ waitUntil: 'networkidle0' });
      }

      const check = async () => {
        assert.equal(await page.$eval('body', element => element.textContent.includes('配置与诊断')), false);
        assert.equal(await page.$('select[aria-label="云端预设"]'), null);
        for (const path of ['/articles', '/discovery', '/topics']) {
          assert.ok(await page.$(`a[href="${path}"]`), `Missing nav link ${path}`);
        }
        assert.equal(await page.$$eval('.wb-sidebar .wb-tag', tags => tags.filter(tag => tag.textContent === '后续实现').length), 2);
        assert.equal(await page.$('.rf-overview,.rf-articles'), null);
      };

      await check();
      assert.ok(await page.$('.article-save-trigger'), 'My Articles save button should be mounted');
      await page.screenshot({ path: join(out, role + '-desktop.png') });

      await page.goto(base + '/admin', { waitUntil: 'networkidle0' });
      await page.waitForSelector('textarea[aria-label="Markdown 正文"]');
      assert.equal(new URL(page.url()).pathname, '/');
      assert.equal(await page.$eval('body', element => element.textContent.includes('本地环境诊断')), false);

      for (const path of ['/discovery', '/topics', '/topics/old-topic', '/feishu/callback']) {
        await page.goto(base + path, { waitUntil: 'networkidle0' });
        await page.waitForSelector('.wb-planned-status');
        assert.equal(new URL(page.url()).pathname, path);
        await check();
        assert.match(await page.$eval('.wb-planned', element => element.textContent), /后续实现/);
      }

      await page.goto(base + '/articles', { waitUntil: 'networkidle0' });
      await page.waitForSelector('.articles-content');
      assert.equal(await page.$('.wb-planned-status'), null);
      if (role === 'guest') {
        assert.match(await page.$eval('.articles-content', el => el.textContent), /登录，保存你的文章/);
      } else {
        assert.ok(await page.$('#article-search'));
      }

      await page.goto(base + '/login', { waitUntil: 'networkidle0' });
      await page.waitForSelector('#login-email');
      await page.screenshot({ path: join(out, role + '-login.png') });

      await page.goto(base + '/account', { waitUntil: 'networkidle0' });
      if (role === 'guest') {
        await page.waitForSelector('#login-email');
        assert.equal(new URL(page.url()).pathname, '/login');
      } else {
        await page.waitForSelector('#account-current-password');
        assert.equal(new URL(page.url()).pathname, '/account');
        await check();
      }

      await page.setViewport({ width: 390, height: 900 });
      await page.goto(base, { waitUntil: 'networkidle0' });
      await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === '导航')?.click());
      await check();
      await page.screenshot({ path: join(out, role + '-mobile.png') });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    } finally {
      await context.close();
    }
  }

  assert.deepEqual(errors, []);
  assert.deepEqual(blockedRequests, []);
  const report = {
    productionBuild: true,
    accountsAndArticlesOpen: true,
    discoveryTopicsFeishuPresetsAdminClosed: true,
    guestAndAdmin: true,
    desktopAndMobile: true,
    automaticBlockedRequests: 0,
    pageErrors: errors,
    temporaryDatabase: true,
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
