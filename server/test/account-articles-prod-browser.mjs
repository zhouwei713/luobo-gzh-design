import { createServer } from 'node:http';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { createApplication } from '../application.mjs';

const root = resolve(import.meta.dirname, '../..');
const out = join(root, 'output/account-articles-prod');
const dir = await mkdtemp(join(tmpdir(), 'gzh-phase2a-'));
let app, server, browser;
const errors = [];
const sentMails = [];

try {
  await mkdir(out, { recursive: true });
  server = createServer((req, res) => app.handle(req, res));
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const base = `http://127.0.0.1:${server.address().port}`;
  app = await createApplication({
    dataDir: dir,
    staticDir: join(root, 'app/dist'),
    publicUrl: base,
    config: { NODE_ENV: 'production', MAIL_PROVIDER: 'smtp', MAIL_FROM: 'noreply@example.test' },
    sendMail: async mail => { sentMails.push(mail); },
  });

  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    protocolTimeout: 20000,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.setViewport({ width: 1440, height: 1000 });
  page.on('pageerror', err => errors.push(err.message));

  const fill = async (selector, value) => page.$eval(selector, (el, val) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  const clickText = async (text, selector = 'button') => page.evaluate((t, s) => {
    const btn = [...document.querySelectorAll(s)].find(el => el.textContent.trim() === t);
    if (!btn) throw new Error(`Missing button: ${t}`);
    btn.click();
  }, text, selector);

  // 1. Guest writes a draft on / then clicks 登录 / 注册.
  await page.goto(base, { waitUntil: 'networkidle0' });
  await page.waitForSelector('textarea[aria-label="Markdown 正文"]');
  await fill('textarea[aria-label="Markdown 正文"]', '# 访客测试稿\n\n准备带入账号并保存。');
  await page.waitForFunction(() => document.body.textContent.includes('草稿已保存到本机'));
  await clickText('登录 / 注册');
  await page.waitForSelector('#login-email');

  // 2. Register with 6-digit verification code.
  await clickText('注册');
  await page.waitForSelector('#login-code');
  await fill('#login-email', 'phase2a@example.test');
  await clickText('获取验证码');
  await page.waitForFunction(() => document.body.textContent.includes('验证码已发送'));
  assert.equal(sentMails.length, 1);
  const regCode = /\b(\d{6})\b/.exec(sentMails[0].text)[1];

  await fill('#login-code', regCode);
  await fill('#login-password', 'Phase2a-pass1');
  await fill('#login-confirm', 'Phase2a-pass1');
  await clickText('注册并登录');
  await page.waitForFunction(() => new URL(location.href).pathname === '/');
  await page.waitForFunction(() => document.body.textContent.includes('phase2a'));

  // 3. Recover guest draft and save to 我的文章.
  await page.waitForFunction(() => document.body.textContent.includes('恢复访客草稿'));
  await clickText('恢复访客草稿');
  await page.waitForFunction(() => document.querySelector('textarea[aria-label="Markdown 正文"]').value.includes('访客测试稿'));

  await clickText('保存文章');
  await page.waitForSelector('#saved-article-title');
  await fill('#saved-article-title', '二期首篇云端文章');
  await clickText('保存新文章');
  await page.waitForFunction(() => !document.querySelector('#saved-article-title'));

  // 4. Open /articles, search and rename.
  await page.goto(base + '/articles', { waitUntil: 'networkidle0' });
  await page.waitForSelector('.saved-article');
  assert.match(await page.$eval('.saved-article', el => el.textContent), /二期首篇云端文章/);
  await clickText('重命名');
  await page.waitForSelector('#article-rename');
  await fill('#article-rename', '重命名后的云端文章');
  await clickText('保存标题');
  await page.waitForFunction(() => document.querySelector('.saved-article')?.textContent.includes('重命名后的云端文章'));

  // 5. Open /account and sign out.
  await page.goto(base + '/account', { waitUntil: 'networkidle0' });
  await page.waitForSelector('#account-current-password');
  await page.click('main button[aria-label="退出登录"]');
  await page.waitForFunction(() => new URL(location.href).pathname === '/login');

  // 6. Forgot password flow with 6-digit verification code.
  await clickText('忘记密码？');
  await page.waitForSelector('#login-code');
  await fill('#login-email', 'phase2a@example.test');
  await clickText('获取验证码');
  await page.waitForFunction(() => document.body.textContent.includes('验证码已发送'));
  assert.equal(sentMails.length, 2);
  const resetCode = /\b(\d{6})\b/.exec(sentMails[1].text)[1];

  await fill('#login-code', resetCode);
  await fill('#login-password', 'Phase2a-pass2');
  await fill('#login-confirm', 'Phase2a-pass2');
  await clickText('重置密码');
  await page.waitForFunction(() => document.body.textContent.includes('密码已重置'));

  // 7. Log in with new password and confirm article persists.
  await fill('#login-email', 'phase2a@example.test');
  await fill('#login-password', 'Phase2a-pass2');
  await clickText('登录', 'button.login-submit');
  await page.waitForFunction(() => new URL(location.href).pathname === '/account');
  await page.waitForSelector('.account-profile');
  await page.goto(base + '/articles', { waitUntil: 'networkidle0' });
  await page.waitForSelector('.saved-article');
  assert.match(await page.$eval('.saved-article', el => el.textContent), /重命名后的云端文章/);

  // 8. 390px dark mode check on /login register & reset screens.
  await page.evaluate(() => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    localStorage.setItem('gzh_ui_skin', 'dark');
  });
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(base + '/login', { waitUntil: 'networkidle0' });
  await clickText('注册');
  await page.waitForSelector('#login-code');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
  await page.screenshot({ path: join(out, 'register-mobile-dark.png') });

  assert.deepEqual(errors, []);
  const report = {
    productionBuild: true,
    registerWithEmailCode: true,
    guestDraftRecovered: true,
    articleSavedAndRenamed: true,
    forgotPasswordReset: true,
    newPasswordLoginPersistedArticle: true,
    mobileDarkNoOverflow: true,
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
