import { useState } from 'react';
import { ArrowLeft, Dices, Plus } from 'lucide-react';
import { ToolHeader } from '../../components/tools/ToolHeader';
import { ReactionGame } from './ReactionGame';
import { Game2048 } from './Game2048';
import { SnakeGame } from './SnakeGame';
import './relax.css';

type GameId = 'reaction' | '2048' | 'snake';
type GameCategory = '全部' | '反应手速' | '益智解谜' | '经典怀旧';

interface GameMeta {
  id: GameId;
  title: string;
  category: Exclude<GameCategory, '全部'>;
  description: string;
  gradient: string;
}

const GAMES: GameMeta[] = [
  {
    id: 'reaction',
    title: '⚡ 极速反应测验',
    category: '反应手速',
    description: '等色块变绿的一瞬间立刻点击，测测你的毫秒级神经反应速度。',
    gradient: 'linear-gradient(135deg, #0f766e, #115e59)',
  },
  {
    id: '2048',
    title: '🧩 极简 2048',
    category: '益智解谜',
    description: '方向键或滑动合并数字方块，支持撤回一步与本机最高分记录。',
    gradient: 'linear-gradient(135deg, #b45309, #92400e)',
  },
  {
    id: 'snake',
    title: '🐍 像素贪吃蛇',
    category: '经典怀旧',
    description: '暖白像素风贪吃蛇，支持三档速度、暂停继续与触屏方向键。',
    gradient: 'linear-gradient(135deg, #1d4ed8, #1e40af)',
  },
];

const CATEGORIES: GameCategory[] = ['全部', '反应手速', '益智解谜', '经典怀旧'];
const SCORES_KEY = 'gzh_relax_best_scores_v1';

interface BestScores {
  reaction: number | null;
  '2048': number;
  snake: number;
}

function loadScores(): BestScores {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return { reaction: null, '2048': 0, snake: 0 };
    const parsed = JSON.parse(raw);
    return {
      reaction: typeof parsed.reaction === 'number' ? parsed.reaction : null,
      '2048': typeof parsed['2048'] === 'number' ? parsed['2048'] : 0,
      snake: typeof parsed.snake === 'number' ? parsed.snake : 0,
    };
  } catch {
    return { reaction: null, '2048': 0, snake: 0 };
  }
}

export default function RelaxView() {
  const [activeCategory, setActiveCategory] = useState<GameCategory>('全部');
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [scores, setScores] = useState<BestScores>(() => loadScores());

  const updateScore = <K extends keyof BestScores>(key: K, value: BestScores[K]) => {
    setScores((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(SCORES_KEY, JSON.stringify(next));
      } catch {
        /* ignore quota errors */
      }
      return next;
    });
  };

  const openRandomGame = () => {
    const picked = GAMES[Math.floor(Math.random() * GAMES.length)];
    if (picked) setActiveGame(picked.id);
  };

  const visibleGames = GAMES.filter((g) => activeCategory === '全部' || g.category === activeCategory);
  const activeMeta = GAMES.find((g) => g.id === activeGame) || null;

  return (
    <div className="relax-page">
      <ToolHeader
        activeTool="relax"
        actions={
          activeGame ? (
            <button type="button" className="tool-header-primary-btn" onClick={() => setActiveGame(null)}>
              <ArrowLeft size={14} /> 返回游戏大厅
            </button>
          ) : (
            <button type="button" className="tool-header-primary-btn" onClick={openRandomGame}>
              <Dices size={14} /> 随机来一局
            </button>
          )
        }
      />

      <main className="relax-main">
        {activeMeta ? (
          <section className="relax-stage-shell">
            <div className="relax-stage-header">
              <h2>{activeMeta.title}</h2>
              <button type="button" className="relax-btn-ghost" onClick={() => setActiveGame(null)}>
                <ArrowLeft size={13} /> 切换其他游戏
              </button>
            </div>

            {activeMeta.id === 'reaction' && (
              <ReactionGame
                bestMs={scores.reaction}
                onRecordBest={(ms) => updateScore('reaction', ms)}
              />
            )}
            {activeMeta.id === '2048' && (
              <Game2048
                bestScore={scores['2048']}
                onRecordBest={(s) => updateScore('2048', s)}
              />
            )}
            {activeMeta.id === 'snake' && (
              <SnakeGame
                bestScore={scores.snake}
                onRecordBest={(s) => updateScore('snake', s)}
              />
            )}
          </section>
        ) : (
          <>
            <section className="relax-hero">
              <div>
                <p className="relax-eyebrow">RELAX LOUNGE</p>
                <h1>轻松一刻 · 摸鱼小游戏</h1>
                <p>写稿间隙放松 2 分钟，纯本地运行零负担，自动保存你的最高分记录。</p>
              </div>
              <button type="button" className="relax-btn-primary" onClick={openRandomGame}>
                <Dices size={15} /> 随机来一局
              </button>
            </section>

            <div className="relax-cats" role="group" aria-label="小游戏分类">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className="relax-cat"
                  aria-pressed={activeCategory === cat}
                  onClick={() => setActiveCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <section className="relax-grid" aria-label="小游戏大厅">
              {visibleGames.map((game) => {
                const bestLabel =
                  game.id === 'reaction'
                    ? scores.reaction !== null
                      ? `BEST ${scores.reaction} ms`
                      : 'BEST --'
                    : `BEST ${scores[game.id]}`;
                return (
                  <article key={game.id} className="relax-card">
                    <div className="relax-card-banner" style={{ background: game.gradient }}>
                      <div className="relax-card-meta">
                        <span className="relax-card-tag">{game.category}</span>
                        <span className="relax-card-best">{bestLabel}</span>
                      </div>
                      <h2 className="relax-card-title">{game.title}</h2>
                    </div>
                    <div className="relax-card-body">
                      <p>{game.description}</p>
                      <button
                        type="button"
                        className="relax-btn-primary"
                        onClick={() => setActiveGame(game.id)}
                      >
                        开始游玩
                      </button>
                    </div>
                  </article>
                );
              })}

              <div className="relax-more-card">
                <Plus size={22} />
                <strong>更多小游戏持续接入中</strong>
                <p>后续会陆续加入扫雷、记忆翻牌、舒尔特方格、打字测速等轻松小游戏</p>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
