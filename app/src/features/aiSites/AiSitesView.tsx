import { useMemo, useState } from 'react';
import { ExternalLink, Search, Sparkles, Star } from 'lucide-react';
import { ToolHeader } from '../../components/tools/ToolHeader';
import { AI_SITES_CATALOG, type AiSiteCategory } from './catalog';
import './aiSites.css';

const FAVORITES_KEY = 'gzh_ai_sites_favorites_v1';

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export default function AiSitesView() {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'全部' | AiSiteCategory>('全部');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());

  const categories = useMemo(() => {
    const unique = Array.from(new Set(AI_SITES_CATALOG.map((item) => item.category)));
    return ['全部' as const, ...unique];
  }, []);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev];
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        /* ignore quota errors */
      }
      return next;
    });
  };

  const filtered = useMemo(() => {
    const kw = query.trim().toLowerCase();
    return AI_SITES_CATALOG.filter((site) => {
      if (activeCategory !== '全部' && site.category !== activeCategory) return false;
      if (favoritesOnly && !favorites.includes(site.id)) return false;
      if (kw) {
        const hay = `${site.name} ${site.description} ${site.category} ${site.badge} ${site.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [query, activeCategory, favoritesOnly, favorites]);

  return (
    <div className="ai-sites-page">
      <ToolHeader
        activeTool="ai-sites"
        actions={
          <span style={{ fontSize: '12px', color: 'var(--tool-muted)' }}>
            已收录 {AI_SITES_CATALOG.length} 个精选站点
          </span>
        }
      />

      <main className="ai-sites-main">
        <section className="ai-sites-hero">
          <div>
            <p className="ai-sites-eyebrow">AI DIRECTORY</p>
            <h1>精选 AI 网站导航</h1>
            <p>收录日常高频好用的 AI 会员、中转服务与创作工具，点击直达，持续扩充中。</p>
          </div>

          <div className="ai-sites-controls">
            <label className="ai-sites-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索网站名、用途或标签…"
                aria-label="搜索 AI 网站"
              />
            </label>
            <button
              type="button"
              className="ai-sites-fav-toggle"
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((v) => !v)}
            >
              <Star size={14} fill={favoritesOnly ? 'currentColor' : 'none'} />
              <span>收藏（{favorites.length}）</span>
            </button>
          </div>
        </section>

        <div className="ai-sites-cats" role="group" aria-label="网站分类">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className="ai-sites-cat"
              aria-pressed={activeCategory === cat}
              onClick={() => setActiveCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <section className="ai-sites-grid" aria-label="AI 网站列表">
          {filtered.map((site) => {
            const isFav = favorites.includes(site.id);
            return (
              <article key={site.id} className="ai-site-card">
                <div className="ai-site-head">
                  <div className="ai-site-brand">
                    <span className="ai-site-icon" style={{ background: site.accent }}>
                      {site.iconText}
                    </span>
                    <div>
                      <h2 className="ai-site-name">{site.name}</h2>
                      <p className="ai-site-cat-label">{site.category}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`ai-site-star${isFav ? ' is-active' : ''}`}
                    aria-label={isFav ? `取消收藏 ${site.name}` : `收藏 ${site.name}`}
                    aria-pressed={isFav}
                    onClick={() => toggleFavorite(site.id)}
                  >
                    <Star size={16} fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <p className="ai-site-desc">{site.description}</p>

                <div className="ai-site-footer">
                  <div className="ai-site-tags">
                    <span className="ai-site-badge">{site.badge}</span>
                    {site.tags.slice(0, 2).map((tag) => (
                      <span key={tag} className="ai-site-tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                  <a
                    href={site.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ai-site-visit"
                  >
                    <span>立即访问</span>
                    <ExternalLink size={13} />
                  </a>
                </div>
              </article>
            );
          })}

          {!favoritesOnly && !query.trim() && (
            <div className="ai-sites-more-slot">
              <Sparkles size={20} style={{ color: 'var(--tool-brand)' }} />
              <strong>更多优质 AI 网站持续收录中</strong>
              <p>后续会陆续补充写作、生图、视频、提示词与效率站点</p>
            </div>
          )}
        </section>

        {filtered.length === 0 && (
          <div className="ai-sites-more-slot">
            <strong>没有找到匹配的网站</strong>
            <p>试试清空搜索关键词或关闭「收藏」筛选</p>
          </div>
        )}
      </main>
    </div>
  );
}
