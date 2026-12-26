import { views, type CatalogRig, type Pose, type PoseView } from './catalog';
import { deleteCloudAsset, syncCloudAssets, upsertCloudAsset } from '../../services/userAssetsSync';

export interface CustomPoseRecord {
  id: string;
  name: string;
  view: PoseView;
  rig: CatalogRig;
  thumbDataUrl: string;
  updatedAt: number;
}

const STORAGE_KEY = 'gzh_custom_poses_v1';

export function loadCustomPoses(): CustomPoseRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomPoseRecord =>
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.view === 'string' &&
        item.rig &&
        Array.isArray(item.rig.figures),
    );
  } catch {
    return [];
  }
}

export function persistCustomPoses(list: CustomPoseRecord[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function nextCustomPoseId(existing: CustomPoseRecord[]): string {
  let maxNum = 0;
  for (const item of existing) {
    const m = /^U(\d+)$/i.exec(item.id);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `U${String(maxNum + 1).padStart(3, '0')}`;
}

export function upsertCustomPose(record: CustomPoseRecord): { list: CustomPoseRecord[]; ok: boolean } {
  const existing = loadCustomPoses();
  const idx = existing.findIndex(item => item.id === record.id);
  const next = idx >= 0
    ? [record, ...existing.filter((_, i) => i !== idx)]
    : [record, ...existing];
  const ok = persistCustomPoses(next);
  if (ok) {
    void upsertCloudAsset('custom_pose', {
      id: record.id,
      name: record.name,
      payload: record,
      updatedAt: new Date(record.updatedAt || Date.now()).toISOString(),
    });
  }
  return { list: ok ? next : existing, ok };
}

export function removeCustomPose(id: string): CustomPoseRecord[] {
  const next = loadCustomPoses().filter(item => item.id !== id);
  persistCustomPoses(next);
  void deleteCloudAsset('custom_pose', id);
  return next;
}

export async function syncCustomPosesWithCloud(): Promise<CustomPoseRecord[] | null> {
  const local = loadCustomPoses();
  const merged = await syncCloudAssets<CustomPoseRecord>(
    'custom_pose',
    local.map((item) => ({
      id: item.id,
      name: item.name,
      payload: item,
      updatedAt: new Date(item.updatedAt || Date.now()).toISOString(),
    })),
  );
  if (!merged) return null;
  const records: CustomPoseRecord[] = merged
    .map((item) => item.payload)
    .filter(
      (item): item is CustomPoseRecord =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.view === 'string' &&
        Boolean(item.rig) &&
        Array.isArray(item.rig.figures),
    );
  persistCustomPoses(records);
  return records;
}

export function customRecordToPose(rec: CustomPoseRecord, orderIndex = 0): Pose {
  const count = rec.rig.figures.length;
  const people = count >= 2 ? 2 : 1;
  const series = count >= 2 ? '双人互动' : '单人全身';
  const viewLabel = views[rec.view] ?? '正面';
  const peopleTag = count >= 2 ? '双人' : '单人';
  const group = '我的自制';
  const style = '出片精选';
  const stance = count >= 2 ? '互动' : '自定义';
  const framing = '全身';
  const en = count >= 2
    ? `custom ${count}-figure interactive 3D pose, ${rec.name}`
    : `custom solo 3D studio pose, ${rec.name}`;

  return {
    id: rec.id,
    name: rec.name,
    group,
    style,
    series,
    view: rec.view,
    stance,
    framing,
    en,
    rig: rec.rig,
    index: -1000 - orderIndex,
    people,
    upper: false,
    hasImage: Boolean(rec.thumbDataUrl),
    image: rec.thumbDataUrl || '/poses/thumbs/C005.webp',
    viewLabel,
    tags: {
      stance: [stance],
      style: [style],
      group: [group],
      view: [viewLabel],
      framing: [framing],
      people: [peopleTag],
    },
    searchText: [rec.id, rec.name, group, style, series, stance, viewLabel, peopleTag, en]
      .join(' ')
      .toLowerCase(),
    isCustom: true,
  };
}

/**
 * Compress a PNG Blob from PoseStage3D into a lightweight ~280×373 WebP/JPEG data URL
 * so localStorage can easily hold dozens of saved custom poses.
 */
export async function compressBlobToThumb(blob: Blob): Promise<string> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });
    const targetW = 300;
    const targetH = 400;
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#f6f4ef';
    ctx.fillRect(0, 0, targetW, targetH);

    // Center-crop / cover fit into 3:4
    const srcRatio = img.width / img.height;
    const dstRatio = targetW / targetH;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (srcRatio > dstRatio) {
      sw = img.height * dstRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / dstRatio;
      sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
    const webp = canvas.toDataURL('image/webp', 0.8);
    if (webp.startsWith('data:image/webp')) return webp;
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
