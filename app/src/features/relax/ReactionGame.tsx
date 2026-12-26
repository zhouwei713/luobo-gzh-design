import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

type Phase = 'idle' | 'waiting' | 'ready' | 'tooSoon' | 'result';

export function ReactionGame({
  bestMs,
  onRecordBest,
}: {
  bestMs: number | null;
  onRecordBest: (ms: number) => void;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const timerRef = useRef<number>(0);
  const startRef = useRef<number>(0);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const beginRound = () => {
    window.clearTimeout(timerRef.current);
    setPhase('waiting');
    const delay = 1200 + Math.random() * 2200;
    timerRef.current = window.setTimeout(() => {
      startRef.current = performance.now();
      setPhase('ready');
    }, delay);
  };

  const handlePadClick = () => {
    if (phase === 'idle' || phase === 'result' || phase === 'tooSoon') {
      beginRound();
      return;
    }
    if (phase === 'waiting') {
      window.clearTimeout(timerRef.current);
      setPhase('tooSoon');
      return;
    }
    if (phase === 'ready') {
      const ms = Math.max(1, Math.round(performance.now() - startRef.current));
      setLastMs(ms);
      setHistory((prev) => [ms, ...prev].slice(0, 5));
      setPhase('result');
      if (bestMs === null || ms < bestMs) {
        onRecordBest(ms);
      }
    }
  };

  const padStyle =
    phase === 'waiting'
      ? { background: '#b45309' }
      : phase === 'ready'
        ? { background: '#16a34a' }
        : phase === 'tooSoon'
          ? { background: '#b42318' }
          : { background: '#0f766e' };

  const average = history.length
    ? Math.round(history.reduce((sum, n) => sum + n, 0) / history.length)
    : null;

  return (
    <div className="relax-game-stage">
      <div className="relax-scorebar">
        <div className="relax-score-pill">
          <span>最近成绩</span>
          <strong>{lastMs !== null ? `${lastMs} ms` : '--'}</strong>
        </div>
        <div className="relax-score-pill">
          <span>近 5 次均值</span>
          <strong>{average !== null ? `${average} ms` : '--'}</strong>
        </div>
        <div className="relax-score-pill is-best">
          <span>最佳记录</span>
          <strong>{bestMs !== null ? `${bestMs} ms` : '--'}</strong>
        </div>
      </div>

      <button
        type="button"
        onClick={handlePadClick}
        className="relax-reaction-pad"
        style={padStyle}
      >
        {phase === 'idle' && (
          <>
            <strong>点击开始测验</strong>
            <span>等待色块变成亮绿色的一瞬间，立刻点击！</span>
          </>
        )}
        {phase === 'waiting' && (
          <>
            <strong>稳住，等待变绿…</strong>
            <span>千万别抢跑</span>
          </>
        )}
        {phase === 'ready' && (
          <>
            <strong>就是现在！立刻点击！</strong>
            <span>GO!</span>
          </>
        )}
        {phase === 'tooSoon' && (
          <>
            <strong>点太早啦 😅</strong>
            <span>点击重新开始这一局</span>
          </>
        )}
        {phase === 'result' && (
          <>
            <strong>{lastMs} ms</strong>
            <span>
              {lastMs !== null && lastMs < 220
                ? '职业电竞级手速！点此再来一局'
                : lastMs !== null && lastMs < 300
                  ? '反应非常敏捷！点此继续刷新记录'
                  : '热身不错，点此再来一局'}
            </span>
          </>
        )}
      </button>

      <div className="relax-game-footer">
        <span className="relax-game-tip">小贴士：用鼠标或触屏直接点击色块区域即可。</span>
        <button
          type="button"
          className="relax-btn-ghost"
          onClick={() => {
            window.clearTimeout(timerRef.current);
            setHistory([]);
            setLastMs(null);
            setPhase('idle');
          }}
        >
          <RotateCcw size={13} /> 重置本轮
        </button>
      </div>
    </div>
  );
}
