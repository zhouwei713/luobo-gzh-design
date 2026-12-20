import net from 'node:net';
import tls from 'node:tls';
import { randomUUID } from 'node:crypto';

function extractAddress(value) {
  const match = /<([^>]+)>/.exec(value || '');
  return (match ? match[1] : value || '').trim();
}

function extractDomain(value) {
  const addr = extractAddress(value);
  const at = addr.lastIndexOf('@');
  return at >= 0 ? addr.slice(at + 1) || 'localhost' : 'localhost';
}

function encodeMimeHeader(value) {
  const clean = String(value || '').replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function formatAddress(value) {
  const raw = String(value || '').replace(/[\r\n]+/g, ' ').trim();
  const match = /^(.*?)<([^>]+)>$/.exec(raw);
  if (!match) return `<${extractAddress(raw)}>`;
  const display = match[1].trim().replace(/^["']|["']$/g, '');
  const addr = match[2].trim();
  if (!display) return `<${addr}>`;
  const encoded = /^[\x20-\x7e]*$/.test(display) ? `"${display.replace(/"/g, '\\"')}"` : encodeMimeHeader(display);
  return `${encoded} <${addr}>`;
}

function wrapBase64(text) {
  const b64 = Buffer.from(text, 'utf8').toString('base64');
  return b64.match(/.{1,76}/g)?.join('\r\n') || '';
}

function buildRfc5322Message({ from, to, subject, text }) {
  const headers = [
    `From: ${formatAddress(from)}`,
    `To: <${extractAddress(to)}>`,
    `Subject: ${encodeMimeHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomUUID()}@${extractDomain(from)}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
  ];
  return `${headers.join('\r\n')}\r\n\r\n${wrapBase64(text)}\r\n.\r\n`;
}

async function sendViaSmtp(config, { from, to, subject, text }) {
  const host = String(config.SMTP_HOST || '').trim();
  const port = Number(config.SMTP_PORT || (config.SMTP_SECURE === '1' ? 465 : 587));
  const secure = config.SMTP_SECURE === '1' || port === 465;
  const user = String(config.SMTP_USER || '').trim();
  const pass = String(config.SMTP_PASS || '');
  const allowInsecureLocal = config.SMTP_ALLOW_INSECURE_LOCAL === '1' && ['127.0.0.1', 'localhost', '::1'].includes(host);

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass || !from) {
    throw new Error('SMTP 邮件配置不完整');
  }

  let socket;
  let buffer = '';
  const pending = [];

  const attachSocket = (sock) => {
    socket = sock;
    sock.setEncoding('utf8');
    sock.setTimeout(15000);
    sock.on('data', chunk => {
      buffer += chunk;
      flushWaiter();
    });
    sock.on('error', err => rejectPending(err));
    sock.on('timeout', () => rejectPending(new Error('SMTP 连接超时')));
    sock.on('close', () => rejectPending(new Error('SMTP 连接提前关闭')));
  };

  const rejectPending = (err) => {
    while (pending.length) {
      const waiter = pending.shift();
      waiter.reject(err);
    }
  };

  const flushWaiter = () => {
    if (!pending.length) return;
    const lines = [];
    while (true) {
      const idx = buffer.indexOf('\n');
      if (idx === -1) break;
      const line = buffer.slice(0, idx).replace(/\r$/, '');
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      lines.push(line);
      if (/^\d{3}(?: |$)/.test(line)) {
        const waiter = pending.shift();
        if (waiter) {
          waiter.resolve({ code: Number(line.slice(0, 3)), lines: [...lines] });
        }
        lines.length = 0;
        if (!pending.length) break;
      }
    }
  };

  const readReply = () => new Promise((resolve, reject) => {
    pending.push({ resolve, reject });
    flushWaiter();
  });

  const command = async (line, expectedCodes) => {
    socket.write(`${line}\r\n`);
    const reply = await readReply();
    if (!expectedCodes.includes(reply.code)) {
      throw new Error(`SMTP error ${reply.code}`);
    }
    return reply;
  };

  try {
    await new Promise((resolve, reject) => {
      const sock = secure
        ? tls.connect({ host, port, servername: host }, resolve)
        : net.connect({ host, port }, resolve);
      attachSocket(sock);
      sock.once('error', reject);
    });

    const greeting = await readReply();
    if (greeting.code !== 220) throw new Error(`SMTP greeting ${greeting.code}`);

    const ehloHost = extractDomain(from);
    await command(`EHLO ${ehloHost}`, [250]);

    if (!secure && !allowInsecureLocal) {
      await command('STARTTLS', [220]);
      const upgraded = await new Promise((resolve, reject) => {
        socket.removeAllListeners('data');
        socket.removeAllListeners('error');
        socket.removeAllListeners('timeout');
        socket.removeAllListeners('close');
        const tlsSock = tls.connect({ socket, servername: host }, () => resolve(tlsSock));
        tlsSock.once('error', reject);
      });
      buffer = '';
      attachSocket(upgraded);
      await command(`EHLO ${ehloHost}`, [250]);
    }

    await command('AUTH LOGIN', [334]);
    await command(Buffer.from(user, 'utf8').toString('base64'), [334]);
    await command(Buffer.from(pass, 'utf8').toString('base64'), [235]);
    await command(`MAIL FROM:<${extractAddress(from)}>`, [250]);
    await command(`RCPT TO:<${extractAddress(to)}>`, [250]);
    await command('DATA', [354]);

    const rawMsg = buildRfc5322Message({ from, to, subject, text });
    socket.write(rawMsg);
    const dataReply = await readReply();
    if (dataReply.code !== 250) throw new Error(`SMTP DATA ${dataReply.code}`);

    try {
      socket.write('QUIT\r\n');
      await readReply().catch(() => {});
    } catch {
      // Ignore socket close during QUIT.
    }
    socket.end();
  } catch (error) {
    if (socket && !socket.destroyed) socket.destroy();
    throw error;
  }
}

async function sendViaResend(config, fetchImpl, { from, to, subject, text, html }) {
  const apiKey = String(config.RESEND_API_KEY || '').trim();
  if (!apiKey || !from) throw new Error('Resend 邮件配置不完整');
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [extractAddress(to)],
      subject,
      text,
      ...(html ? { html } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`Resend API HTTP ${response.status}`);
  }
}

export function createMailer(config = {}, options = {}) {
  const provider = String(config.MAIL_PROVIDER || '').trim().toLowerCase();
  const isProd = config.NODE_ENV === 'production';
  const from = String(config.MAIL_FROM || '').trim() || (provider === 'smtp' ? String(config.SMTP_USER || '').trim() : '');
  const customSend = typeof options.sendMail === 'function' ? options.sendMail : null;
  const fetchImpl = options.fetch || globalThis.fetch;

  const isConfigured = () => {
    if (customSend) return true;
    if (provider === 'resend') return Boolean(String(config.RESEND_API_KEY || '').trim() && from);
    if (provider === 'smtp') return Boolean(String(config.SMTP_HOST || '').trim() && String(config.SMTP_USER || '').trim() && config.SMTP_PASS && from);
    if (provider === 'console') return !isProd;
    return false;
  };

  const send = async ({ to, subject, text, html }) => {
    if (customSend) {
      await customSend({ to, subject, text, html, from: from || 'noreply@localhost' });
      return;
    }
    if (!isConfigured()) {
      throw new Error('邮件服务未配置');
    }
    if (provider === 'resend') {
      await sendViaResend(config, fetchImpl, { from, to, subject, text, html });
      return;
    }
    if (provider === 'smtp') {
      await sendViaSmtp(config, { from, to, subject, text });
      return;
    }
    if (provider === 'console' && !isProd) {
      console.log(`[mail][console] to=${to} subject=${subject}\n${text}`);
      return;
    }
    throw new Error('邮件服务未配置');
  };

  const sendVerificationCode = async ({ to, code, purpose, expiresMinutes = 10 }) => {
    const isReset = purpose === 'reset_password';
    const subject = isReset ? '公众号工作台 · 重置密码验证码' : '公众号工作台 · 注册验证码';
    const actionLabel = isReset ? '重置登录密码' : '注册公众号工作台账号';
    const text = [
      `你正在${actionLabel}，验证码为：${code}`,
      `验证码 ${expiresMinutes} 分钟内有效，请勿泄露给他人。`,
      '如非本人操作，请忽略此邮件。',
    ].join('\n\n');
    const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;line-height:1.7;color:#1f2937"><p>你正在${actionLabel}，验证码为：</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#08785c;margin:16px 0">${code}</p><p>验证码 ${expiresMinutes} 分钟内有效，请勿泄露给他人。如非本人操作，请忽略此邮件。</p></div>`;
    await send({ to, subject, text, html });
  };

  return { provider, isConfigured, send, sendVerificationCode };
}
