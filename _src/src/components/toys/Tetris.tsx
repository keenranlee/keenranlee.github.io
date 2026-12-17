import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import type { ToyProps } from './types';
import { useToyText } from './text';
import { loadToyState, saveToyState } from './storage';

const W = 10;
const H = 20;
const KEY = 'tetris';
type Cell = number; // 0 empty, 1..7 piece colour
type Board = Cell[][];
interface Piece { t: number; x: number; y: number; rot: number }
interface Saved { board: Board; piece: Piece | null; next: number; score: number; lines: number; level: number; finished: boolean; started: boolean; best: number }
const SHAPES: number[][][] = [
  [[1,1,1,1]],
  [[1,0,0],[1,1,1]],
  [[0,0,1],[1,1,1]],
  [[1,1],[1,1]],
  [[0,1,1],[1,1,0]],
  [[1,1,1],[0,1,0]],
  [[1,1,0],[0,1,1]],
];
const COLORS = ['transparent', 'var(--t-cyan, #b9d8e8)', 'var(--t-blue, #b8c7e6)', 'var(--t-peach, #e6b8a4)', 'var(--t-yellow, #ecd9a8)', 'var(--t-lilac, #d3b9d9)', 'var(--t-mint, #bfe0cf)', 'var(--t-rose, #e6b3c4)'];
const emptyBoard = (): Board => Array.from({ length: H }, () => Array<Cell>(W).fill(0));
const rot = (m: number[][]) => m[0].map((_, i) => m.map((row) => row[i]).reverse());
function matrix(t: number, r: number) { let m = SHAPES[t]; for (let i = 0; i < (r % 4 + 4) % 4; i++) m = rot(m); return m; }
function collides(board: Board, p: Piece, dx = 0, dy = 0, r = p.rot) {
  const m = matrix(p.t, r);
  for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) {
    if (!m[y][x]) continue;
    const bx = p.x + x + dx, by = p.y + y + dy;
    if (bx < 0 || bx >= W || by >= H) return true;
    if (by >= 0 && board[by][bx]) return true;
  }
  return false;
}
const spawn = (t: number): Piece => ({ t, x: Math.floor((W - SHAPES[t][0].length) / 2), y: 0, rot: 0 });
const fresh = (best: number): Saved => ({ board: emptyBoard(), piece: null, next: Math.floor(Math.random() * 7), score: 0, lines: 0, level: 1, finished: false, started: false, best });

