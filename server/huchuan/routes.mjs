import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, mkdirSync } from 'node:fs';
import { mkdir, rmdir, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';

const ITEM_TYPES = new Set(['text', 'link', 'image', 'file']);
const MAX_SPACE_ID_LENGTH = 200;
const MAX_NAME_LENGTH = 120;
const DEFAULT_TTL_HOURS = 24;
const DEFAULT_MAX_UPLOAD_MB = 50;
const DEFAULT_CLEANUP_INTERVAL_MS = 30 * 60 * 1000;

function sanitizeFileName(name) {
  const base = basename(String(name || '').replace(/[\\/]+/g, '/'));
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/^\.+/, '')
    .trim();
  if (!cleaned) return 'file';
  return cleaned.length > MAX_NAME_LENGTH ? cleaned.slice(-MAX_NAME_LENGTH) : cleaned;
}

function contentDisposition(fileName, disposition) {
  const safe = String(fileName || 'download').replace(/[\r\n"]/g, '_');
  const ascii = safe.replace(/[^\x20-\x7e]/g, '_').trim() || 'download';
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}

function strOrNull(value) {
  return typeof value === 'string' && value ? value : null;
}

function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function isUploadedFile(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof value.arrayBuffer === 'function' &&
    'name' in value &&
    'size' in value
  );
}

function isExpired(item, nowIso) {
  return Boolean(item.expires_at) && item.expires_at <= nowIso;
}

class HuchuanFileStorage {
  constructor(rootDir) {
    this.root = resolve(rootDir);
    mkdirSync(this.root, { recursive: true, mode: 0o700 });
  }

  buildKey(spaceId, itemId, fileName) {
    const dir = createHash('sha256').update(String(spaceId)).digest('hex').slice(0, 32);
    return `${dir}/${itemId}-${sanitizeFileName(fileName)}`;
  }

  resolvePath(key) {
    const full = resolve(this.root, String(key || ''));
    const prefix = this.root.endsWith(sep) ? this.root : this.root + sep;
    if (!full.startsWith(prefix)) throw new Error('invalid_huchuan_storage_key');
    return full;
  }

  async put(key, buffer) {
    const full = this.resolvePath(key);
    await mkdir(dirname(full), { recursive: true, mode: 0o700 });
    await writeFile(full, buffer, { mode: 0o600 });
    return full;
  }

  async stat(key) {
    try {
      return await stat(this.resolvePath(key));
    } catch {
      return null;
    }
  }

  createReadStream(key) {
    return createReadStream(this.resolvePath(key));
  }

  async delete(key) {
    if (!key) return;
    const full = this.resolvePath(key);
    try {
      await unlink(full);
    } catch {
      return;
    }
    try {
      await rmdir(dirname(full));
    } catch {
      /* directory not empty or already removed */
    }
  }
}

export function createHuchuan(db, { dataDir, config = {} } = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS huchuan_spaces (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS huchuan_items (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('text', 'link', 'image', 'file')),
      title TEXT,
      content TEXT,
      url TEXT,
      storage_key TEXT,
      file_name TEXT,
      mime_type TEXT,
      size INTEGER,
      created_at TEXT NOT NULL,
      expires_at TEXT,
      FOREIGN KEY (space_id) REFERENCES huchuan_spaces(id)
    );

    CREATE INDEX IF NOT EXISTS idx_huchuan_items_space_id ON huchuan_items(space_id);
    CREATE INDEX IF NOT EXISTS idx_huchuan_items_created_at ON huchuan_items(created_at);
    CREATE INDEX IF NOT EXISTS idx_huchuan_items_expires_at ON huchuan_items(expires_at);
  `);

  const ttlHoursRaw = Number(config.HUCHUAN_ITEM_TTL_HOURS ?? DEFAULT_TTL_HOURS);
  const ttlHours = Number.isFinite(ttlHoursRaw) && ttlHoursRaw > 0 ? ttlHoursRaw : DEFAULT_TTL_HOURS;
  const ttlMs = ttlHours * 60 * 60 * 1000;

  const maxUploadMbRaw = Number(config.HUCHUAN_MAX_UPLOAD_MB ?? DEFAULT_MAX_UPLOAD_MB);
  const maxUploadMb = Number.isFinite(maxUploadMbRaw) && maxUploadMbRaw > 0 ? maxUploadMbRaw : DEFAULT_MAX_UPLOAD_MB;
  const maxUploadBytes = Math.floor(maxUploadMb * 1024 * 1024);

  const storage = new HuchuanFileStorage(resolve(dataDir, 'huchuan-files'));
  const nowIso = () => new Date().toISOString();

  const json = (body, status = 200) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const badRequest = (error) => json({ ok: false, error }, 400);
  const notFound = () => json({ ok: false, error: 'not found' }, 404);

  async function ensureSpace(spaceId) {
    const now = nowIso();
    await db
      .prepare('INSERT OR IGNORE INTO huchuan_spaces (id, created_at) VALUES (?, ?)')
      .bind(spaceId, now)
      .run();
    return (
      (await db.prepare('SELECT id, created_at FROM huchuan_spaces WHERE id = ?').bind(spaceId).first()) || {
        id: spaceId,
        created_at: now,
      }
    );
  }

  async function getItem(id) {
    return (await db.prepare('SELECT * FROM huchuan_items WHERE id = ?').bind(id).first()) || null;
  }

  async function removeItem(item) {
    if (item.storage_key) {
      try {
        await storage.delete(item.storage_key);
      } catch (error) {
        console.error(`[huchuan] failed to delete file for item ${item.id}: ${error.message}`);
      }
    }
    await db.prepare('DELETE FROM huchuan_items WHERE id = ?').bind(item.id).run();
  }

  async function cleanupExpired(limit = 200, maxBatches = 10) {
    let removed = 0;
    for (let batch = 0; batch < maxBatches; batch += 1) {
      const { results } = await db
        .prepare(
          'SELECT id, storage_key FROM huchuan_items WHERE expires_at IS NOT NULL AND expires_at <= ? ORDER BY expires_at ASC LIMIT ?'
        )
        .bind(nowIso(), limit)
        .all();
      if (!results.length) break;
      for (const row of results) {
        await removeItem(row);
        removed += 1;
      }
      if (results.length < limit) break;
    }
    return removed;
  }

  const cleanupTimer = setInterval(() => {
    void cleanupExpired(200, 5).catch((error) => {
      console.error(`[huchuan] periodic cleanup failed: ${error.message}`);
    });
  }, DEFAULT_CLEANUP_INTERVAL_MS);
  cleanupTimer.unref();

  async function createItem(request, spaceId) {
    await ensureSpace(spaceId);

    let type = 'text';
    let title = null;
    let content = null;
    let targetUrl = null;
    let storageKey = null;
    let fileName = null;
    let mimeType = null;
    let size = null;
    const itemId = randomUUID();

    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      let form;
      try {
        form = await request.formData();
      } catch {
        return badRequest('Invalid multipart body');
      }

      const formType = form.get('type');
      if (typeof formType !== 'string' || !ITEM_TYPES.has(formType)) {
        return badRequest('type is required');
      }

      type = formType;
      title = strOrNull(form.get('title'));
      targetUrl = strOrNull(form.get('url'));
      content = strOrNull(form.get('content'));

      if (type === 'file' || type === 'image') {
        const file = form.get('file');
        if (!isUploadedFile(file)) {
          if (type === 'file') return badRequest('file is required');
          if (!targetUrl) return badRequest('url is required when file missing');
        } else {
          if (file.size > maxUploadBytes) {
            return json({ ok: false, error: `文件超过 ${maxUploadMb} MB 上限` }, 413);
          }
          storageKey = storage.buildKey(spaceId, itemId, file.name);
          try {
            await storage.put(storageKey, Buffer.from(await file.arrayBuffer()));
          } catch (error) {
            console.error(`[huchuan] failed to store file: ${error.message}`);
            return json({ ok: false, error: 'failed to store file' }, 500);
          }
          fileName = file.name || 'file';
          mimeType = file.type || 'application/octet-stream';
          size = file.size;
        }
      }

      if (type === 'text' && !content) return badRequest('content is required');
      if (type === 'link' && !targetUrl) return badRequest('url is required');
    } else {
      let payload;
      try {
        payload = await request.json();
      } catch {
        return badRequest('Invalid payload');
      }
      if (!payload || typeof payload !== 'object' || typeof payload.type !== 'string' || !ITEM_TYPES.has(payload.type)) {
        return badRequest('Invalid payload');
      }

      type = payload.type;
      title = strOrNull(payload.title);
      content = strOrNull(payload.content);
      targetUrl = strOrNull(payload.url);

      if (type === 'text' && !content) return badRequest('content is required');
      if (type === 'link' && !targetUrl) return badRequest('url is required');
    }

    const createdAt = nowIso();
    const expiresAt = new Date(Date.parse(createdAt) + ttlMs).toISOString();

    try {
      await db
        .prepare(
          `INSERT INTO huchuan_items (id, space_id, type, title, content, url, storage_key, file_name, mime_type, size, created_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(itemId, spaceId, type, title, content, targetUrl, storageKey, fileName, mimeType, size, createdAt, expiresAt)
        .run();
    } catch (error) {
      if (storageKey) await storage.delete(storageKey);
      console.error(`[huchuan] failed to insert item: ${error.message}`);
      return json({ ok: false, error: 'failed to save item' }, 500);
    }

    const item = await getItem(itemId);
    return json({ ok: true, data: item }, 201);
  }

  async function downloadItem(request, itemId) {
    const item = await getItem(itemId);
    if (!item || !item.storage_key) return notFound();

    if (isExpired(item, nowIso())) {
      await removeItem(item);
      return notFound();
    }

    const info = await storage.stat(item.storage_key);
    if (!info || !info.isFile()) return notFound();

    const forceDownload = new URL(request.url).searchParams.get('download') === '1';
    const disposition = item.type === 'image' && !forceDownload ? 'inline' : 'attachment';

    const headers = new Headers({
      'content-type': item.mime_type || 'application/octet-stream',
      'content-length': String(info.size),
      'content-disposition': contentDisposition(item.file_name || item.id, disposition),
      'cache-control': 'private, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff',
    });

    if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
    return new Response(Readable.toWeb(storage.createReadStream(item.storage_key)), { status: 200, headers });
  }

  async function fetch(request) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname !== '/api/huchuan' && !pathname.startsWith('/api/huchuan/')) return null;

    const subPath = pathname.slice('/api/huchuan'.length) || '/';
    const method = request.method;

    if (subPath === '/health' && method === 'GET') {
      return json({ ok: true, data: { status: 'ok', time: nowIso(), ttlHours, maxUploadMb } });
    }

    if (subPath === '/spaces/join' && method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return badRequest('Invalid JSON');
      }
      const accessCode = typeof body?.accessCode === 'string' ? body.accessCode.trim() : '';
      if (!accessCode) return badRequest('accessCode is required');
      if (accessCode.length > MAX_SPACE_ID_LENGTH) return badRequest('accessCode is too long');

      const space = await ensureSpace(accessCode);
      return json({ ok: true, data: { spaceId: space.id, ttlHours, maxUploadMb } });
    }

    const spaceItemsMatch = subPath.match(/^\/spaces\/([^/]+)\/items$/);
    if (spaceItemsMatch) {
      const spaceId = decodeSegment(spaceItemsMatch[1]);
      if (!spaceId || spaceId.length > MAX_SPACE_ID_LENGTH) return badRequest('invalid space id');

      if (method === 'GET') {
        await cleanupExpired(100, 1);
        const { results } = await db
          .prepare(
            'SELECT * FROM huchuan_items WHERE space_id = ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY created_at DESC'
          )
          .bind(spaceId, nowIso())
          .all();
        return json({ ok: true, data: results });
      }

      if (method === 'POST') {
        return createItem(request, spaceId);
      }
    }

    const downloadMatch = subPath.match(/^\/items\/([^/]+)\/download$/);
    if (downloadMatch && (method === 'GET' || method === 'HEAD')) {
      const itemId = decodeSegment(downloadMatch[1]);
      if (!itemId) return notFound();
      return downloadItem(request, itemId);
    }

    const itemMatch = subPath.match(/^\/items\/([^/]+)$/);
    if (itemMatch) {
      const itemId = decodeSegment(itemMatch[1]);
      if (!itemId) return notFound();

      if (method === 'GET') {
        const item = await getItem(itemId);
        if (!item) return notFound();
        if (isExpired(item, nowIso())) {
          await removeItem(item);
          return notFound();
        }
        return json({ ok: true, data: item });
      }

      if (method === 'DELETE') {
        const item = await getItem(itemId);
        if (item) await removeItem(item);
        return json({ ok: true, data: { id: itemId } });
      }
    }

    return notFound();
  }

  return {
    fetch,
    cleanupExpired,
    maxUploadBytes,
    close() {
      clearInterval(cleanupTimer);
    },
  };
}
