export type HuchuanItemType = 'text' | 'link' | 'image' | 'file';

export interface HuchuanItem {
  id: string;
  space_id: string;
  type: HuchuanItemType;
  title: string | null;
  content: string | null;
  url: string | null;
  file_name: string | null;
  mime_type: string | null;
  size: number | null;
  created_at: string;
  expires_at: string | null;
}

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface JoinSpaceResult {
  spaceId: string;
  ttlHours?: number;
  maxUploadMb?: number;
}

function normalizeBase(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

/**
 * Default to same-origin `/api/huchuan` (handled by Vite local middleware in dev
 * and `server/application.mjs` in production). Supports optional `?api=` query
 * override for connecting to a standalone Huchuan Worker/server.
 */
export function resolveHuchuanApiBase(): string {
  if (typeof window === 'undefined') return '/api/huchuan';
  const queryApi = new URLSearchParams(window.location.search).get('api');
  if (queryApi) {
    const normalized = normalizeBase(queryApi);
    if (/^https?:\/\//.test(normalized)) {
      window.localStorage.setItem('HUCHUAN_API_URL', normalized);
      return normalized;
    }
  }
  const saved = window.localStorage.getItem('HUCHUAN_API_URL');
  if (saved && /^https?:\/\//.test(saved.trim())) {
    return normalizeBase(saved);
  }
  return '/api/huchuan';
}

async function parseEnvelope<T>(res: Response): Promise<ApiEnvelope<T>> {
  try {
    return (await res.json()) as ApiEnvelope<T>;
  } catch {
    return { ok: false, error: `请求失败（HTTP ${res.status}）` };
  }
}

export async function joinSpaceApi(accessCode: string): Promise<JoinSpaceResult> {
  const base = resolveHuchuanApiBase();
  const res = await fetch(`${base}/spaces/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessCode }),
  });
  const payload = await parseEnvelope<JoinSpaceResult>(res);
  if (!res.ok || !payload.ok || !payload.data) {
    throw new Error(payload.error || '加入空间失败');
  }
  return payload.data;
}

export async function listItemsApi(spaceId: string): Promise<HuchuanItem[]> {
  const base = resolveHuchuanApiBase();
  const res = await fetch(`${base}/spaces/${encodeURIComponent(spaceId)}/items`, {
    cache: 'no-store',
  });
  const payload = await parseEnvelope<HuchuanItem[]>(res);
  if (!res.ok || !payload.ok) {
    throw new Error(payload.error || '加载素材失败');
  }
  return Array.isArray(payload.data) ? payload.data : [];
}

export async function createItemApi(
  spaceId: string,
  input:
    | { type: 'text'; title?: string; content: string }
    | { type: 'link'; title?: string; url: string }
    | { type: 'image' | 'file'; title?: string; file: File }
): Promise<HuchuanItem> {
  const base = resolveHuchuanApiBase();
  const endpoint = `${base}/spaces/${encodeURIComponent(spaceId)}/items`;
  let res: Response;

  if (input.type === 'text' || input.type === 'link') {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: input.type,
        title: input.title || null,
        content: input.type === 'text' ? input.content : null,
        url: input.type === 'link' ? input.url : null,
      }),
    });
  } else {
    const form = new FormData();
    form.append('type', input.type);
    if (input.title) form.append('title', input.title);
    form.append('file', input.file);
    res = await fetch(endpoint, {
      method: 'POST',
      body: form,
    });
  }

  const payload = await parseEnvelope<HuchuanItem>(res);
  if (!res.ok || !payload.ok || !payload.data) {
    throw new Error(payload.error || '上传失败');
  }
  return payload.data;
}

export async function deleteItemApi(id: string): Promise<void> {
  const base = resolveHuchuanApiBase();
  const res = await fetch(`${base}/items/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const payload = await parseEnvelope<{ id: string }>(res);
  if (!res.ok || !payload.ok) {
    throw new Error(payload.error || '删除失败');
  }
}

export function getItemDownloadUrl(id: string, forceDownload = false): string {
  const base = resolveHuchuanApiBase();
  const suffix = forceDownload ? '?download=1' : '';
  return `${base}/items/${encodeURIComponent(id)}/download${suffix}`;
}
