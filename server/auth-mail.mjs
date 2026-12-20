import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { hashPassword, normalizeEmail, validatePasswordStrength } from './dist/backend.mjs';
import { createMailer } from './mail.mjs';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_PATTERN = /^\d{6}$/;
const CODE_TTL_SECONDS = 600;
const COOLDOWN_SECONDS = 60;
const DAILY_EMAIL_LIMIT = 10;
const MAX_VERIFY_ATTEMPTS = 5;

function json(value, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
}

function hashCode(email, purpose, code, salt) {
  return createHash('sha256').update(`${salt}\0${purpose}\0${email}\0${code}`).digest('hex');
}

function verifyCodeHash(expectedHex, actualHex) {
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = Buffer.from(actualHex, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function createAuthMail(db, env, config = {}, options = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS email_verification_codes (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS email_codes_lookup ON email_verification_codes(email, purpose, created_at DESC);`);

  const mailer = createMailer(config, options);
  const emailVerificationRequired = config.NODE_ENV === 'production'
    || config.REQUIRE_EMAIL_VERIFICATION === '1'
    || Boolean(String(config.MAIL_PROVIDER || '').trim());

  const consumeValidCode = async (email, purpose, code) => {
    const now = Math.floor(Date.now() / 1000);
    const row = await db.prepare(
      'SELECT id, code_hash, salt, expires_at, attempts, used_at FROM email_verification_codes WHERE email = ? AND purpose = ? AND used_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1',
    ).bind(email, purpose, now).first();

    if (!row) return { ok: false, error: '验证码不存在或已过期，请重新获取' };
    if (row.attempts >= MAX_VERIFY_ATTEMPTS) {
      await db.prepare('UPDATE email_verification_codes SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(now, row.id).run();
      return { ok: false, error: '验证码错误次数过多，请重新获取' };
    }

    const actualHash = hashCode(email, purpose, code, row.salt);
    if (!verifyCodeHash(row.code_hash, actualHash)) {
      const nextAttempts = row.attempts + 1;
      await db.prepare(
        'UPDATE email_verification_codes SET attempts = attempts + 1, used_at = CASE WHEN attempts + 1 >= ? THEN ? ELSE used_at END WHERE id = ?',
      ).bind(MAX_VERIFY_ATTEMPTS, now, row.id).run();
      return {
        ok: false,
        error: nextAttempts >= MAX_VERIFY_ATTEMPTS ? '验证码错误次数过多，请重新获取' : '验证码不正确，请核对后重试',
      };
    }

    const result = await db.prepare(
      'UPDATE email_verification_codes SET used_at = ? WHERE id = ? AND used_at IS NULL',
    ).bind(now, row.id).run();
    if (result.meta.changes !== 1) return { ok: false, error: '验证码已失效，请重新获取' };
    return { ok: true };
  };

  return {
    emailVerificationRequired,
    async fetch(request, forward) {
      const url = new URL(request.url);
      const path = url.pathname;
      const method = request.method;

      if (path === '/api/auth/config' && method === 'GET') {
        return json({
          emailVerificationRequired,
          passwordResetEnabled: true,
          mailConfigured: mailer.isConfigured(),
        });
      }

      if (path === '/api/auth/send-code' && method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const email = normalizeEmail(String(body?.email || ''));
        const purpose = String(body?.purpose || '');

        if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
          return json({ error: '请输入有效的邮箱地址' }, 400);
        }
        if (purpose !== 'register' && purpose !== 'reset_password') {
          return json({ error: '验证码用途无效' }, 400);
        }
        if (!mailer.isConfigured()) {
          return json({ error: '邮件服务未配置，请联系管理员配置发信参数' }, 503);
        }

        const now = Math.floor(Date.now() / 1000);
        await db.prepare('DELETE FROM email_verification_codes WHERE created_at < ?').bind(now - 86400).run();

        const recent = await db.prepare(
          'SELECT created_at FROM email_verification_codes WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1',
        ).bind(email, purpose).first();
        if (recent && now - recent.created_at < COOLDOWN_SECONDS) {
          const retryAfter = COOLDOWN_SECONDS - (now - recent.created_at);
          return json({ error: `发送过于频繁，请 ${retryAfter} 秒后重试`, retryAfter }, 429);
        }

        const dailyCount = await db.prepare(
          'SELECT count(*) AS total FROM email_verification_codes WHERE email = ? AND created_at >= ?',
        ).bind(email, now - 86400).first();
        if ((dailyCount?.total || 0) >= DAILY_EMAIL_LIMIT) {
          return json({ error: '该邮箱今日验证码请求已达上限，请明天再试' }, 429);
        }

        const existingUser = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        if (purpose === 'register' && existingUser) {
          return json({ error: '该邮箱已被注册，请直接登录或找回密码' }, 409);
        }
        if (purpose === 'reset_password' && !existingUser) {
          return json({
            success: true,
            cooldownSeconds: COOLDOWN_SECONDS,
            expiresMinutes: Math.round(CODE_TTL_SECONDS / 60),
            message: '如果该邮箱已注册，验证码已发送，请查收邮件',
          });
        }

        const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
        const salt = randomBytes(16).toString('hex');
        const id = randomBytes(16).toString('hex');
        const codeHash = hashCode(email, purpose, code, salt);

        await db.prepare(
          'UPDATE email_verification_codes SET used_at = ? WHERE email = ? AND purpose = ? AND used_at IS NULL',
        ).bind(now, email, purpose).run();

        await db.prepare(
          'INSERT INTO email_verification_codes (id, email, purpose, code_hash, salt, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).bind(id, email, purpose, codeHash, salt, now + CODE_TTL_SECONDS, now).run();

        try {
          await mailer.sendVerificationCode({
            to: email,
            code,
            purpose,
            expiresMinutes: Math.round(CODE_TTL_SECONDS / 60),
          });
        } catch (error) {
          await db.prepare('DELETE FROM email_verification_codes WHERE id = ?').bind(id).run();
          console.error('[auth-mail] send failed:', error instanceof Error ? error.message : 'unknown error');
          return json({ error: '验证码发送失败，请稍后重试' }, 503);
        }

        return json({
          success: true,
          cooldownSeconds: COOLDOWN_SECONDS,
          expiresMinutes: Math.round(CODE_TTL_SECONDS / 60),
        });
      }

      if (path === '/api/auth/register' && method === 'POST' && emailVerificationRequired) {
        const body = await request.json().catch(() => ({}));
        const email = normalizeEmail(String(body?.email || ''));
        const password = body?.password;
        const code = String(body?.code || '').trim();

        if (!email || email.length > 254 || !EMAIL_PATTERN.test(email) || typeof password !== 'string') {
          return json({ error: '邮箱或密码无效' }, 400);
        }
        const passwordError = validatePasswordStrength(password);
        if (passwordError) return json({ error: passwordError }, 400);
        if (!CODE_PATTERN.test(code)) return json({ error: '请输入 6 位数字验证码' }, 400);

        const existingUser = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        if (existingUser) return json({ error: '该邮箱已被注册' }, 409);

        const verified = await consumeValidCode(email, 'register', code);
        if (!verified.ok) return json({ error: verified.error }, 400);

        const headers = new Headers(request.headers);
        headers.delete('content-length');
        headers.set('content-type', 'application/json');
        return forward(new Request(request.url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ email, password }),
        }));
      }

      if (path === '/api/auth/reset-password' && method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const email = normalizeEmail(String(body?.email || ''));
        const code = String(body?.code || '').trim();
        const newPassword = body?.newPassword;

        if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
          return json({ error: '请输入有效的邮箱地址' }, 400);
        }
        if (!CODE_PATTERN.test(code)) {
          return json({ error: '请输入 6 位数字验证码' }, 400);
        }
        if (typeof newPassword !== 'string') {
          return json({ error: '请输入新密码' }, 400);
        }
        const passwordError = validatePasswordStrength(newPassword);
        if (passwordError) return json({ error: passwordError }, 400);

        const verified = await consumeValidCode(email, 'reset_password', code);
        if (!verified.ok) return json({ error: verified.error }, 400);

        const user = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        if (!user) return json({ error: '验证码不正确或已过期' }, 400);

        const hash = await hashPassword(newPassword);
        await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(hash, user.id).run();
        await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
        await db.prepare('DELETE FROM login_attempts WHERE email = ? OR email LIKE ?').bind(email, `${email}|%`).run();

        return json({ success: true, message: '密码已重置，请使用新密码登录' });
      }

      return null;
    },
  };
}
