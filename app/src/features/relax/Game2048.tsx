import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Undo2 } from 'lucide-react';

type Board = number[][];
type Dir = 'left' | 'right' | 'up' | 'down';

const TILE_COLORS: Record<number, { bg: string; fg: string }> = {
  0: { bg: '#eae6dc', fg: 'transparent' },
  2: { bg: '#faf8f3', fg: '#1a1917' },
  4: { bg: '#f3ecd8', fg: '#1a1917' },
  8: { bg: '#f5b971', fg: '#ffffff' },
  16: { bg: '#ee8f50', fg: '#ffffff' },
  32: { bg: '#e36446', fg: '#ffffff' },
  64: { bg: '#cc4125', fg: '#ffffff' },
  128: { bg: '#14b8a6', fg: '#ffffff' },
  256: { bg: '#0f766e', fg: '#ffffff' },
  512: { bg: '#0d5e58', fg: '#ffffff' },
  1024: { bg: '#1d4ed8', fg: '#ffffff' },
  2048: { bg: '#7c3aed', fg: '#ffffff' },
};

function createEmptyBoard(): Board {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function cloneBoard(b: Board): Board {
  return b.map((row) => [...row]);
}

function spawnTile(board: Board): Board {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (board[r][c] === 0) empty.push([r, c]);
    }
  }
  if (!empty.length) return board;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const next = cloneBoard(board);
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function createInitialBoard(): Board {
  return spawnTile(spawnTile(createEmptyBoard()));
}

function slideRowLeft(row: number[]): { row: number[]; gained: number } {
  const compact = row.filter((n) => n !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < compact.length; i += 1) {
    if (compact[i] === compact[i + 1]) {
      const val = compact[i] * 2;
      merged.push(val);
      gained += val;
      i += 1;
    } else {
      merged.push(compact[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

function moveBoard(board: Board, dir: Dir): { next: Board; gained: number; moved: boolean } {
  const next = createEmptyBoard();
  let gained = 0;
  let moved = false;

  for (let i = 0; i < 4; i += 1) {
    let line: number[];
    if (dir === 'left') line = board[i];
    else if (dir === 'right') line = [...board[i]].reverse();
    else if (dir === 'up') line = [board[0][i], board[1][i], board[2][i], board[3][i]];
    else line = [board[3][i], board[2][i], board[1][i], board[0][i]];

    const res = slideRowLeft(line);
    gained += res.gained;
    const finalLine = dir === 'right' || dir === 'down' ? [...res.row].reverse() : res.row;

    for (let j = 0; j < 4; j += 1) {
      if (dir === 'left' || dir === 'right') {
        if (board[i][j] !== finalLine[j]) moved = true;
        next[i][j] = finalLine[j];
      } else {
        if (board[j][i] !== finalLine[j]) moved = true;
        next[j][i] = finalLine[j];
      }
    }
  }
  return { next, gained, moved };
}

function canMove(board: Board): boolean {
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (board[r][c] === 0) return true;
      if (c < 3 && board[r][c] === board[r][c + 1]) return true;
      if (r < 3 && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
}

export function Game2048({
  bestScore,
  onRecordBest,
}: {
  bestScore: number;
  onRecordBest: (score: number) => void;
}) {
  const [board, setBoard] = useState<Board>(() => createInitialBoard());
  const [score, setScore] = useState(0);
  const [prevState, setPrevState] = useState<{ board: Board; score: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const gameOver = !canMove(board);

  const handleMove = useCallback(
    (dir: Dir) => {
      setBoard((current) => {
        const { next, gained, moved } = moveBoard(current, dir);
        if (!moved) return current;
        setPrevState({ board: cloneBoard(current), score });
        const nextScore = score + gained;
        setScore(nextScore);
        if (nextScore > bestScore) onRecordBest(nextScore);
        return spawnTile(next);
      });
    },
    [score, bestScore, onRecordBest],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const map: Record<string, Dir> = {
        ArrowLeft: 'left',
        a: 'left',
        A: 'left',
        ArrowRight: 'right',
        d: 'right',
        D: 'right',
        ArrowUp: 'up',
        w: 'up',
        W: 'up',
        ArrowDown: 'down',
        s: 'down',
        S: 'down',
      };
      const dir = map[e.key];
      if (!dir) return;
      e.preventDefault();
      handleMove(dir);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMove]);

  const restart = () => {
    setBoard(createInitialBoard());
    setScore(0);
    setPrevState(null);
  };

  return (
    <div className="relax-game-stage">
      <div className="relax-scorebar">
        <div className="relax-score-pill">
          <span>当前分数</span>
          <strong>{score}</strong>
        </div>
        <div className="relax-score-pill is-best">
          <span>最高记录</span>
          <strong>{Math.max(bestScore, score)}</strong>
        </div>
        <div className="relax-score-actions">
          <button
            type="button"
            className="relax-btn-ghost"
            disabled={!prevState}
            onClick={() => {
              if (!prevState) return;
              setBoard(prevState.board);
              setScore(prevState.score);
              setPrevState(null);
            }}
          >
            <Undo2 size={13} /> 撤回
          </button>
          <button type="button" className="relax-btn-ghost" onClick={restart}>
            <RotateCcw size={13} /> 重开
          </button>
        </div>
      </div>

      <div
        className="relax-2048-board"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          const t = e.changedTouches[0];
          touchStartRef.current = null;
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? 'right' : 'left');
          else handleMove(dy > 0 ? 'down' : 'up');
        }}
      >
        {board.flat().map((val, idx) => {
          const palette = TILE_COLORS[val] || { bg: '#1a1917', fg: '#ffffff' };
          return (
            <div
              key={idx}
              className="relax-2048-cell"
              style={{
                background: palette.bg,
                color: palette.fg,
                fontSize: val >= 1024 ? '18px' : val >= 128 ? '22px' : '26px',
              }}
            >
              {val || ''}
            </div>
          );
        })}

        {gameOver && (
          <div className="relax-board-overlay">
            <strong>本局结束 · 得分 {score}</strong>
            <button type="button" className="relax-btn-primary" onClick={restart}>
              再来一局
            </button>
          </div>
        )}
      </div>

      <div className="relax-dpad" aria-label="方向控制">
        <button type="button" className="relax-dpad-btn" onClick={() => handleMove('up')} aria-label="向上">
          <ArrowUp size={16} />
        </button>
        <div className="relax-dpad-row">
          <button type="button" className="relax-dpad-btn" onClick={() => handleMove('left')} aria-label="向左">
            <ArrowLeft size={16} />
          </button>
          <button type="button" className="relax-dpad-btn" onClick={() => handleMove('down')} aria-label="向下">
            <ArrowDown size={16} />
          </button>
          <button type="button" className="relax-dpad-btn" onClick={() => handleMove('right')} aria-label="向右">
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      <p className="relax-game-tip">使用键盘方向键 / WASD 或手机滑动合并相同数字方块。</p>
    </div>
  );
}
