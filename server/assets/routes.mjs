import { authenticateUser } from '../dist/backend.mjs';

const VALID_KINDS = new Set(['custom_card', 'magic_word', 'custom_pose']);
const MAX_ITEMS_PER_KIND = 50;
const MAX_PAYLOAD_BYTES = 1_500_000;
const MAX_ID_LENGTH = 80;
const MAX_NAME_LENGTH = 120;

class AssetHttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validateKind(kind) {
  if (!VALID_KINDS.has(kind)) throw new AssetHttpError(400, '资产类型无效');
  return kind;
}

function validateId(id) {
  const clean = String(id || '').trim();
  if (!clean || clean.length > MAX_ID_LENGTH || !/^[\w-]+$/.test(clean)) {
    throw new AssetHttpError(400, '资产 ID 无效');
  }
  return clean;
}

function validateName(name) {
  const clean = String(name || '').trim().slice(0, MAX_NAME_LENGTH);
  return clean || '未命名资产';
}

function serializePayload(payload) {
  if (payload === undefined || payload === null) throw new AssetHttpError(400, '缺少资产数据');
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  if (Buffer.byteLength(raw, 'utf8') > MAX_PAYLOAD_BYTES) {
    throw new AssetHttpError(413, '单个资产数据超过 1.5 MB 上限');
  }
  return raw;
}

function parseStoredPayload(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normalizeIsoTimestamp(value) {
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toISOString();
  }
  return new Date().toISOString();
}

export function createUserAssets(db, env) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_custom_assets (
      id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('custom_card', 'magic_word', 'custom_pose')),
      name TEXT NOT NULL,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, kind, id)
    );
    CREATE INDEX IF NOT EXISTS user_custom_assets_lookup
      ON user_custom_assets(user_id, kind, updated_at DESC);
  `);

  const json = (value, status = 200) =>
    Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });

  const listByKind = async (userId, kind) => {
    const { results } = await db
      .prepare(
        'SELECT id, kind, name, payload, updated_at FROM user_custom_assets WHERE user_id = ? AND kind = ? ORDER BY updated_at DESC LIMIT ?',
      )
      .bind(userId, kind, MAX_ITEMS_PER_KIND)
      .all();
    return results.map((row) => ({
      id: row.id,
      kind: row.kind,
      name: row.name,
      payload: parseStoredPayload(row.payload),
      updatedAt: row.updated_at,
    }));
  };

  const pruneOverflow = async (userId, kind) => {
    const { results } = await db
      .prepare(
        'SELECT id FROM user_custom_assets WHERE user_id = ? AND kind = ? ORDER BY updated_at DESC LIMIT -1 OFFSET ?',
      )
      .bind(userId, kind, MAX_ITEMS_PER_KIND)
      .all();
    for (const row of results) {
      await db
        .prepare('DELETE FROM user_custom_assets WHERE user_id = ? AND kind = ? AND id = ?')
        .bind(userId, kind, row.id)
        .run();
    }
  };

  const readJsonBody = async (request) => {
    const text = await request.text();
    if (Buffer.byteLength(text, 'utf8') > 6 * 1024 * 1024) {
      throw new AssetHttpError(413, '同步请求体过大');
    }
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      return parsed;
    } catch {
      throw new AssetHttpError(400, '请求 JSON 格式无效');
    }
  };

  return {
    async fetch(request) {
      const url = new URL(request.url);
      const path = url.pathname;
      if (path !== '/api/user-assets' && !path.startsWith('/api/user-assets/')) return null;

      try {
        const user = await authenticateUser(request, env);
        if (!user) throw new AssetHttpError(401, '请先登录后同步自定义资产');
        const method = request.method;

        // GET /api/user-assets?kind=custom_card
        if (path === '/api/user-assets' && method === 'GET') {
          const kind = validateKind(url.searchParams.get('kind') || '');
          const items = await listByKind(user.id, kind);
          return json({ items });
        }

        // POST /api/user-assets/sync — batch merge local items with cloud
        if (path === '/api/user-assets/sync' && method === 'POST') {
          const body = await readJsonBody(request);
          const kind = validateKind(body.kind);
          const incoming = Array.isArray(body.items) ? body.items.slice(0, MAX_ITEMS_PER_KIND) : [];

          for (const raw of incoming) {
            if (!raw || typeof raw !== 'object') continue;
            const id = validateId(raw.id);
            const name = validateName(raw.name);
            const payload = serializePayload(raw.payload);
            const updatedAt = normalizeIsoTimestamp(raw.updatedAt);

            const existing = await db
              .prepare('SELECT updated_at FROM user_custom_assets WHERE user_id = ? AND kind = ? AND id = ?')
              .bind(user.id, kind, id)
              .first();

            if (!existing || updatedAt > existing.updated_at) {
              await db
                .prepare(
                  `INSERT INTO user_custom_assets (id, user_id, kind, name, payload, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT(user_id, kind, id) DO UPDATE SET
                     name = excluded.name,
                     payload = excluded.payload,
                     updated_at = excluded.updated_at`,
                )
                .bind(id, user.id, kind, name, payload, updatedAt)
                .run();
            }
          }

          await pruneOverflow(user.id, kind);
          const items = await listByKind(user.id, kind);
          return json({ items });
        }

        // PUT / DELETE /api/user-assets/:kind/:id
        const itemMatch = /^\/api\/user-assets\/([\w-]+)\/([\w-]+)$/.exec(path);
        if (itemMatch) {
          const kind = validateKind(itemMatch[1]);
          const id = validateId(itemMatch[2]);

          if (method === 'PUT') {
            const body = await readJsonBody(request);
            const name = validateName(body.name);
            const payload = serializePayload(body.payload);
            const updatedAt = normalizeIsoTimestamp(body.updatedAt);
            await db
              .prepare(
                `INSERT INTO user_custom_assets (id, user_id, kind, name, payload, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON CONFLICT(user_id, kind, id) DO UPDATE SET
                   name = excluded.name,
                   payload = excluded.payload,
                   updated_at = excluded.updated_at`,
              )
              .bind(id, user.id, kind, name, payload, updatedAt)
              .run();
            await pruneOverflow(user.id, kind);
            return json({ ok: true, id, updatedAt });
          }

          if (method === 'DELETE') {
            await db
              .prepare('DELETE FROM user_custom_assets WHERE user_id = ? AND kind = ? AND id = ?')
              .bind(user.id, kind, id)
              .run();
            return json({ ok: true, id });
          }
        }

        throw new AssetHttpError(404, '接口不存在');
      } catch (error) {
        return json(
          { error: error.status ? error.message : '云端资产同步失败，请稍后重试' },
          error.status || 500,
        );
      }
    },
  };
}
