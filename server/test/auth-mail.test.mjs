import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApplication } from '../application.mjs';
import { createMailer } from '../mail.mjs';

test('mailer sends via Resend API and validates production config', async () => {
  const unconfigured = createMailer({ NODE_ENV: 'production', MAIL_PROVIDER: 'console' });
  assert.equal(unconfigured.isConfigured(), false);
  await assert.rejects(() => unconfigured.send({ to: 'a@b.com', subject: 'hi', text: 'hello' }), /邮件服务未配置/);

  let capturedRequest = null;
  const resend = createMailer(
    {
      NODE_ENV: 'production',
      MAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_test_key',
      MAIL_FROM: '公众号工作台 <noreply@example.test>',
    },
    {
      fetch: async (url, init) => {
        capturedRequest = { url, headers: init.headers, body: JSON.parse(init.body) };
        return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 });
      },
    },
  );
  assert.equal(resend.isConfigured(), true);
  await resend.sendVerificationCode({ to: 'user@example.test', code: '482910', purpose: 'register' });
  assert.equal(capturedRequest.url, 'https://api.resend.com/emails');
  assert.equal(capturedRequest.headers.Authorization, 'Bearer re_test_key');
  assert.deepEqual(capturedRequest.body.to, ['user@example.test']);
  assert.match(capturedRequest.body.subject, /注册验证码/);
  assert.match(capturedRequest.body.text, /482910/);
});

