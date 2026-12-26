export type CloudAssetKind = 'custom_card' | 'magic_word' | 'custom_pose';

export interface CloudAssetItem<TPayload = unknown> {
  id: string;
  name: string;
  payload: TPayload;
  updatedAt: string;
}

function getAuthToken(): string {
  try {
    return localStorage.getItem('auth_token') || '';
  } catch {
    return '';
  }
}

export function isCloudAssetSyncAvailable(): boolean {
  return Boolean(getAuthToken());
}

function authHeaders(): HeadersInit {
  const token = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/**
 * Merges local items with the signed-in user's cloud store and returns the merged list.
 * Returns `null` when not logged in or if the network request fails (local cache stays intact).
 */
export async function syncCloudAssets<TPayload>(
  kind: CloudAssetKind,
  localItems: Array<CloudAssetItem<TPayload>>,
): Promise<Array<CloudAssetItem<TPayload>> | null> {
  if (!getAuthToken()) return null;
  try {
    const res = await fetch('/api/user-assets/sync', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ kind, items: localItems }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: Array<CloudAssetItem<TPayload>> };
    return Array.isArray(data.items) ? data.items : null;
  } catch {
    return null;
  }
}

export async function upsertCloudAsset<TPayload>(
  kind: CloudAssetKind,
  item: CloudAssetItem<TPayload>,
): Promise<boolean> {
  if (!getAuthToken()) return false;
  try {
    const res = await fetch(`/api/user-assets/${encodeURIComponent(kind)}/${encodeURIComponent(item.id)}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({
        name: item.name,
        payload: item.payload,
        updatedAt: item.updatedAt,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteCloudAsset(kind: CloudAssetKind, id: string): Promise<boolean> {
  if (!getAuthToken()) return false;
  try {
    const res = await fetch(`/api/user-assets/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}
