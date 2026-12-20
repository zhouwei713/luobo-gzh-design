import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FlipHorizontal2,
  Grid3X3,
  Image as ImageIcon,
  Layers,
  Move,
  Plus,
  Rotate3D,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { poses, views, type Pose, type PoseDisplayMode, type PoseView } from './catalog';
import {
  compressBlobToThumb,
  loadCustomPoses,
  nextCustomPoseId,
  upsertCustomPose,
  type CustomPoseRecord,
} from './customPoses';
import { getRigSceneSpec, type BoneMap, type BoneShortName, type FigurePoseSpec, type IKTargetSpec, type RigSceneSpec } from './poseRig';
import type { PoseGizmoMode, PoseStage3DHandle } from './PoseStage3D';

const PoseStage3D = lazy(() => import('./PoseStage3D'));

const angleOptions = Object.entries(views) as [PoseView, string][];

const MODE_OPTIONS: { id: PoseDisplayMode; label: string }[] = [
  { id: 'clay', label: '哑光素模' },
  { id: 'depth', label: '深度图' },
  { id: 'normal', label: '法线图' },
  { id: 'line', label: '线稿' },
  { id: 'openpose', label: 'OpenPose' },
];

type PlinthPresetId = 'none' | 'mat' | 'stool' | 'highStool' | 'tatami' | 'daybed';

const PLINTH_PRESETS: { id: PlinthPresetId; label: string; plinth?: { pos: [number, number, number]; size: [number, number, number] } }[] = [
  { id: 'none', label: '无底座' },
  { id: 'mat', label: '薄地垫', plinth: { pos: [0, 0.04, 0], size: [1.15, 0.08, 1.85] } },
  { id: 'stool', label: '坐凳', plinth: { pos: [0, 0.22, -0.04], size: [0.56, 0.44, 0.44] } },
  { id: 'highStool', label: '高凳', plinth: { pos: [0, 0.34, -0.04], size: [0.44, 0.68, 0.44] } },
  { id: 'tatami', label: '矮榻', plinth: { pos: [0, 0.18, 0], size: [1.35, 0.36, 0.90] } },
  { id: 'daybed', label: '卧榻', plinth: { pos: [0, 0.18, 0], size: [1.85, 0.36, 0.85] } },
];

type BoneGroupId = 'torso' | 'arms' | 'legs';

const BONE_GROUPS: Record<BoneGroupId, { label: string; bones: { key: BoneShortName; name: string }[] }> = {
  torso: {
    label: '头与躯干',
    bones: [
      { key: 'Head', name: '头部' },
      { key: 'Neck', name: '颈部' },
      { key: 'Spine1', name: '胸椎' },
      { key: 'Spine', name: '腰椎' },
      { key: 'Hips', name: '骨盆' },
    ],
  },
  arms: {
    label: '双臂',
    bones: [
      { key: 'LeftArm', name: '左大臂' },
      { key: 'LeftForeArm', name: '左前臂' },
      { key: 'RightArm', name: '右大臂' },
      { key: 'RightForeArm', name: '右前臂' },
    ],
  },
  legs: {
    label: '双腿',
    bones: [
      { key: 'LeftUpLeg', name: '左大腿' },
      { key: 'LeftLeg', name: '左小腿' },
      { key: 'RightUpLeg', name: '右大腿' },
      { key: 'RightLeg', name: '右小腿' },
    ],
  },
};

const QUICK_CLIPS: { id: NonNullable<FigurePoseSpec['clip']>; label: string; clipTime: number }[] = [
  { id: 'idle', label: '自然站立', clipTime: 0.1 },
  { id: 'walk', label: '行走步态', clipTime: 0.25 },
  { id: 'run', label: '奔跑动态', clipTime: 0.2 },
  { id: 'sad_pose', label: '低落情绪', clipTime: 0.2 },
  { id: 'sneak_pose', label: '前倾潜行', clipTime: 0.2 },
];

