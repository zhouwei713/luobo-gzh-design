import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FlipHorizontal2,
  Grid2x2,
  Heart,
  Image as ImageIcon,
  Link2,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserSquare2,
  Wrench,
  X,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ToolHeader } from '../../components/tools/ToolHeader';
import {
  facets,
  posePrompt,
  poses,
  similarPoses,
  views,
  type Pose,
  type PoseDisplayMode,
  type PoseView,
} from './catalog';
import {
  customRecordToPose,
  loadCustomPoses,
  removeCustomPose,
  syncCustomPosesWithCloud,
  type CustomPoseRecord,
} from './customPoses';
import type { BoneMap, BoneShortName } from './poseRig';
import type { PoseStage3DHandle } from './PoseStage3D';
import './poseLibrary.css';

const PoseStage3D = lazy(() => import('./PoseStage3D'));
const PoseStudioModal = lazy(() => import('./PoseStudioModal'));

const modeOptions: [PoseDisplayMode, string][] = [
  ['clay', '哑光素模'],
  ['depth', '深度图'],
  ['normal', '法线图'],
  ['line', '线稿'],
  ['openpose', '骨骼图'],
];

const DEV_SLIDERS: { bone: BoneShortName; axis: 0 | 1 | 2; label: string; min: number; max: number }[] = [
  { bone: 'Spine1', axis: 0, label: '脊柱前倾/后仰', min: -35, max: 40 },
  { bone: 'Spine1', axis: 1, label: '脊柱左右拧转', min: -45, max: 45 },
  { bone: 'Head', axis: 0, label: '抬头/低头', min: -35, max: 35 },
  { bone: 'Head', axis: 1, label: '转头', min: -55, max: 55 },
  { bone: 'LeftArm', axis: 0, label: '左臂前抬', min: -60, max: 60 },
  { bone: 'RightArm', axis: 0, label: '右臂前抬', min: -60, max: 60 },
  { bone: 'LeftUpLeg', axis: 0, label: '左大腿抬起', min: -100, max: 35 },
  { bone: 'RightUpLeg', axis: 0, label: '右大腿抬起', min: -100, max: 35 },
];

const seriesOptions = ['全部', '出片精选', '单人全身', '上半身', '双人互动', '我的自制', '已收藏'] as const;
const angleOptions = Object.entries(views) as [PoseView, string][];
const filtersWithOptions = facets.map(facet => ({
  ...facet,
  options: [...new Set(poses.flatMap(pose => pose.tags[facet.key]))],
}));
const pageSize = 24;
const FAVORITES_KEY = 'pose_library_favorites_v2';

type Selections = Partial<Record<typeof facets[number]['key'], string[]>>;

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function PoseThumb({ pose, compact = false }: { pose: Pose; compact?: boolean }) {
  if (pose.hasImage) {
    return (
      <div className="pose-img-stage">
        <img src={pose.image} alt={`${pose.name}，${pose.viewLabel}哑光雕塑素模`} loading="lazy" />
      </div>
    );
  }
  return (
    <div className={`pose-pending${compact ? ' is-compact' : ''}`}>
      <Sparkles size={compact ? 15 : 22} />
      <strong>{pose.id}</strong>
      {!compact && <span>点击进入实时 3D 素模</span>}
    </div>
  );
}

