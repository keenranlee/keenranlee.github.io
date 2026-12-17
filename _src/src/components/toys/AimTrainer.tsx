import { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, Play, RotateCcw } from 'lucide-react';
import type { ToyProps } from './types';
import { useToyText } from './text';
import { loadToyState, saveToyState } from './storage';

const ROUND_MS = 20_000;
const KEY = 'aim-trainer';
interface Target { x: number; y: number; r: number; born: number }
interface Saved { timeLeft: number; hits: number; shots: number; target: Target | null; finished: boolean; best: number; started: boolean }
const fresh = (best: number): Saved => ({ timeLeft: ROUND_MS, hits: 0, shots: 0, target: null, finished: false, best, started: false });
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function makeTarget(level = 0): Target {
  return { x: 12 + Math.random() * 76, y: 14 + Math.random() * 72, r: clamp(9.5 - level * 0.4, 5.5, 9.5), born: Date.now() };
}

export function AimTrainer({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const L = lang === 'zh'
    ? { eyebrow: '训练 / 瞄准', title: '瞄准练习', intro: '20 秒内击中尽可能多的靶心，靶子会越来越小。', hits: '命中', acc: '准确率', time: '时间', playAgain: s.playAgain, newRun: s.newGame }
    : lang === 'yue'
      ? { eyebrow: '訓練 / 瞄準', title: '瞄準練習', intro: '20 秒內打中最多靶心，靶會越嚟越細。', hits: '命中', acc: '準確度', time: '時間', playAgain: s.playAgain, newRun: s.newGame }
      : { eyebrow: 'TRAINING / AIM', title: 'Aim Trainer', intro: 'Hit as many targets as you can in 20 seconds. Targets shrink as you go.', hits: 'Hits', acc: 'Accuracy', time: 'Time', playAgain: s.playAgain, newRun: s.newGame };
  const savedRef = useRef<Saved | null>(null);
  if (savedRef.current === null) {
    const raw = loadToyState<Partial<Saved> | null>(KEY, null);
    const base = fresh(typeof raw?.best === 'number' ? raw.best : 0);
    savedRef.current = raw && typeof raw.timeLeft === 'number'
      ? { ...base, ...raw, target: raw.target && typeof raw.target.x === 'number' ? raw.target as Target : null }
      : base;
  }
  const stRef = useRef<Saved>(savedRef.current);
  const [phase, setPhase] = useState<'menu' | 'playing' | 'over'>(() => stRef.current!.finished ? 'over' : 'menu');
  const [tick, setTick] = useState(0);
  const activeRef = useRef(active); activeRef.current = active;
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const overRef = useRef(false);
  const endedRef = useRef(stRef.current!.finished);

  const persist = useCallback(() => saveToyState(KEY, stRef.current), []);

  const endRun = useCallback(() => {
    const st = stRef.current;
    if (st.finished) return;
    st.finished = true;
    st.best = Math.max(st.best, st.hits);
    persist();
    setPhase('over');
    setTick((v) => v + 1);
    if (!endedRef.current) {
      endedRef.current = true;
      onGameOver?.(st.hits, { accuracy: st.shots ? Math.round((st.hits / st.shots) * 100) : 0, hits: st.hits, shots: st.shots });
    }
  }, [onGameOver, persist]);

  const start = useCallback((freshRun: boolean) => {
    if (!activeRef.current) return;
    if (freshRun) {
      const st = stRef.current!;
      stRef.current = { ...fresh(st.best), started: true };
      overRef.current = false;
      endedRef.current = false;
    } else {
      stRef.current!.started = true;
    }
    phaseRef.current = 'playing';
    setPhase('playing');
    persist();
  }, [persist]);

  useEffect(() => {
    if (phase !== 'playing' || !active) return;
    const st = stRef.current!;
    if (!st.target) st.target = makeTarget(st.hits);
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = now - last; last = now;
      const cur = stRef.current!;
      cur.timeLeft -= dt;
      if (cur.timeLeft <= 0) { cur.timeLeft = 0; persist(); endRun(); return; }
      setTick((v) => v + 1);
    }, 80);
    return () => { window.clearInterval(id); persist(); };
  }, [phase, active, endRun, persist]);

  useEffect(() => {
    if (!active && phaseRef.current === 'playing') persist();
  }, [active, persist]);

  useEffect(() => () => { persist(); }, [persist]);

  const miss = () => {
    const st = stRef.current!;
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    st.shots += 1; persist(); setTick((v) => v + 1);
  };
  const hit = (event: React.PointerEvent) => {
    event.stopPropagation();
    const st = stRef.current!;
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    st.hits += 1; st.shots += 1; st.target = makeTarget(st.hits); persist(); setTick((v) => v + 1);
  };

  const st = stRef.current!;
  const finishedRun = phase === 'over' || (phase === 'menu' && st.finished);
  const acc = st.shots ? Math.round((st.hits / st.shots) * 100) : 0;
  const time = Math.ceil(Math.max(0, st.timeLeft) / 1000);
  void tick;

  return (
    <div className={`toy-game toy-aim${active ? '' : ' is-inactive'}`}>
      <div className="aim-hud">
        <div className="aim-pill"><span>{L.hits}</span><b>{st.hits}</b></div>
        <div className="aim-pill"><span>{L.acc}</span><b>{acc}%</b></div>
        <div className="aim-pill"><span>{L.time}</span><b>{time}s</b></div>
      </div>

      <div className="aim-stage" onPointerDown={miss}>
        {phase === 'playing' && active && st.target && (
          <button type="button" className="aim-target" style={{ left: `${st.target.x}%`, top: `${st.target.y}%`, width: `${st.target.r * 2}%`, aspectRatio: '1' }} onPointerDown={hit} aria-label="Target">
            <span /><span /><span />
          </button>
        )}
      </div>

      {phase === 'menu' && (
        <div className="aim-overlay">
          <div className="aim-panel">
            <span className="eyebrow eyebrow--small">{L.eyebrow}</span>
            <h3>{L.title}</h3>
            <p>{L.intro}</p>
            <div className="aim-actions">
              {st.started && !st.finished && <button type="button" className="aim-btn" disabled={!active} onClick={() => start(false)}><Play size={14} /> {active ? s.continue : s.slide}</button>}
              <button type="button" className="aim-btn aim-btn--ghost" disabled={!active} onClick={() => start(true)}>{st.started ? s.restart : (active ? s.start : s.slide)}</button>
            </div>
          </div>
        </div>
      )}
      {(phase === 'over' || (phase === 'menu' && st.finished)) && (
        <div className="aim-overlay">
          <div className="aim-panel">
            <span className="eyebrow eyebrow--small">{s.gameOver}</span>
            <h3>{st.hits} {L.hits}</h3>
            <p>{L.acc}: {acc}% · {s.best}: {st.best}</p>
            <div className="aim-actions">
              <button type="button" className="aim-btn" disabled={!active} onClick={() => start(true)}><RotateCcw size={14} /> {active ? L.playAgain : s.slide}</button>
            </div>
          </div>
        </div>
      )}
      {!active && (
        <div className="aim-pause"><span>{s.slide}</span></div>
      )}
      <Crosshair className="aim-mark" size={20} aria-hidden="true" />
    </div>
  );
}