function cloneFigure(fig: FigurePoseSpec): FigurePoseSpec {
  return {
    ...fig,
    position: fig.position ? [...fig.position] as [number, number, number] : [0, 0, 0],
    bones: fig.bones
      ? Object.fromEntries(
          Object.entries(fig.bones).map(([k, v]) => [k, v ? [...v] as [number, number, number] : [0, 0, 0]]),
        ) as BoneMap
      : {},
    ik: fig.ik ? fig.ik.map(item => ({ ...item, target: [...item.target] as [number, number, number], pole: [...item.pole] as [number, number, number] })) : undefined,
  };
}

function makeDefaultFigure(offsetX = 0): FigurePoseSpec {
  return {
    position: [offsetX, 0, 0],
    yaw: 0,
    scale: 1,
    clip: 'idle',
    clipTime: 0.1,
    autoGround: true,
    bones: {},
  };
}

function detectPlinthPreset(plinth?: { pos: [number, number, number]; size: [number, number, number] }): PlinthPresetId {
  if (!plinth) return 'none';
  const h = plinth.size[1];
  const w = plinth.size[0];
  if (h <= 0.14) return 'mat';
  if (h >= 0.6) return 'highStool';
  if (w >= 1.55) return 'daybed';
  if (w >= 1.0) return 'tatami';
  return 'stool';
}

export interface PoseStudioModalProps {
  initialPose?: Pose | null;
  onSaved?: (saved: CustomPoseRecord) => void;
  onClose: () => void;
}