function PoseCard({
  pose,
  favorite,
  onToggleFavorite,
  onOpen,
  onEditCustom,
  onDeleteCustom,
}: {
  pose: Pose;
  favorite: boolean;
  onToggleFavorite: (id: string) => void;
  onOpen: (pose: Pose) => void;
  onEditCustom?: (pose: Pose) => void;
  onDeleteCustom?: (id: string) => void;
}) {
  return (
    <article className={`pose-card${pose.isCustom ? ' is-custom' : ''}`}>
      <div className="pose-card-image">
        <button
          type="button"
          className="pose-preview"
          onClick={() => onOpen(pose)}
          aria-label={`查看 ${pose.id} ${pose.name}`}
        >
          <PoseThumb pose={pose} />
          <span className={`pose-card-id${pose.isCustom ? ' is-custom' : ''}`}>
            {pose.isCustom ? `自制 · ${pose.id}` : pose.id}
          </span>
          <span className="pose-card-angle">{pose.viewLabel}</span>
          <ArrowUpRight className="pose-open-icon" size={17} />
        </button>
        <button
          type="button"
          className={`pose-fav-btn${favorite ? ' is-active' : ''}`}
          aria-pressed={favorite}
          aria-label={favorite ? `取消收藏 ${pose.name}` : `收藏 ${pose.name}`}
          onClick={() => onToggleFavorite(pose.id)}
        >
          <Heart size={14} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="pose-card-label">
        <button type="button" className="pose-name" onClick={() => onOpen(pose)}>
          {pose.name}
        </button>
        <div className="pose-card-foot">
          <span>
            {pose.style} · {pose.group}
          </span>
          {pose.isCustom && (
            <div className="pose-card-custom-actions">
              <button
                type="button"
                className="pose-card-edit-btn"
                title="在 3D 调姿工坊继续修改"
                onClick={() => onEditCustom?.(pose)}
              >
                <Pencil size={11} /> 编辑
              </button>
              <button
                type="button"
                className="pose-card-del-btn"
                title="删除此自制姿势"
                onClick={() => onDeleteCustom?.(pose.id)}
              >
                <Trash2 size={11} />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function PoseDetail({
  pose,
  indexInList,
  totalInList,
  favorite,
  onToggleFavorite,
  onNavigate,
  onSelectPose,
  onOpenInStudio,
  onClose,
}: {
  pose: Pose;
  indexInList: number;
  totalInList: number;
  favorite: boolean;
  onToggleFavorite: (id: string) => void;
  onNavigate: (delta: -1 | 1) => void;
  onSelectPose: (next: Pose) => void;
  onOpenInStudio: (target: Pose) => void;
  onClose: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<PoseStage3DHandle>(null);
  const [view, setView] = useState<PoseView>(pose.view);
  const [mode, setMode] = useState<PoseDisplayMode>('clay');
  const [mirror, setMirror] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [status, setStatus] = useState('');
  const [devOpen, setDevOpen] = useState(false);
  const [extraYaw, setExtraYaw] = useState(0);
  const [extraBones, setExtraBones] = useState<BoneMap>({});

  function updateBoneSlider(bone: BoneShortName, axis: 0 | 1 | 2, val: number) {
    setExtraBones(prev => {
      const cur: [number, number, number] = [...(prev[bone] ?? [0, 0, 0])];
      cur[axis] = val;
      return { ...prev, [bone]: cur };
    });
  }

  async function copyDevRigJson() {
    const payload = { id: pose.id, yaw: extraYaw, bones: extraBones };
    await copyText(JSON.stringify(payload, null, 2), '骨骼微调 JSON');
  }

  const activePose = useMemo(() => ({ ...pose, view, viewLabel: views[view] }), [pose, view]);
  const zhPrompt = posePrompt(activePose, 'zh', mirror);
  const enPrompt = posePrompt(activePose, 'en', mirror);
  const related = useMemo(() => similarPoses(pose, 6), [pose]);

  useEffect(() => {
    const dialog = modal.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onNavigate(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        onNavigate(1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onNavigate]);

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(`${label}已复制`);
    } catch {
      setStatus('复制权限不可用，请手动选中复制。');
    }
  }

  async function copyImage() {
    try {
      const blob = await stageRef.current?.exportPng(mirror);
      if (!blob) {
        setStatus('图片导出失败，请重试。');
        return;
      }
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setStatus('高清参考图已复制，可直接粘贴到生图工具');
      } else {
        setStatus('当前浏览器不支持直接复制图片，请点击「下载原图 PNG」。');
      }
    } catch {
      setStatus('复制图片权限不可用，请改用「下载原图 PNG」。');
    }
  }

  async function downloadPng() {
    const blob = await stageRef.current?.exportPng(mirror);
    if (!blob) {
      setStatus('图片导出失败，请重试。');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${pose.id}-${view}-${mode}${mirror ? '-mirror' : ''}.png`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatus('已导出当前视角高清 PNG');
  }

  async function copyShareLink() {
    const url = `${window.location.origin}/poses?pose=${encodeURIComponent(pose.id)}`;
    await copyText(url, '姿势链接');
  }

  return (
    <dialog
      ref={modal}
      className="pose-dialog"
      aria-labelledby="pose-detail-title"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pose-dialog-body">
        <button type="button" className="pose-detail-close" onClick={onClose} aria-label="关闭详情" autoFocus>
          <X size={18} />
        </button>

        <div className={`pose-detail-visual${mode === 'depth' || mode === 'openpose' ? ' is-depth' : ''}`}>
          {totalInList > 1 && (
            <>
              <button
                type="button"
                className="pose-nav-arrow is-prev"
                aria-label="上一个姿势（左方向键）"
                onClick={() => onNavigate(-1)}
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                className="pose-nav-arrow is-next"
                aria-label="下一个姿势（右方向键）"
                onClick={() => onNavigate(1)}
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}
          <Suspense fallback={<div className="pose-3d-overlay">正在加载 3D 渲染引擎…</div>}>
            <PoseStage3D
              ref={stageRef}
              pose={pose}
              view={view}
              mode={mode}
              mirror={mirror}
              showGrid={showGrid}
              extraBones={extraBones}
              extraYaw={extraYaw}
            />
          </Suspense>
          <div className="pose-canvas-tools" role="toolbar" aria-label="画布显示选项">
            <button
              type="button"
              aria-pressed={mirror}
              onClick={() => {
                setMirror(prev => !prev);
                setStatus('');
              }}
            >
              <FlipHorizontal2 size={14} /> 镜像
            </button>
            <button
              type="button"
              aria-pressed={showGrid}
              onClick={() => {
                setShowGrid(prev => !prev);
                setStatus('');
              }}
            >
              <Grid2x2 size={14} /> 参考线
            </button>
            <button
              type="button"
              aria-pressed={mode === 'silhouette'}
              onClick={() => {
                setMode(prev => (prev === 'silhouette' ? 'clay' : 'silhouette'));
                setStatus('');
              }}
            >
              <UserSquare2 size={14} /> 剪影
            </button>
            <button
              type="button"
              onClick={() => {
                stageRef.current?.resetCamera();
                setStatus('已重置机位');
              }}
            >
              <RotateCcw size={14} /> 重置视角
            </button>
          </div>
        </div>

        <div className="pose-detail-content">
          <div className="pose-detail-meta">
            <span>
              姿势库{indexInList >= 0 ? ` · 第 ${indexInList + 1} / ${totalInList} 项` : ''}
            </span>
            <span className="pose-detail-code">{pose.id}</span>
          </div>
          <h2 id="pose-detail-title">{pose.name}</h2>
          <p className="pose-detail-sub">
            {pose.style} · {pose.group} · {views[view]} · {pose.framing}
          </p>

          <div className="pose-mode-row" aria-label="输出模式">
            {modeOptions.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                onClick={() => {
                  setMode(key);
                  setStatus('');
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="pose-dev-editor">
            <div className="pose-tuner-bar">
              <button
                type="button"
                className="pose-dev-toggle"
                aria-expanded={devOpen}
                onClick={() => setDevOpen(prev => !prev)}
              >
                <Wrench size={13} /> 快速骨骼微调
              </button>
              <button
                type="button"
                className="pose-studio-jump-btn"
                onClick={() => onOpenInStudio(pose)}
              >
                <Sparkles size={13} /> 在自由调姿工坊中编辑
              </button>
            </div>
            {devOpen && (
              <div className="pose-dev-panel">
                <label>
                  <span>整体朝向 ({extraYaw}°)</span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={extraYaw}
                    onChange={e => setExtraYaw(Number(e.target.value))}
                  />
                </label>
                {DEV_SLIDERS.map(({ bone, axis, label, min, max }) => {
                  const val = extraBones[bone]?.[axis] ?? 0;
                  return (
                    <label key={`${bone}-${axis}`}>
                      <span>
                        {label} ({val}°)
                      </span>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={val}
                        onChange={e => updateBoneSlider(bone, axis, Number(e.target.value))}
                      />
                    </label>
                  );
                })}
                <div className="pose-dev-actions">
                  <button type="button" onClick={() => void copyDevRigJson()}>
                    <Copy size={12} /> 复制骨骼 JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExtraYaw(0);
                      setExtraBones({});
                    }}
                  >
                    重置微调
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="pose-detail-views" aria-label="预设机位">
            {angleOptions.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === view}
                onClick={() => {
                  setView(key);
                  setStatus('');
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="pose-prompt-card">
            <div className="pose-prompt-bar">
              <span>中文描述</span>
              <button type="button" onClick={() => void copyText(zhPrompt, '中文提示词')}>
                <Copy size={13} /> 复制中文
              </button>
            </div>
            <p className="pose-prompt">{zhPrompt}</p>
          </div>

          <div className="pose-prompt-card">
            <div className="pose-prompt-bar">
              <span>英文提示词 · PROMPT</span>
              <button type="button" onClick={() => void copyText(enPrompt, '英文提示词')}>
                <Copy size={13} /> 复制英文
              </button>
            </div>
            <p className="pose-prompt is-mono">{enPrompt}</p>
          </div>

          <div className="pose-detail-actions">
            <button type="button" className="is-primary" onClick={() => void copyImage()}>
              <ImageIcon size={15} /> 复制高清参考图
            </button>
            <button type="button" onClick={() => void downloadPng()}>
              <Download size={15} /> 下载原图 PNG
            </button>
            <button
              type="button"
              className={favorite ? 'is-favorited' : ''}
              aria-pressed={favorite}
              onClick={() => onToggleFavorite(pose.id)}
            >
              <Heart size={15} fill={favorite ? 'currentColor' : 'none'} /> {favorite ? '已收藏' : '收藏'}
            </button>
            <button type="button" onClick={() => void copyShareLink()}>
              <Link2 size={15} /> 分享链接
            </button>
          </div>

          <p className="pose-detail-status" role="status">
            {status}
          </p>

          {related.length > 0 && (
            <div className="pose-related">
              <h3>相似推荐</h3>
              <div className="pose-related-grid">
                {related.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="pose-related-item"
                    title={`${item.id} ${item.name}`}
                    onClick={() => onSelectPose(item)}
                  >
                    <PoseThumb pose={item} compact />
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}

export default function PoseLibraryView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSeries = searchParams.get('series');
  const validSeries = seriesOptions.includes(initialSeries as typeof seriesOptions[number])
    ? (initialSeries as typeof seriesOptions[number])
    : '全部';

  const [series, setSeries] = useState<string>(validSeries);
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  const [selections, setSelections] = useState<Selections>({});
  const [advanced, setAdvanced] = useState(false);
  const [page, setPage] = useState(1);
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [customRecords, setCustomRecords] = useState<CustomPoseRecord[]>(() => loadCustomPoses());

  useEffect(() => {
    let active = true;
    void syncCustomPosesWithCloud().then((merged) => {
      if (active && merged) setCustomRecords(merged);
    });
    return () => { active = false; };
  }, []);
  const customPoses = useMemo(
    () => customRecords.map((rec, i) => customRecordToPose(rec, i)),
    [customRecords],
  );
  const allPoses = useMemo<Pose[]>(() => [...customPoses, ...poses], [customPoses]);

  const [detail, setDetail] = useState<Pose | null>(() => {
    const id = searchParams.get('pose');
    if (!id) return null;
    const initialAll = [...loadCustomPoses().map((r, i) => customRecordToPose(r, i)), ...poses];
    return initialAll.find(p => p.id.toLowerCase() === id.toLowerCase()) ?? null;
  });
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioInitialPose, setStudioInitialPose] = useState<Pose | null>(null);

  function openStudio(seedPose?: Pose | null) {
    setDetail(null);
    setStudioInitialPose(seedPose ?? null);
    setStudioOpen(true);
  }

  function handleCustomSaved() {
    setCustomRecords(loadCustomPoses());
  }

  function handleDeleteCustom(id: string) {
    setCustomRecords(removeCustomPose(id));
    setDetail(prev => (prev?.id === id ? null : prev));
  }

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }, [favorites]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (query.trim()) next.set('q', query.trim());
    if (series !== '全部') next.set('series', series);
    if (detail) next.set('pose', detail.id);
    setSearchParams(next, { replace: true });
  }, [query, series, detail, setSearchParams]);

  const words = useMemo(() => query.trim().toLowerCase().split(/\s+/).filter(Boolean), [query]);
  const selectedCount = useMemo(() => Object.values(selections).flat().length, [selections]);

  const matched = useMemo(() => {
    return allPoses.filter(pose => {
      if (words.length > 0 && !words.every(word => pose.searchText.includes(word))) return false;
      for (const { key } of filtersWithOptions) {
        const values = selections[key];
        if (values?.length && !values.some(value => pose.tags[key].includes(value))) return false;
      }
      return true;
    });
  }, [allPoses, words, selections]);

  const seriesCounts = useMemo(() => {
    const counts: Record<string, number> = {
      全部: matched.length,
      出片精选: 0,
      单人全身: 0,
      上半身: 0,
      双人互动: 0,
      我的自制: 0,
      已收藏: 0,
    };
    for (const pose of matched) {
      counts[pose.series] = (counts[pose.series] ?? 0) + 1;
      if (pose.group === '出片精选') counts['出片精选'] += 1;
      if (pose.isCustom) counts['我的自制'] += 1;
      if (favoriteSet.has(pose.id)) counts['已收藏'] += 1;
    }
    return counts;
  }, [matched, favoriteSet]);

  const result = useMemo(() => {
    if (series === '全部') return matched;
    if (series === '出片精选') return matched.filter(pose => pose.group === '出片精选');
    if (series === '我的自制') return matched.filter(pose => pose.isCustom);
    if (series === '已收藏') return matched.filter(pose => favoriteSet.has(pose.id));
    return matched.filter(pose => pose.series === series);
  }, [matched, series, favoriteSet]);

  const pages = Math.max(1, Math.ceil(result.length / pageSize));
  const safePage = Math.min(page, pages);
  const displayed = useMemo(() => result.slice((safePage - 1) * pageSize, safePage * pageSize), [result, safePage]);

  function toggleFavorite(id: string) {
    setFavorites(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  }

  function toggle(key: keyof Selections, value: string) {
    setSelections(previous => {
      const values = previous[key] ?? [];
      return { ...previous, [key]: values.includes(value) ? values.filter(item => item !== value) : [...values, value] };
    });
    setPage(1);
  }

  function clear() {
    setQuery('');
    setSeries('全部');
    setSelections({});
    setPage(1);
  }

  function paginate(next: number) {
    setPage(next);
    document.getElementById('pose-results')?.scrollIntoView({ block: 'start' });
  }

  const detailIndex = detail ? result.findIndex(item => item.id === detail.id) : -1;

  function navigateDetail(delta: -1 | 1) {
    if (!detail || result.length === 0) return;
    const current = detailIndex >= 0 ? detailIndex : 0;
    const nextIndex = (current + delta + result.length) % result.length;
    setDetail(result[nextIndex]);
  }

  return (
    <main className="pose-library">
      <ToolHeader
        activeTool="poses"
        actions={
          <button
            type="button"
            className="tool-header-primary-btn"
            onClick={() => openStudio(null)}
          >
            <Sparkles size={14} /> 3D 自由调姿工坊
          </button>
        }
      />

      <div className="pose-inner">
        <section className="pose-hero" aria-labelledby="pose-title">
          <div className="pose-hero-copy">
            <h1 id="pose-title">姿势参考库</h1>
            <p>
              {poses.length} 组零重复原创 3D 哑光雕塑素模姿势（涵盖出片精选、高定曲线、城市街拍、室内松弛、杂志大片、职场外景、肖像手势与双人叙事），列表秒开，点击进入 360° 实时 3D 交互与 5 种 ControlNet 参考输出。
            </p>
            <label className="pose-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                aria-label="搜索姿势"
                placeholder="搜索编号、场景或动作（如 C001、街拍、杂志、窗边、双人）"
                value={query}
                onChange={event => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
              />
            </label>
          </div>
          <div
            className="pose-hero-image pose-hero-studio-entry"
            role="button"
            tabIndex={0}
            aria-label="打开 3D 自由调姿工坊，自由增减人物和调整姿态"
            onClick={() => openStudio(null)}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openStudio(null);
              }
            }}
          >
            <div className="pose-hero-cards" aria-hidden="true">
              {['C005', 'C007', 'C289'].map(id => (
                <div key={id} className="pose-hero-card">
                  <img src={`/poses/thumbs/${id}.webp`} alt="" />
                </div>
              ))}
            </div>
            <div className="pose-hero-studio-bar">
              <div className="pose-hero-studio-meta">
                <span className="pose-hero-studio-badge">
                  <Sparkles size={12} /> 免费开放
                </span>
                <strong>3D 自由调姿工坊</strong>
                <small>自由增减人物（1~4人）· 关节骨骼摆姿 · 导出 5 种参考图</small>
              </div>
              <span className="pose-hero-studio-cta">
                开始摆姿 <ArrowUpRight size={15} />
              </span>
            </div>
          </div>
        </section>

        <section id="pose-results" className="pose-results" aria-label="姿势清单">
          <div className="pose-series" aria-label="系列">
            {seriesOptions.map(option => (
              <button
                key={option}
                type="button"
                aria-pressed={series === option}
                onClick={() => {
                  setSeries(option);
                  setPage(1);
                }}
              >
                {option}
                <span>{seriesCounts[option] ?? 0}</span>
              </button>
            ))}
          </div>

          <div className="pose-result-header">
            <p role="status">
              <strong>{result.length}</strong> / {allPoses.length} 个姿势
            </p>
            <div className="pose-toolbar-right">
              <button
                className="pose-filter-toggle"
                type="button"
                aria-expanded={advanced}
                aria-controls="pose-advanced"
                onClick={() => setAdvanced(!advanced)}
              >
                <SlidersHorizontal size={16} /> 更多筛选 {selectedCount > 0 && <span>{selectedCount}</span>}
              </button>
            </div>
          </div>

          <fieldset className="pose-quick">
            <legend>姿态</legend>
            <div className="pose-filter-options">
              {filtersWithOptions[0].options.map(value => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={selections.stance?.includes(value) ?? false}
                  onClick={() => toggle('stance', value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </fieldset>

          <div id="pose-advanced" className="pose-advanced" hidden={!advanced}>
            {filtersWithOptions.slice(1).map(({ key, label, options }) => (
              <fieldset key={key} className="pose-facet">
                <legend>{label}</legend>
                <div className="pose-filter-options">
                  {options.map(value => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={selections[key]?.includes(value) ?? false}
                      onClick={() => toggle(key, value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          {(selectedCount > 0 || query || series !== '全部') && (
            <div className="pose-active-filters">
              {filtersWithOptions.flatMap(({ key }) =>
                (selections[key] ?? []).map(value => (
                  <button
                    type="button"
                    key={`${key}-${value}`}
                    onClick={() => toggle(key, value)}
                    aria-label={`移除 ${value} 筛选`}
                  >
                    {value}
                    <X size={13} />
                  </button>
                )),
              )}
              <button type="button" className="pose-clear" onClick={clear}>
                清空筛选
              </button>
            </div>
          )}

          {displayed.length ? (
            <div className="pose-grid">
              {displayed.map(pose => (
                <PoseCard
                  key={pose.id}
                  pose={pose}
                  favorite={favoriteSet.has(pose.id)}
                  onToggleFavorite={toggleFavorite}
                  onOpen={openedPose => setDetail(openedPose)}
                  onEditCustom={target => openStudio(target)}
                  onDeleteCustom={handleDeleteCustom}
                />
              ))}
            </div>
          ) : (
            <div className="pose-empty">
              <Search size={28} />
              <h2>
                {series === '我的自制'
                  ? '还没有保存任何自制姿势'
                  : series === '已收藏'
                    ? '还没有收藏任何姿势'
                    : '没有找到符合条件的姿势'}
              </h2>
              {series === '我的自制' ? (
                <button type="button" onClick={() => openStudio(null)}>
                  打开 3D 自由调姿工坊
                </button>
              ) : (
                <button type="button" onClick={clear}>
                  查看全部姿势
                </button>
              )}
            </div>
          )}

          {pages > 1 && (
            <nav className="pose-pagination" aria-label="姿势分页">
              <button type="button" disabled={safePage === 1} onClick={() => paginate(safePage - 1)}>
                <ChevronLeft size={17} /> 上一页
              </button>
              <span>
                第 {safePage} / {pages} 页
              </span>
              <button type="button" disabled={safePage === pages} onClick={() => paginate(safePage + 1)}>
                下一页 <ChevronRight size={17} />
              </button>
            </nav>
          )}
        </section>
      </div>

      {detail && (
        <PoseDetail
          key={detail.id}
          pose={detail}
          indexInList={detailIndex}
          totalInList={result.length}
          favorite={favoriteSet.has(detail.id)}
          onToggleFavorite={toggleFavorite}
          onNavigate={navigateDetail}
          onSelectPose={nextPose => setDetail(nextPose)}
          onOpenInStudio={target => openStudio(target)}
          onClose={() => setDetail(null)}
        />
      )}

      {studioOpen && (
        <Suspense fallback={null}>
          <PoseStudioModal
            key={studioInitialPose?.id ?? 'custom-studio'}
            initialPose={studioInitialPose}
            onSaved={handleCustomSaved}
            onClose={() => setStudioOpen(false)}
          />
        </Suspense>
      )}
    </main>
  );
}