export function Tetris({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const L = lang === 'zh'
    ? { eyebrow: '街机 / 方块', title: '俄罗斯方块', intro: '方向键移动与旋转，空格直接落下。', score: s.score, lines: '消行', level: '等级', next: '下一个', hold: '操作' }
    : lang === 'yue'
      ? { eyebrow: '街機 / 方塊', title: '俄羅斯方塊', intro: '方向鍵移動同旋轉，空格直接落低。', score: s.score, lines: '消行', level: '等級', next: '下一個', hold: '操作' }
      : { eyebrow: 'ARCADE / BLOCKS', title: 'Tetris', intro: 'Arrow keys move and rotate; Space drops instantly.', score: s.score, lines: 'Lines', level: 'Level', next: 'Next', hold: 'Controls' };
  const savedRef = useRef<Saved | null>(null);
  if (savedRef.current === null) {
    const raw = loadToyState<Partial<Saved> | null>(KEY, null);
    const base = fresh(typeof raw?.best === 'number' ? raw.best : 0);
    savedRef.current = raw && Array.isArray(raw.board) && raw.board.length === H
      ? { ...base, ...raw, board: raw.board as Board, piece: raw.piece ?? null }
      : base;
  }
  const stRef = useRef<Saved>(savedRef.current);
  const [phase, setPhase] = useState<'menu' | 'playing' | 'over'>(() => stRef.current!.finished ? 'over' : 'menu');
  const [, setTick] = useState(0);
  const activeRef = useRef(active); activeRef.current = active;
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const endedRef = useRef(stRef.current!.finished);
  const persist = useCallback(() => saveToyState(KEY, stRef.current), []);
  const redraw = () => setTick((v) => v + 1);

  const finish = useCallback(() => {
    const st = stRef.current;
    if (st.finished) return;
    st.finished = true; st.best = Math.max(st.best, st.score);
    persist(); setPhase('over'); redraw();
    if (!endedRef.current) { endedRef.current = true; onGameOver?.(st.score, { lines: st.lines, level: st.level }); }
  }, [onGameOver, persist]);

  const lock = useCallback(() => {
    const st = stRef.current;
    const p = st.piece; if (!p) return;
    const m = matrix(p.t, p.rot);
    for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) {
      if (m[y][x] && p.y + y >= 0 && p.y + y < H) st.board[p.y + y][p.x + x] = p.t + 1;
    }
    let cleared = 0;
    for (let y = H - 1; y >= 0; y--) {
      if (st.board[y].every((c) => c !== 0)) { st.board.splice(y, 1); st.board.unshift(Array<Cell>(W).fill(0)); cleared++; y++; }
    }
    if (cleared) {
      st.lines += cleared;
      st.score += [0, 100, 300, 500, 800][cleared] * st.level;
      st.level = Math.floor(st.lines / 10) + 1;
    }
    const nextPiece = spawn(st.next);
    st.next = Math.floor(Math.random() * 7);
    if (collides(st.board, nextPiece)) { st.piece = null; persist(); finish(); return; }
    st.piece = nextPiece; persist(); redraw();
  }, [finish, persist]);

  const start = (freshRun: boolean) => {
    if (!activeRef.current) return;
    if (freshRun) {
      const best = stRef.current!.best;
      stRef.current = { ...fresh(best), started: true, piece: spawn(Math.floor(Math.random() * 7)), next: Math.floor(Math.random() * 7) };
      endedRef.current = false;
    } else {
      const st = stRef.current!;
      st.started = true;
      if (!st.piece) { st.piece = spawn(st.next); st.next = Math.floor(Math.random() * 7); }
      if (collides(st.board, st.piece)) { finish(); return; }
    }
    setPhase('playing'); persist(); redraw();
  };

  const move = useCallback((dx: number) => {
    const st = stRef.current; if (!activeRef.current || phaseRef.current !== 'playing' || !st.piece) return;
    if (!collides(st.board, st.piece, dx, 0)) { st.piece.x += dx; redraw(); }
  }, []);
  const rotate = useCallback((dir: number) => {
    const st = stRef.current; if (!activeRef.current || phaseRef.current !== 'playing' || !st.piece) return;
    const r = (st.piece.rot + dir + 4) % 4;
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(st.board, st.piece, kick, 0, r)) { st.piece.x += kick; st.piece.rot = r; redraw(); return; }
    }
  }, []);
  const drop = useCallback((soft: boolean) => {
    const st = stRef.current; if (!activeRef.current || phaseRef.current !== 'playing' || !st.piece) return;
    if (!collides(st.board, st.piece, 0, 1)) { st.piece.y += 1; if (soft) st.score += 1; redraw(); if (!soft) persist(); return; }
    if (!soft) { const p = st.piece; let d = 0; while (!collides(st.board, p, 0, d + 1)) d++; st.score += d * 2; p.y += d; lock(); }
    else lock();
  }, [lock, persist]);

  useEffect(() => {
    if (phase !== 'playing' || !active) return;
    const ms = Math.max(90, 800 - (stRef.current!.level - 1) * 65);
    const id = window.setInterval(() => drop(true), ms);
    return () => window.clearInterval(id);
  }, [phase, active, drop]);

  useEffect(() => {
    if (phase !== 'playing' || !active) return;
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current || phaseRef.current !== 'playing') return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space', 'KeyX', 'KeyZ'].includes(e.code)) e.preventDefault();
      if (e.code === 'ArrowLeft') move(-1);
      else if (e.code === 'ArrowRight') move(1);
      else if (e.code === 'ArrowDown') drop(true);
      else if (e.code === 'ArrowUp' || e.code === 'KeyX') rotate(1);
      else if (e.code === 'KeyZ') rotate(-1);
      else if (e.code === 'Space') drop(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, active, move, rotate, drop]);

  useEffect(() => {
    if (!active && phaseRef.current === 'playing') persist();
  }, [active, persist]);
  useEffect(() => () => { persist(); }, [persist]);

  const st = stRef.current;
  const ghost = (() => {
    if (!st.piece) return null;
    let d = 0; while (!collides(st.board, st.piece, 0, d + 1)) d++;
    const m = matrix(st.piece.t, st.piece.rot);
    return { m, y: st.piece.y + d, x: st.piece.x, t: st.piece.t };
  })();
  const cells: { c: number; ghost?: boolean; key: string }[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = st.board[y][x];
    if (st.piece) { const m = matrix(st.piece.t, st.piece.rot); const yy = y - st.piece.y, xx = x - st.piece.x; if (yy >= 0 && yy < m.length && xx >= 0 && xx < m[yy].length && m[yy][xx]) c = st.piece.t + 1; }
    cells.push({ c, key: `${x}-${y}` });
  }
  const ghostSet = new Set<string>();
  if (ghost) for (let y = 0; y < ghost.m.length; y++) for (let x = 0; x < ghost.m[y].length; x++) if (ghost.m[y][x]) ghostSet.add(`${ghost.x + x}-${ghost.y + y}`);
  const nextM = SHAPES[st.next];

  return (
    <div className={`toy-game toy-tetris${active ? '' : ' is-inactive'}`}>
      <div className="tetris-shell">
        <div className="tetris-main">
          <div className="tetris-board" aria-label="Tetris board">
            {cells.map(({ c, key }) => {
              const [x, y] = key.split('-').map(Number);
              const ghostCell = !c && ghostSet.has(key);
              return <span key={key} className={`tetris-cell${c ? ' is-filled' : ''}${ghostCell ? ' is-ghost' : ''}`} style={c || ghostCell ? { background: COLORS[c || (ghost?.t ?? 0) + 1] } : undefined} data-x={x} data-y={y} />;
            })}
          </div>
        </div>
        <aside className="tetris-side">
          <div className="tetris-stat"><span>{L.score}</span><b>{st.score}</b></div>
          <div className="tetris-stat"><span>{L.lines}</span><b>{st.lines}</b></div>
          <div className="tetris-stat"><span>{L.level}</span><b>{st.level}</b></div>
          <div className="tetris-next"><span>{L.next}</span><div className="tetris-next-grid">{nextM.flatMap((row, y) => row.map((v, x) => <i key={`${x}-${y}`} style={{ background: v ? COLORS[st.next + 1] : 'transparent' }} />))}</div></div>
          <div className="tetris-pad">
            <button type="button" onClick={() => move(-1)} aria-label="Left">←</button>
            <button type="button" onClick={() => rotate(1)} aria-label="Rotate">⟳</button>
            <button type="button" onClick={() => move(1)} aria-label="Right">→</button>
            <button type="button" onClick={() => drop(true)} aria-label="Down">↓</button>
            <button type="button" onClick={() => drop(false)} aria-label="Drop">⤓</button>
          </div>
        </aside>
      </div>

      {phase === 'menu' && (
        <div className="tetris-overlay">
          <div className="tetris-panel">
            <span className="eyebrow eyebrow--small">{L.eyebrow}</span>
            <h3>{L.title}</h3>
            <p>{L.intro}</p>
            <div className="tetris-actions">
              {st.started && !st.finished && <button type="button" className="tetris-btn" disabled={!active} onClick={() => start(false)}><Play size={14} /> {active ? s.continue : s.slide}</button>}
              <button type="button" className="tetris-btn tetris-btn--ghost" disabled={!active} onClick={() => start(true)}>{st.started ? s.restart : (active ? s.start : s.slide)}</button>
            </div>
          </div>
        </div>
      )}
      {(phase === 'over' || (phase === 'menu' && st.finished)) && (
        <div className="tetris-overlay">
          <div className="tetris-panel">
            <span className="eyebrow eyebrow--small">{s.gameOver}</span>
            <h3>{st.score}</h3>
            <p>{L.lines}: {st.lines} · {L.level}: {st.level} · {s.best}: {st.best}</p>
            <div className="tetris-actions">
              <button type="button" className="tetris-btn" disabled={!active} onClick={() => start(true)}><RotateCcw size={14} /> {active ? s.playAgain : s.slide}</button>
            </div>
          </div>
        </div>
      )}
      {!active && <div className="tetris-pause"><span>{s.slide}</span></div>}
    </div>
  );
}