export default function PoseStudioModal({ initialPose, onSaved, onClose }: PoseStudioModalProps) {
  const modalRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<PoseStage3DHandle>(null);

  const initialSpec = useMemo<RigSceneSpec>(() => {
    if (initialPose) {
      return getRigSceneSpec(initialPose);
    }
    return {
      figures: [makeDefaultFigure(0)],
      cameraTargetY: 0.94,
      cameraDist: 3.95,
    };
  }, [initialPose]);

  const [figures, setFigures] = useState<FigurePoseSpec[]>(() => initialSpec.figures.map(cloneFigure));
  const [activeIdx, setActiveIdx] = useState(0);
  const [plinthPreset, setPlinthPreset] = useState<PlinthPresetId>(() => detectPlinthPreset(initialSpec.plinth));
  const [customPlinth, setCustomPlinth] = useState(initialSpec.plinth);
  const [view, setView] = useState<PoseView>(initialPose?.view ?? 'front');
  const [mode, setMode] = useState<PoseDisplayMode>('clay');
  const [mirror, setMirror] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [gizmoMode, setGizmoMode] = useState<PoseGizmoMode>('drag');
  const [boneGroup, setBoneGroup] = useState<BoneGroupId>('torso');
  const [importPoseId, setImportPoseId] = useState(initialPose && !initialPose.isCustom ? initialPose.id : '');
  const [editingCustomId, setEditingCustomId] = useState<string | null>(initialPose?.isCustom ? initialPose.id : null);
  const [poseName, setPoseName] = useState<string>(initialPose?.isCustom ? initialPose.name : '');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const dialog = modalRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const safeIdx = Math.min(activeIdx, Math.max(0, figures.length - 1));
  const currentFig = figures[safeIdx] ?? makeDefaultFigure(0);

  const sceneSpec = useMemo<RigSceneSpec>(() => {
    const activePlinth =
      plinthPreset === 'none'
        ? undefined
        : PLINTH_PRESETS.find(p => p.id === plinthPreset)?.plinth ?? customPlinth;
    const dist = figures.length >= 3 ? 4.85 : figures.length === 2 ? 4.25 : 3.85;
    return {
      figures,
      plinth: activePlinth,
      cameraTargetY: 0.94,
      cameraDist: dist,
    };
  }, [figures, plinthPreset, customPlinth]);

  function updateCurrentFigure(updater: (prev: FigurePoseSpec) => FigurePoseSpec) {
    setFigures(prev => prev.map((fig, idx) => (idx === safeIdx ? updater(fig) : fig)));
  }

  function updatePosition(axis: 0 | 1 | 2, val: number) {
    updateCurrentFigure(fig => {
      const pos: [number, number, number] = [...(fig.position ?? [0, 0, 0])];
      pos[axis] = val;
      return {
        ...fig,
        position: pos,
        autoGround: axis === 1 ? false : fig.autoGround,
      };
    });
  }

  function updateBone(bone: BoneShortName, axis: 0 | 1 | 2, val: number) {
    updateCurrentFigure(fig => {
      const nextBones: BoneMap = { ...(fig.bones ?? {}) };
      const cur: [number, number, number] = [...(nextBones[bone] ?? [0, 0, 0])];
      cur[axis] = val;
      nextBones[bone] = cur;
      // Clear conflicting limb IK when user manually drags arm or leg bone sliders
      const nextIk = fig.ik
        ? fig.ik.filter(item => {
            if ((bone === 'LeftArm' || bone === 'LeftForeArm') && item.limb === 'leftArm') return false;
            if ((bone === 'RightArm' || bone === 'RightForeArm') && item.limb === 'rightArm') return false;
            if ((bone === 'LeftUpLeg' || bone === 'LeftLeg') && item.limb === 'leftLeg') return false;
            if ((bone === 'RightUpLeg' || bone === 'RightLeg') && item.limb === 'rightLeg') return false;
            return true;
          })
        : fig.ik;
      return { ...fig, bones: nextBones, ik: nextIk?.length ? nextIk : undefined };
    });
  }

  function handleLimbIKChange(figIdx: number, nextIk: IKTargetSpec) {
    setFigures(prev =>
      prev.map((fig, idx) => {
        if (idx !== figIdx) return fig;
        const others = (fig.ik ?? []).filter(item => item.limb !== nextIk.limb);
        return {
          ...fig,
          ik: [...others, nextIk],
        };
      }),
    );
  }

  function handleBoneDragChange(figIdx: number, bone: BoneShortName, degs: [number, number, number]) {
    setFigures(prev =>
      prev.map((fig, idx) => {
        if (idx !== figIdx) return fig;
        const nextIk = fig.ik
          ? fig.ik.filter(item => {
              if ((bone === 'LeftArm' || bone === 'LeftForeArm') && item.limb === 'leftArm') return false;
              if ((bone === 'RightArm' || bone === 'RightForeArm') && item.limb === 'rightArm') return false;
              if ((bone === 'LeftUpLeg' || bone === 'LeftLeg') && item.limb === 'leftLeg') return false;
              if ((bone === 'RightUpLeg' || bone === 'RightLeg') && item.limb === 'rightLeg') return false;
              return true;
            })
          : fig.ik;
        return {
          ...fig,
          bones: {
            ...(fig.bones ?? {}),
            [bone]: degs,
          },
          ik: nextIk?.length ? nextIk : undefined,
        };
      }),
    );
  }

  function handlePositionDragChange(figIdx: number, pos: [number, number, number], disableAutoGround: boolean) {
    setFigures(prev =>
      prev.map((fig, idx) => {
        if (idx !== figIdx) return fig;
        return {
          ...fig,
          position: pos,
          autoGround: disableAutoGround ? false : fig.autoGround,
        };
      }),
    );
  }

  function handleYawDragChange(figIdx: number, nextYaw: number) {
    setFigures(prev =>
      prev.map((fig, idx) => (idx === figIdx ? { ...fig, yaw: nextYaw } : fig)),
    );
  }

  function addFigure() {
    if (figures.length >= 4) {
      setStatus('最多支持同时摆放 4 个人物');
      return;
    }
    const offsets = [0, 0.52, -0.52, 0.96];
    const nextX = offsets[figures.length] ?? figures.length * 0.48;
    setFigures(prev => {
      const next = [...prev];
      // If going from 1 to 2 figures and first figure is centered, nudge figure 1 slightly left
      if (next.length === 1 && Math.abs(next[0].position?.[0] ?? 0) < 0.08) {
        const p0: [number, number, number] = [...(next[0].position ?? [0, 0, 0])];
        p0[0] = -0.34;
        next[0] = { ...next[0], position: p0 };
        next.push(makeDefaultFigure(0.34));
      } else {
        next.push(makeDefaultFigure(nextX));
      }
      return next;
    });
    setActiveIdx(figures.length);
    setStatus(`已添加人物 ${figures.length + 1}`);
  }

  function duplicateFigure() {
    if (figures.length >= 4) {
      setStatus('最多支持同时摆放 4 个人物');
      return;
    }
    const copy = cloneFigure(currentFig);
    const pos: [number, number, number] = [...(copy.position ?? [0, 0, 0])];
    pos[0] = Math.min(1.4, Number((pos[0] + 0.45).toFixed(2)));
    copy.position = pos;
    setFigures(prev => [...prev, copy]);
    setActiveIdx(figures.length);
    setStatus(`已复制为人物 ${figures.length + 1}`);
  }

  function removeCurrentFigure() {
    if (figures.length <= 1) return;
    setFigures(prev => prev.filter((_, idx) => idx !== safeIdx));
    setActiveIdx(Math.max(0, safeIdx - 1));
    setStatus('已移除当前人物');
  }

  function applyLibraryPoseToScene(poseId: string) {
    setImportPoseId(poseId);
    const target = poses.find(p => p.id === poseId);
    if (!target) return;
    const spec = getRigSceneSpec(target);
    setFigures(spec.figures.map(cloneFigure));
    setActiveIdx(0);
    setCustomPlinth(spec.plinth);
    setPlinthPreset(detectPlinthPreset(spec.plinth));
    setView(target.view);
    setStatus(`已载入「${target.id} ${target.name}」作为起点，可自由增减人物或调整骨骼`);
  }

  function resetCurrentFigure() {
    updateCurrentFigure(fig => ({
      ...makeDefaultFigure(fig.position?.[0] ?? 0),
    }));
    setStatus(`已重置人物 ${safeIdx + 1} 为自然站立`);
  }

  function resetAll() {
    setFigures([makeDefaultFigure(0)]);
    setActiveIdx(0);
    setPlinthPreset('none');
    setCustomPlinth(undefined);
    setView('front');
    setMirror(false);
    stageRef.current?.resetCamera();
    setStatus('已重置整个 3D 舞台');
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
    link.download = `custom-pose-${figures.length}p-${view}-${mode}${mirror ? '-mirror' : ''}.png`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatus('已导出自定义姿势高清 PNG');
  }

  async function savePoseToLibrary(asNew = false) {
    if (saving) return;
    setSaving(true);
    try {
      const existing = loadCustomPoses();
      const targetId = !asNew && editingCustomId ? editingCustomId : nextCustomPoseId(existing);
      const defaultTitle =
        figures.length >= 2
          ? `我的${figures.length}人互动 ${targetId}`
          : `我的自定义姿势 ${targetId}`;
      const finalName = poseName.trim() || defaultTitle;

      let thumbDataUrl = '';
      const blob = await stageRef.current?.exportPng(mirror);
      if (blob) {
        thumbDataUrl = await compressBlobToThumb(blob);
      }

      const record: CustomPoseRecord = {
        id: targetId,
        name: finalName,
        view,
        rig: {
          figures: figures.map(cloneFigure),
          plinth: sceneSpec.plinth,
          cameraTargetY: sceneSpec.cameraTargetY,
          cameraDist: sceneSpec.cameraDist,
        },
        thumbDataUrl,
        updatedAt: Date.now(),
      };

      const { ok } = upsertCustomPose(record);
      if (!ok) {
        setStatus('保存失败：浏览器本地存储空间不足，请删除部分旧自制姿势后重试。');
        return;
      }
      setEditingCustomId(record.id);
      setPoseName(record.name);
      onSaved?.(record);
      setStatus(`已保存「${record.name}」到页面「我的自制」列表，可随时继续修改或使用`);
    } finally {
      setSaving(false);
    }
  }

  async function copySceneJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(sceneSpec, null, 2));
      setStatus('3D 场景骨骼配方 JSON 已复制');
    } catch {
      setStatus('复制权限不可用，请重试。');
    }
  }

  const posX = currentFig.position?.[0] ?? 0;
  const posY = currentFig.position?.[1] ?? 0;
  const posZ = currentFig.position?.[2] ?? 0;
  const yaw = currentFig.yaw ?? 0;
  const scale = currentFig.scale ?? 1;
  const autoGround = currentFig.autoGround ?? posY === 0;

  return (
    <dialog
      ref={modalRef}
      className="pose-dialog pose-studio-dialog"
      aria-labelledby="pose-studio-title"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pose-dialog-body pose-studio-body">
        <button type="button" className="pose-detail-close" onClick={onClose} aria-label="关闭 3D 自由调姿工坊">
          <X size={18} />
        </button>

        <div className={`pose-detail-visual${mode === 'depth' || mode === 'openpose' ? ' is-depth' : ''}`}>
          <Suspense fallback={<div className="pose-3d-overlay">正在加载 3D 自由调姿引擎…</div>}>
            <PoseStage3D
              ref={stageRef}
              customSpec={sceneSpec}
              view={view}
              mode={mode}
              mirror={mirror}
              showGrid={showGrid}
              activeFigureIndex={safeIdx}
              preserveCamera
              gizmoMode={gizmoMode}
              onLimbIKChange={handleLimbIKChange}
              onBoneChange={handleBoneDragChange}
              onPositionChange={handlePositionDragChange}
              onYawChange={handleYawDragChange}
            />
          </Suspense>

          <div className="pose-stage-bar" role="toolbar" aria-label="画布工具">
            <button
              type="button"
              aria-pressed={gizmoMode === 'drag'}
              onClick={() => setGizmoMode(gizmoMode === 'drag' ? 'off' : 'drag')}
            >
              <Move size={13} /> 拖拽摆姿
            </button>
            <button
              type="button"
              aria-pressed={gizmoMode === 'rotate'}
              onClick={() => setGizmoMode(gizmoMode === 'rotate' ? 'off' : 'rotate')}
            >
              <Rotate3D size={13} /> 三轴旋转
            </button>
            <button type="button" onClick={() => stageRef.current?.resetCamera()}>
              <RotateCcw size={13} /> 重置视角
            </button>
            <button type="button" aria-pressed={mirror} onClick={() => setMirror(!mirror)}>
              <FlipHorizontal2 size={13} /> 镜像
            </button>
            <button type="button" aria-pressed={showGrid} onClick={() => setShowGrid(!showGrid)}>
              <Grid3X3 size={13} /> 三分线
            </button>
            <button
              type="button"
              aria-pressed={mode === 'silhouette'}
              onClick={() => setMode(mode === 'silhouette' ? 'clay' : 'silhouette')}
            >
              <Layers size={13} /> 剪影
            </button>
          </div>
        </div>

        <div className="pose-detail-side pose-studio-side">
          <div className="pose-studio-head">
            <p className="pose-detail-kicker">
              <Sparkles size={13} /> 免费开放 · 实时 3D 骨骼摆姿
            </p>
            <h2 id="pose-studio-title">3D 自由调姿工坊</h2>
          </div>

          {/* 1. 从 323 姿势库导入起点 */}
          <div className="pose-studio-section">
            <div className="pose-studio-sec-head">
              <span>快速载入动作模板</span>
              <button type="button" className="pose-studio-link-btn" onClick={resetAll}>
                清空重置
              </button>
            </div>
            <select
              className="pose-studio-select"
              aria-label="从姿势库导入基础动作"
              value={importPoseId}
              onChange={e => applyLibraryPoseToScene(e.target.value)}
            >
              <option value="">— 从 323 组姿势库选择任意动作作为起点 —</option>
              {poses.map(p => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.name}（{p.group}）
                </option>
              ))}
            </select>
          </div>

          {/* 2. 人物管理（1~4人自由增减） */}
          <div className="pose-studio-section">
            <div className="pose-studio-sec-head">
              <span>
                <Users size={13} /> 舞台人物（{figures.length} / 4）
              </span>
              <div className="pose-studio-btn-group">
                <button type="button" className="pose-studio-mini-btn is-brand" onClick={addFigure} disabled={figures.length >= 4}>
                  <UserPlus size={12} /> 添加人物
                </button>
                <button type="button" className="pose-studio-mini-btn" onClick={duplicateFigure} disabled={figures.length >= 4}>
                  <Plus size={12} /> 复制
                </button>
                <button
                  type="button"
                  className="pose-studio-mini-btn is-danger"
                  onClick={removeCurrentFigure}
                  disabled={figures.length <= 1}
                  title="删除当前人物"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>

            <div className="pose-studio-pills" role="tablist" aria-label="选择编辑人物">
              {figures.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={idx === safeIdx}
                  className={`pose-studio-pill${idx === safeIdx ? ' is-active' : ''}`}
                  onClick={() => setActiveIdx(idx)}
                >
                  人物 {idx + 1}
                </button>
              ))}
            </div>

            {/* 底座道具 */}
            <div className="pose-studio-subrow">
              <span className="pose-studio-sublabel">底座道具</span>
              <div className="pose-studio-pills is-compact">
                {PLINTH_PRESETS.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={plinthPreset === item.id}
                    className={`pose-studio-pill${plinthPreset === item.id ? ' is-active' : ''}`}
                    onClick={() => setPlinthPreset(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 基础动作底模 */}
            <div className="pose-studio-subrow">
              <span className="pose-studio-sublabel">人物 {safeIdx + 1} 底模</span>
              <div className="pose-studio-pills is-compact">
                {QUICK_CLIPS.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={(currentFig.clip ?? 'idle') === c.id}
                    className={`pose-studio-pill${(currentFig.clip ?? 'idle') === c.id ? ' is-active' : ''}`}
                    onClick={() =>
                      updateCurrentFigure(fig => ({
                        ...fig,
                        clip: c.id,
                        clipTime: c.clipTime,
                        ik: undefined,
                      }))
                    }
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. 当前人物空间位置与朝向 */}
          <div className="pose-studio-section">
            <div className="pose-studio-sec-head">
              <span>人物 {safeIdx + 1} 位置与朝向</span>
              <label className="pose-studio-check">
                <input
                  type="checkbox"
                  checked={autoGround}
                  onChange={e => updateCurrentFigure(fig => ({ ...fig, autoGround: e.target.checked }))}
                />
                自动贴地
              </label>
            </div>
            <div className="pose-studio-grid-2">
              <label className="pose-studio-slider">
                <span>左右 X ({posX.toFixed(2)})</span>
                <input type="range" min={-1.5} max={1.5} step={0.02} value={posX} onChange={e => updatePosition(0, Number(e.target.value))} />
              </label>
              <label className="pose-studio-slider">
                <span>前后 Z ({posZ.toFixed(2)})</span>
                <input type="range" min={-1.2} max={1.2} step={0.02} value={posZ} onChange={e => updatePosition(2, Number(e.target.value))} />
              </label>
              <label className="pose-studio-slider">
                <span>高度 Y ({posY.toFixed(2)})</span>
                <input type="range" min={-0.9} max={0.6} step={0.02} value={posY} onChange={e => updatePosition(1, Number(e.target.value))} />
              </label>
              <label className="pose-studio-slider">
                <span>转身 ({yaw}°)</span>
                <input type="range" min={-180} max={180} step={2} value={yaw} onChange={e => updateCurrentFigure(fig => ({ ...fig, yaw: Number(e.target.value) }))} />
              </label>
              <label className="pose-studio-slider is-wide">
                <span>身高比例 ({Math.round(scale * 100)}%)</span>
                <input type="range" min={0.84} max={1.16} step={0.01} value={scale} onChange={e => updateCurrentFigure(fig => ({ ...fig, scale: Number(e.target.value) }))} />
              </label>
            </div>
          </div>

          {/* 4. 骨骼关节精调 */}
          <div className="pose-studio-section">
            <div className="pose-studio-sec-head">
              <span>骨骼关节微调</span>
              <button type="button" className="pose-studio-link-btn" onClick={resetCurrentFigure}>
                重置人物 {safeIdx + 1}
              </button>
            </div>
            <div className="pose-studio-pills" role="tablist" aria-label="骨骼部位分组">
              {(Object.entries(BONE_GROUPS) as [BoneGroupId, { label: string }][]).map(([id, g]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={boneGroup === id}
                  className={`pose-studio-pill${boneGroup === id ? ' is-active' : ''}`}
                  onClick={() => setBoneGroup(id)}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <div className="pose-studio-bones">
              {BONE_GROUPS[boneGroup].bones.map(({ key, name }) => {
                const cur = currentFig.bones?.[key] ?? [0, 0, 0];
                return (
                  <div key={key} className="pose-studio-bone-row">
                    <div className="pose-studio-bone-title">
                      <strong>{name}</strong>
                      <span>
                        {cur[0]}° / {cur[1]}° / {cur[2]}°
                      </span>
                    </div>
                    <div className="pose-studio-axes">
                      {(['前倾 X', '扭转 Y', '侧摆 Z'] as const).map((axisLabel, axisIdx) => (
                        <label key={axisLabel} className="pose-studio-axis">
                          <span>{axisLabel}</span>
                          <input
                            type="range"
                            min={-120}
                            max={120}
                            step={2}
                            value={cur[axisIdx]}
                            onChange={e => updateBone(key, axisIdx as 0 | 1 | 2, Number(e.target.value))}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5. 保存到页面（我的自制） */}
          <div className="pose-studio-section pose-studio-save-box">
            <div className="pose-studio-sec-head">
              <span>
                <Save size={13} /> 保存到页面（我的自制）
              </span>
              {editingCustomId && <span className="pose-studio-editing-tag">编辑中 · {editingCustomId}</span>}
            </div>
            <div className="pose-studio-save-row">
              <input
                type="text"
                className="pose-studio-name-input"
                aria-label="自定义姿势名称"
                placeholder="给姿势起个名字（如：双人街拍互动）"
                maxLength={36}
                value={poseName}
                onChange={e => setPoseName(e.target.value)}
              />
              <button
                type="button"
                className="pose-studio-save-btn"
                disabled={saving}
                onClick={() => void savePoseToLibrary(false)}
              >
                <Save size={14} /> {saving ? '保存中…' : editingCustomId ? '保存修改' : '保存到页面'}
              </button>
              {editingCustomId && (
                <button
                  type="button"
                  className="pose-studio-mini-btn"
                  disabled={saving}
                  onClick={() => void savePoseToLibrary(true)}
                >
                  另存为新
                </button>
              )}
            </div>
          </div>

          {/* 6. ControlNet 输出模式 & 机位 & 导出 */}
          <div className="pose-mode-tabs" role="tablist" aria-label="ControlNet 参考输出模式">
            {MODE_OPTIONS.map(opt => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={mode === opt.id}
                onClick={() => {
                  setMode(opt.id);
                  setStatus('');
                }}
              >
                {opt.label}
              </button>
            ))}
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

          <div className="pose-detail-actions">
            <button type="button" className="is-primary" onClick={() => void copyImage()}>
              <ImageIcon size={15} /> 复制高清参考图
            </button>
            <button type="button" onClick={() => void downloadPng()}>
              <Download size={15} /> 下载原图 PNG
            </button>
            <button type="button" onClick={() => void copySceneJson()}>
              <Copy size={15} /> 复制场景 JSON
            </button>
          </div>

          {status && (
            <p className="pose-detail-status" role="status">
              {status}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