test('mailer completes SMTP handshake, AUTH LOGIN, and UTF-8 DATA payload', async () => {
  const received = { commands: [], data: '' };
  const smtpServer = net.createServer(socket => {
    socket.setEncoding('utf8');
    socket.on('error', () => {});
    let readingData = false;
    let buffer = '';
    socket.write('220 mock.smtp.local ESMTP\r\n');
    socket.on('data', chunk => {
      buffer += chunk;
      if (readingData) {
        const endMarker = buffer.indexOf('\r\n.\r\n');
        if (endMarker !== -1) {
          received.data = buffer.slice(0, endMarker);
          buffer = buffer.slice(endMarker + 5);
          readingData = false;
          socket.write('250 2.0.0 Ok: queued\r\n');
        }
        return;
      }
      let idx;
      while ((idx = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        received.commands.push(line);
        if (line.startsWith('EHLO')) socket.write('250-mock.smtp.local\r\n250 AUTH LOGIN\r\n');
        else if (line === 'AUTH LOGIN') socket.write('334 VXNlcm5hbWU6\r\n');
        else if (line === Buffer.from('smtp-user').toString('base64')) socket.write('334 UGFzc3dvcmQ6\r\n');
        else if (line === Buffer.from('smtp-pass').toString('base64')) socket.write('235 2.7.0 Authentication successful\r\n');
        else if (line.startsWith('MAIL FROM:')) socket.write('250 2.1.0 Ok\r\n');
        else if (line.startsWith('RCPT TO:')) socket.write('250 2.1.5 Ok\r\n');
        else if (line === 'DATA') {
          readingData = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
          if (buffer.includes('\r\n.\r\n')) {
            const endMarker = buffer.indexOf('\r\n.\r\n');
            received.data = buffer.slice(0, endMarker);
            buffer = buffer.slice(endMarker + 5);
            readingData = false;
            socket.write('250 2.0.0 Ok: queued\r\n');
          }
          break;
        } else if (line === 'QUIT') {
          socket.write('221 Bye\r\n');
          socket.end();
        } else {
          socket.write('500 Unknown command\r\n');
        }
      }
    });
  });

  await new Promise(resolve => smtpServer.listen(0, '127.0.0.1', resolve));
  try {
    const port = smtpServer.address().port;
    const mailer = createMailer({
      NODE_ENV: 'production',
      MAIL_PROVIDER: 'smtp',
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(port),
      SMTP_SECURE: '0',
      SMTP_ALLOW_INSECURE_LOCAL: '1',
      SMTP_USER: 'smtp-user',
      SMTP_PASS: 'smtp-pass',
      MAIL_FROM: '工作台 <noreply@example.test>',
    });
    await mailer.sendVerificationCode({ to: 'reader@example.test', code: '901234', purpose: 'reset_password' });
    assert.ok(received.commands.includes('MAIL FROM:<noreply@example.test>'));
    assert.ok(received.commands.includes('RCPT TO:<reader@example.test>'));
    assert.match(received.data, /Subject: =\?UTF-8\?B\?/);
    const bodyBase64 = received.data.split('\r\n\r\n')[1].replace(/\r\n/g, '');
    const decodedBody = Buffer.from(bodyBase64, 'base64').toString('utf8');
    assert.match(decodedBody, /901234/);
    assert.match(decodedBody, /重置登录密码/);
  } finally {
    await new Promise(resolve => smtpServer.close(resolve));
  }
});

test('production registration enforces email codes, cooldowns, attempt limits, and password reset', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gzh-auth-mail-'));
  const sent = [];
  let app, server;
  try {
    app = await createApplication({
      dataDir: dir,
      staticDir: dir,
      publicUrl: 'http://127.0.0.1',
      config: { NODE_ENV: 'production', MAIL_PROVIDER: 'smtp', MAIL_FROM: 'noreply@example.test' },
      sendMail: async mail => { sent.push(mail); },
    });
    server = createServer((req, res) => app.handle(req, res));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const api = async (path, body, token) => {
      const res = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: res.status, data: await res.json() };
    };

    const cfg = await api('/api/auth/config');
    assert.equal(cfg.status, 200);
    assert.deepEqual(cfg.data, { emailVerificationRequired: true, passwordResetEnabled: true, mailConfigured: true });

    // Registration without verification code is rejected in production.
    const noCode = await api('/api/auth/register', { email: 'verify@example.test', password: 'Password123' });
    assert.equal(noCode.status, 400);

    // Send verification code and test 60s cooldown.
    const send1 = await api('/api/auth/send-code', { email: 'verify@example.test', purpose: 'register' });
    assert.equal(send1.status, 200);
    assert.equal(sent.length, 1);
    const code1 = /\b(\d{6})\b/.exec(sent[0].text)[1];

    const sendCool = await api('/api/auth/send-code', { email: 'verify@example.test', purpose: 'register' });
    assert.equal(sendCool.status, 429);

    // 5 wrong attempts invalidate the code.
    for (let i = 0; i < 5; i++) {
      const wrong = await api('/api/auth/register', { email: 'verify@example.test', password: 'Password123', code: '000000' });
      assert.equal(wrong.status, 400);
    }
    const lockedOut = await api('/api/auth/register', { email: 'verify@example.test', password: 'Password123', code: code1 });
    assert.equal(lockedOut.status, 400);

    // Reset created_at in DB to bypass cooldown for re-issue test, request new code, and register.
    await app.db.prepare('UPDATE email_verification_codes SET created_at = created_at - 120 WHERE email = ?').bind('verify@example.test').run();
    const send2 = await api('/api/auth/send-code', { email: 'verify@example.test', purpose: 'register' });
    assert.equal(send2.status, 200);
    const code2 = /\b(\d{6})\b/.exec(sent[1].text)[1];

    const reg = await api('/api/auth/register', { email: 'verify@example.test', password: 'Password123', code: code2 });
    assert.equal(reg.status, 200);
    assert.ok(reg.data.token);

    // Code cannot be replayed.
    const replay = await api('/api/auth/register', { email: 'verify@example.test', password: 'Password123', code: code2 });
    assert.equal(replay.status, 409);

    // Forgot password for unknown email returns 200 without sending email.
    const unknownReset = await api('/api/auth/send-code', { email: 'nobody@example.test', purpose: 'reset_password' });
    assert.equal(unknownReset.status, 200);
    assert.equal(sent.length, 2);

    // Forgot password for registered user sends code, resets password, and revokes old session.
    const sendReset = await api('/api/auth/send-code', { email: 'verify@example.test', purpose: 'reset_password' });
    assert.equal(sendReset.status, 200);
    assert.equal(sent.length, 3);
    const resetCode = /\b(\d{6})\b/.exec(sent[2].text)[1];

    const resetRes = await api('/api/auth/reset-password', {
      email: 'verify@example.test',
      code: resetCode,
      newPassword: 'NewPassword456',
    });
    assert.equal(resetRes.status, 200);

    // Old session token is revoked.
    assert.equal((await api('/api/user/info', null, reg.data.token)).status, 401);
    // Old password fails, new password succeeds.
    assert.equal((await api('/api/auth/login', { email: 'verify@example.test', password: 'Password123' })).status, 401);
    const loginNew = await api('/api/auth/login', { email: 'verify@example.test', password: 'NewPassword456' });
    assert.equal(loginNew.status, 200);

    // Articles API works in production for authenticated user.
    const saved = await api('/api/articles', { title: '生产首篇', markdown: '# Hello' }, loginNew.data.token);
    assert.equal(saved.status, 201);
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    if (app) await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
