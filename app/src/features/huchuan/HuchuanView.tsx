import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  createItemApi,
  deleteItemApi,
  getItemDownloadUrl,
  joinSpaceApi,
  listItemsApi,
  type HuchuanItem,
  type HuchuanItemType,
} from './api';
import './huchuan.css';

type FilterType = 'all' | HuchuanItemType;

interface DialogState {
  title: string;
  message: string;
  confirmText: string;
  cancelText?: string;
  mark: string;
  danger?: boolean;
  onConfirm: () => void;
}

const LAST_SPACE_KEY = 'huchuan_last_space';

const TYPE_LABELS: Record<HuchuanItemType, string> = {
  text: '文字',
  link: '链接',
  image: '图片',
  file: '文件',
};

function cleanFileTitle(name: string): string {
  const base = String(name || '').replace(/\.[^.]+$/, '');
  return (
    base
      .replace(/[_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 42) || '未命名素材'
  );
}

function formatFileSize(size: number | null): string {
  if (size == null || !Number.isFinite(size)) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export default function HuchuanView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSpace = (
    searchParams.get('space') ||
    (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(LAST_SPACE_KEY) : '') ||
    ''
  ).trim();

  const [spaceInput, setSpaceInput] = useState(initialSpace);
  const [activeSpace, setActiveSpace] = useState('');
  const [ttlHours, setTtlHours] = useState(24);
  const [items, setItems] = useState<HuchuanItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [searchKeyword, setSearchKeyword] = useState('');

  const [composeType, setComposeType] = useState<HuchuanItemType>('text');
  const [composeTitle, setComposeTitle] = useState('');
  const [composeText, setComposeText] = useState('');
  const [composeUrl, setComposeUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [dialog, setDialog] = useState<DialogState | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number>(0);

  const showToast = useCallback((message: string) => {
    window.clearTimeout(toastTimerRef.current);
    setToastMsg(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg('');
    }, 1800);
  }, []);

  useEffect(() => {
    return () => window.clearTimeout(toastTimerRef.current);
  }, []);

  const loadItems = useCallback(async (spaceId: string) => {
    setErrorMsg('');
    setLoading(true);
    try {
      const list = await listItemsApi(spaceId);
      setItems(list);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  const joinSpace = useCallback(
    async (rawCode?: string, silentToast = false) => {
      setErrorMsg('');
      const code = (rawCode ?? spaceInput).trim();
      if (!code) {
        setErrorMsg('请输入访问码');
        return;
      }

      setLoading(true);
      try {
        const result = await joinSpaceApi(code);
        setActiveSpace(result.spaceId);
        setSpaceInput(result.spaceId);
        if (result.ttlHours) setTtlHours(result.ttlHours);
        try {
          sessionStorage.setItem(LAST_SPACE_KEY, result.spaceId);
        } catch {
          /* ignore storage quota errors */
        }
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('space', result.spaceId);
            return next;
          },
          { replace: true }
        );
        const list = await listItemsApi(result.spaceId);
        setItems(list);
        if (!silentToast) showToast('已进入空间');
      } catch (error) {
        setErrorMsg(error instanceof Error ? error.message : '网络异常，请确认服务已启动');
      } finally {
        setLoading(false);
      }
    },
    [spaceInput, setSearchParams, showToast]
  );

  useEffect(() => {
    if (initialSpace) {
      void joinSpace(initialSpace, true);
    }
    // Run only once on mount for deep-linked or remembered space
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetComposer = () => {
    setComposeTitle('');
    setComposeText('');
    setComposeUrl('');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSelectFile = (file: File | null) => {
    setSelectedFile(file);
    if (file) {
      setComposeTitle(cleanFileTitle(file.name));
    }
  };

  const handleDropFile = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    const file = event.dataTransfer.files?.[0] || null;
    if (!file) return;
    if (composeType === 'image' && !file.type.startsWith('image/')) {
      setComposeType('file');
    }
    handleSelectFile(file);
  };

  const handleUpload = async () => {
    setErrorMsg('');
    const targetSpace = (activeSpace || spaceInput).trim();
    if (!targetSpace) {
      setErrorMsg('请先输入访问码进入空间');
      return;
    }

    const title = composeTitle.trim();
    const text = composeText.trim();
    const url = composeUrl.trim();

    if (composeType === 'text' && !text) {
      setErrorMsg('请输入文字内容');
      return;
    }
    if (composeType === 'link' && !url) {
      setErrorMsg('请输入链接地址');
      return;
    }
    if ((composeType === 'image' || composeType === 'file') && !selectedFile) {
      setErrorMsg('请选择文件');
      return;
    }

    setLoading(true);
    try {
      if (composeType === 'text') {
        await createItemApi(targetSpace, { type: 'text', title, content: text });
      } else if (composeType === 'link') {
        await createItemApi(targetSpace, { type: 'link', title, url });
      } else if (selectedFile) {
        await createItemApi(targetSpace, { type: composeType, title, file: selectedFile });
      }

      if (!activeSpace) setActiveSpace(targetSpace);
      resetComposer();
      const list = await listItemsApi(targetSpace);
      setItems(list);
      setDialog({
        title: '上传完成',
        message: `素材已保存到当前空间，将在 ${ttlHours} 小时后自动删除。请尽快下载需要保留的内容。`,
        confirmText: '知道了',
        mark: String(ttlHours),
        onConfirm: () => setDialog(null),
      });
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : '上传失败');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = (item: HuchuanItem) => {
    setDialog({
      title: '删除素材',
      message: '这条素材会从当前空间中移除，相关文件也会一起删除。',
      confirmText: '删除',
      cancelText: '取消',
      mark: 'D',
      danger: true,
      onConfirm: () => {
        setDialog(null);
        void (async () => {
          setLoading(true);
          setErrorMsg('');
          try {
            await deleteItemApi(item.id);
            setItems((prev) => prev.filter((row) => row.id !== item.id));
            showToast('已删除');
          } catch (error) {
            setErrorMsg(error instanceof Error ? error.message : '删除失败');
          } finally {
            setLoading(false);
          }
        })();
      },
    });
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制');
    } catch {
      showToast('复制失败');
    }
  };

  const handleShareSpaceLink = async () => {
    if (!activeSpace) return;
    const shareUrl = `${window.location.origin}/huchuan?space=${encodeURIComponent(activeSpace)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('已复制空间链接');
    } catch {
      showToast('复制失败');
    }
  };

  const handleDownload = (item: HuchuanItem) => {
    const url = getItemDownloadUrl(item.id, true);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.file_name || item.id;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('已开始下载');
  };

  const filteredItems = useMemo(() => {
    const keyword = searchKeyword.trim().toLowerCase();
    return items.filter((item) => {
      const typeMatched = activeFilter === 'all' || item.type === activeFilter;
      const haystack = [item.title, item.content, item.url, item.file_name, item.type]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return typeMatched && (!keyword || haystack.includes(keyword));
    });
  }, [items, activeFilter, searchKeyword]);

  return (
    <div className="hc-page">
      <header className="hc-topbar-nav">
        <div className="hc-topbar-left">
          <Link to="/" className="hc-back">
            <ArrowLeft size={16} /> 工作台
          </Link>
          <span className="hc-nav-divider" aria-hidden="true" />
          <span className="hc-nav-title">
            <ArrowLeftRight size={16} /> 跨端互传 · 素材中转工作台
          </span>
        </div>
        {activeSpace && (
          <button type="button" className="hc-share-btn" onClick={() => void handleShareSpaceLink()}>
            <Share2 size={14} /> 复制空间链接
          </button>
        )}
      </header>

      <div className="hc-shell">
        <aside className="hc-side">
          <div className="hc-brand">
            <div className="hc-mark">H</div>
            <div>
              <strong>Huchuan 互传</strong>
              <span>素材中转工作台</span>
            </div>
          </div>

          <section className="hc-join" aria-label="进入空间">
            <label className="hc-label" htmlFor="hc-space-input">
              访问码
            </label>
            <input
              id="hc-space-input"
              className="hc-field"
              type="text"
              placeholder="输入访问码（手机与电脑填同一个）"
              autoComplete="off"
              value={spaceInput}
              onChange={(e) => setSpaceInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void joinSpace();
              }}
            />
            <button type="button" className="hc-primary" disabled={loading} onClick={() => void joinSpace()}>
              进入空间
            </button>
          </section>

          <div className="hc-metrics" aria-label="空间概览">
            <div className="hc-metric">
              <b>{items.length}</b>
              <span>全部素材</span>
            </div>
            <div className="hc-metric">
              <b>{filteredItems.length}</b>
              <span>当前显示</span>
            </div>
          </div>

          <div className="hc-hint">
            {activeSpace
              ? `当前空间：${activeSpace}（素材将在 ${ttlHours} 小时后自动清理）`
              : `输入访问码后会显示同一空间内的文字、链接、图片和文件，默认保存 ${ttlHours} 小时。`}
          </div>

          <section className="hc-composer" aria-label="上传素材">
            <span className="hc-label">上传素材</span>
            <div className="hc-compact-segments" role="group" aria-label="上传类型">
              {(['text', 'link', 'image', 'file'] as HuchuanItemType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  className="hc-compact-segment"
                  aria-pressed={composeType === type}
                  onClick={() => {
                    const fileModeChanged =
                      (composeType === 'image' || composeType === 'file') &&
                      (type === 'image' || type === 'file') &&
                      composeType !== type;
                    setComposeType(type);
                    if (fileModeChanged) {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }
                  }}
                >
                  {TYPE_LABELS[type]}
                </button>
              ))}
            </div>

            <input
              className="hc-field"
              type="text"
              placeholder="标题，可留空"
              autoComplete="off"
              value={composeTitle}
              onChange={(e) => setComposeTitle(e.target.value)}
            />

            {composeType === 'text' && (
              <textarea
                className="hc-textarea"
                placeholder="输入文字内容"
                value={composeText}
                onChange={(e) => setComposeText(e.target.value)}
              />
            )}

            {composeType === 'link' && (
              <input
                className="hc-field"
                type="text"
                placeholder="输入链接地址（https://...）"
                autoComplete="off"
                value={composeUrl}
                onChange={(e) => setComposeUrl(e.target.value)}
              />
            )}

            {(composeType === 'image' || composeType === 'file') && (
              <label
                className={`hc-file-picker${isDragOver ? ' is-dragover' : ''}`}
                htmlFor="hc-compose-file"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDropFile}
              >
                <span className="hc-file-picker-icon">{composeType === 'image' ? 'I' : 'F'}</span>
                <span className="hc-file-picker-main">
                  <span className="hc-file-picker-title">
                    {selectedFile
                      ? composeType === 'image'
                        ? '已选择图片'
                        : '已选择文件'
                      : composeType === 'image'
                        ? '选择或拖入图片'
                        : '选择或拖入文件'}
                  </span>
                  <span className="hc-file-picker-sub">
                    {selectedFile
                      ? `${cleanFileTitle(selectedFile.name)} · ${formatFileSize(selectedFile.size)}`
                      : composeType === 'image'
                        ? '支持从本机选择图片素材'
                        : '支持从本机选择任意文件'}
                  </span>
                </span>
                <input
                  ref={fileInputRef}
                  id="hc-compose-file"
                  className="hc-file-input"
                  type="file"
                  accept={composeType === 'image' ? 'image/*' : undefined}
                  onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                />
              </label>
            )}

            <button type="button" className="hc-primary" disabled={loading} onClick={() => void handleUpload()}>
              上传
            </button>
          </section>
        </aside>

        <main className="hc-main">
          <div className="hc-topbar">
            <div>
              <h1>把素材放在该出现的位置</h1>
              <p className="hc-subtitle">
                一个轻量的跨端素材中转台，输入同一个访问码，即可在手机和电脑之间临时收纳、查看、复制与下载文字、链接、图片和文件。
              </p>
            </div>
            <div className="hc-tools">
              <button
                type="button"
                className="hc-icon-btn"
                title="刷新列表"
                aria-label="刷新列表"
                disabled={loading || !activeSpace}
                onClick={() => void loadItems(activeSpace)}
              >
                <RefreshCw size={18} />
              </button>
            </div>
          </div>

          <section className="hc-filters" aria-label="筛选素材">
            <div className="hc-search">
              <Search size={16} className="hc-search-icon" aria-hidden="true" />
              <input
                className="hc-field"
                type="text"
                placeholder="搜索标题、正文或链接"
                autoComplete="off"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
              />
            </div>
            <div className="hc-segments" role="group" aria-label="类型筛选">
              {(['all', 'text', 'link', 'image', 'file'] as FilterType[]).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  className="hc-segment"
                  aria-pressed={activeFilter === filter}
                  onClick={() => setActiveFilter(filter)}
                >
                  {filter === 'all' ? '全部' : TYPE_LABELS[filter]}
                </button>
              ))}
            </div>
          </section>

          {errorMsg && (
            <div className="hc-status" role="alert">
              {errorMsg}
            </div>
          )}

          {loading && (
            <div className="hc-skeleton" aria-hidden="true">
              <div className="hc-skeleton-row" />
              <div className="hc-skeleton-row" />
              <div className="hc-skeleton-row" />
            </div>
          )}

          {!loading && filteredItems.length > 0 && (
            <div className="hc-list">
              {filteredItems.map((item, index) => {
                const mediaSrc = getItemDownloadUrl(item.id, false);
                const displayTitle = item.title || item.file_name || TYPE_LABELS[item.type];
                return (
                  <article
                    key={item.id}
                    className="hc-item"
                    style={{ animationDelay: `${Math.min(index * 28, 180)}ms` }}
                  >
                    <div>
                      <div className="hc-item-head">
                        <span className="hc-type">{TYPE_LABELS[item.type]}</span>
                        <div className="hc-item-title" title={displayTitle}>
                          {displayTitle}
                        </div>
                      </div>
                      <div className="hc-date">
                        {formatDate(item.created_at)}
                        {item.size != null ? ` · ${formatFileSize(item.size)}` : ''}
                      </div>

                      {item.type === 'text' && (
                        <div className="hc-preview hc-text-preview">{item.content || ''}</div>
                      )}

                      {item.type === 'link' && (
                        <div className="hc-preview hc-link-preview">
                          <a href={item.url || '#'} target="_blank" rel="noreferrer">
                            {item.url || ''}
                          </a>
                        </div>
                      )}

                      {item.type === 'image' && (
                        <div className="hc-preview">
                          <img
                            className="hc-media-preview"
                            src={mediaSrc}
                            alt={item.file_name || '图片素材'}
                            loading="lazy"
                          />
                        </div>
                      )}

                      {item.type === 'file' && (
                        <div className="hc-preview hc-file-preview">
                          <span className="hc-file-icon">F</span>
                          <span>{item.file_name || '文件'}</span>
                        </div>
                      )}
                    </div>

                    <div className="hc-actions">
                      {item.type === 'text' && (
                        <button
                          type="button"
                          className="hc-action"
                          title="复制文字"
                          aria-label="复制文字"
                          onClick={() => void handleCopyText(item.content || '')}
                        >
                          <Copy size={16} />
                        </button>
                      )}

                      {item.type === 'link' && (
                        <>
                          <button
                            type="button"
                            className="hc-action"
                            title="复制链接"
                            aria-label="复制链接"
                            onClick={() => void handleCopyText(item.url || '')}
                          >
                            <Copy size={16} />
                          </button>
                          <button
                            type="button"
                            className="hc-action"
                            title="打开链接"
                            aria-label="打开链接"
                            onClick={() => window.open(item.url || '', '_blank', 'noopener')}
                          >
                            <ExternalLink size={16} />
                          </button>
                        </>
                      )}

                      {item.type === 'image' && (
                        <>
                          <button
                            type="button"
                            className="hc-action"
                            title="查看原图"
                            aria-label="查看原图"
                            onClick={() => window.open(mediaSrc, '_blank', 'noopener')}
                          >
                            <ExternalLink size={16} />
                          </button>
                          <button
                            type="button"
                            className="hc-action"
                            title="下载图片"
                            aria-label="下载图片"
                            onClick={() => handleDownload(item)}
                          >
                            <Download size={16} />
                          </button>
                        </>
                      )}

                      {item.type === 'file' && (
                        <button
                          type="button"
                          className="hc-action"
                          title="下载文件"
                          aria-label="下载文件"
                          onClick={() => handleDownload(item)}
                        >
                          <Download size={16} />
                        </button>
                      )}

                      <button
                        type="button"
                        className="hc-action hc-danger-action"
                        title="删除素材"
                        aria-label="删除素材"
                        onClick={() => handleDelete(item)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {!loading && filteredItems.length === 0 && (
            <div className="hc-empty">
              <div>
                <b>还没有可显示的素材</b>
                <span>
                  {activeSpace
                    ? '在左侧上传文字、链接、图片或文件，或在手机端使用同一访问码上传。'
                    : '在左侧输入访问码进入空间后，即可跨端查看与中转素材。'}
                </span>
              </div>
            </div>
          )}
        </main>
      </div>

      {toastMsg && (
        <div className="hc-toast" role="status">
          {toastMsg}
        </div>
      )}

      {dialog && (
        <div
          className="hc-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hc-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDialog(null);
          }}
        >
          <div className="hc-dialog">
            <div className={`hc-dialog-mark${dialog.danger ? ' is-danger' : ''}`}>{dialog.mark}</div>
            <h2 id="hc-dialog-title" className="hc-dialog-title">
              {dialog.title}
            </h2>
            <p className="hc-dialog-message">{dialog.message}</p>
            <div className="hc-dialog-actions">
              {dialog.cancelText && (
                <button
                  type="button"
                  className="hc-dialog-btn hc-dialog-cancel"
                  onClick={() => setDialog(null)}
                >
                  {dialog.cancelText}
                </button>
              )}
              <button
                type="button"
                className={`hc-dialog-btn hc-dialog-confirm${dialog.danger ? ' is-danger' : ''}`}
                onClick={dialog.onConfirm}
              >
                {dialog.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
