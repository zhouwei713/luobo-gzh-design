import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw } from 'lucide-react';

interface Point {
  x: number;
  y: number;
}

const GRID = 18;
const CELL = 18;
const CANVAS_SIZE = GRID * CELL;

const SPEEDS = {
  slow: { label: '悠闲', ms: 155 },
  normal: { label: '标准', ms: 115 },
  fast: { label: '极速', ms: 80 },
} as const;

type SpeedKey = keyof typeof SPEEDS;

function spawnFood(snake: Point[]): Point {
  const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
  const free: Point[] = [];
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (!occupied.has(`${x},${y}`)) free.push({ x, y });
    }
  }
  return free.length ? free[Math.floor(Math.random() * free.length)] : { x: 0, y: 0 };
}

export function SnakeGame({
  bestScore,
  onRecordBest,
}: {
  bestScore: number;
  onRecordBest: (score: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const snakeRef = useRef<Point[]>([
    { x: 9, y: 9 },
    { x: 8, y: 9 },
    { x: 7, y: 9 },
  ]);
  const dirRef = useRef<Point>({ x: 1, y: 0 });
  const nextDirRef = useRef<Point>({ x: 1, y: 0 });
  const foodRef = useRef<Point>(spawnFood(snakeRef.current));

  const [score, setScore] = useState(0);
  const [speed, setSpeed] = useState<SpeedKey>('normal');
  const [running, setRunning] = useState(true);
  const [gameOver, setGameOver] = useState(false);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#f6f5f2';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Subtle pixel grid
    ctx.strokeStyle = '#e5e2da';
    ctx.lineWidth = 0.6;
    for (let i = 1; i < GRID; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, CANVAS_SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL);
      ctx.lineTo(CANVAS_SIZE, i * CELL);
      ctx.stroke();
    }

    // Food
    const food = foodRef.current;
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Snake
    snakeRef.current.forEach((seg, idx) => {
      ctx.fillStyle = idx === 0 ? '#0d5e58' : '#0f766e';
      const pad = idx === 0 ? 1.5 : 2.2;
      ctx.fillRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2);
    });
  }, []);

  const reset = useCallback(() => {
    snakeRef.current = [
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
    ];
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    foodRef.current = spawnFood(snakeRef.current);
    setScore(0);
    setGameOver(false);
    setRunning(true);
    draw();
  }, [draw]);

  const turn = useCallback((dx: number, dy: number) => {
    const cur = dirRef.current;
    if (cur.x + dx === 0 && cur.y + dy === 0) return;
    nextDirRef.current = { x: dx, y: dy };
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        e.preventDefault();
        if (!gameOver) setRunning((r) => !r);
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); turn(0, -1); }
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); turn(0, 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); turn(-1, 0); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); turn(1, 0); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameOver, turn]);

  useEffect(() => {
    if (!running || gameOver) return;
    const id = window.setInterval(() => {
      dirRef.current = nextDirRef.current;
      const head = snakeRef.current[0];
      const nextHead = { x: head.x + dirRef.current.x, y: head.y + dirRef.current.y };

      const hitWall = nextHead.x < 0 || nextHead.x >= GRID || nextHead.y < 0 || nextHead.y >= GRID;
      const hitSelf = snakeRef.current.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y);
      if (hitWall || hitSelf) {
        setGameOver(true);
        setRunning(false);
        return;
      }

      const ate = nextHead.x === foodRef.current.x && nextHead.y === foodRef.current.y;
      const nextSnake = [nextHead, ...snakeRef.current];
      if (!ate) nextSnake.pop();
      else {
        foodRef.current = spawnFood(nextSnake);
        setScore((prev) => {
          const val = prev + 1;
          if (val > bestScore) onRecordBest(val);
          return val;
        });
      }
      snakeRef.current = nextSnake;
      draw();
    }, SPEEDS[speed].ms);

    return () => window.clearInterval(id);
  }, [running, gameOver, speed, bestScore, onRecordBest, draw]);

  return (
    <div className="relax-game-stage">
      <div className="relax-scorebar">
        <div className="relax-score-pill">
          <span>得分</span>
          <strong>{score}</strong>
        </div>
        <div className="relax-score-pill is-best">
          <span>最高记录</span>
          <strong>{Math.max(bestScore, score)}</strong>
        </div>
        <div className="relax-score-actions">
          <div className="relax-speed-group">
            {(Object.keys(SPEEDS) as SpeedKey[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={speed === k}
                onClick={() => setSpeed(k)}
              >
                {SPEEDS[k].label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="relax-btn-ghost"
            disabled={gameOver}
            onClick={() => setRunning((r) => !r)}
          >
            {running ? <><Pause size={13} /> 暂停</> : <><Play size={13} /> 继续</>}
          </button>
          <button type="button" className="relax-btn-ghost" onClick={reset}>
            <RotateCcw size={13} /> 重开
          </button>
        </div>
      </div>

      <div className="relax-snake-wrap">
        <canvas ref={canvasRef} width={CANVAS_SIZE} height={CANVAS_SIZE} className="relax-snake-canvas" />
        {gameOver && (
          <div className="relax-board-overlay">
            <strong>撞到啦 · 本局得分 {score}</strong>
            <button type="button" className="relax-btn-primary" onClick={reset}>
              再来一局
            </button>
          </div>
        )}
      </div>

      <div className="relax-dpad" aria-label="方向控制">
        <button type="button" className="relax-dpad-btn" onClick={() => turn(0, -1)} aria-label="向上">
          <ArrowUp size={16} />
        </button>
        <div className="relax-dpad-row">
          <button type="button" className="relax-dpad-btn" onClick={() => turn(-1, 0)} aria-label="向左">
            <ArrowLeft size={16} />
          </button>
          <button type="button" className="relax-dpad-btn" onClick={() => turn(0, 1)} aria-label="向下">
            <ArrowDown size={16} />
          </button>
          <button type="button" className="relax-dpad-btn" onClick={() => turn(1, 0)} aria-label="向右">
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      <p className="relax-game-tip">键盘方向键 / WASD 控制方向，空格键暂停或继续。</p>
    </div>
  );
}
