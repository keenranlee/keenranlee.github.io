import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { loadToyState, saveToyState } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './FlappyBird.css';

const STORAGE_KEY = 'flappy-bird';
const W = 360;
const H = 360;
const GROUND_Y = 296;
const BIRD_X = 96;
const BIRD_R = 3;
const BIRD_SCALE = 0.2;
const PIPE_W = 34;
const PIPE_SPACING = 204;
const GRAVITY = 1500;
const FLAP_V = -395;
const MAX_FALL = 560;
const STEP = 1 / 120;
const TAU = Math.PI * 2;

type Phase = 'ready' | 'playing' | 'over';

interface Pipe {
  x: number;
  y: number;
  /** Half height of the gap. */
  g: number;
  passed: boolean;
}

interface Run {
  birdY: number;
  vy: number;
  pipes: Pipe[];
  score: number;
  finished: boolean;
}

interface Save {
  best: number;
  run: Run | null;
}

interface Fx {
  wing: number;
  ground: number;
  time: number;
}

interface Palette {
  bg2: string;
  bg3: string;
  text: string;
  accent: string;
  accent2: string;
  accent3: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function rgba(hex: string, alpha: number) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function readPalette(el: HTMLElement): Palette {
  const cs = getComputedStyle(el);
  const get = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    bg2: get('--bg-2', '#0a0c12'),
    bg3: get('--bg-3', '#10131b'),
    text: get('--text', '#f4f1e7'),
    accent: get('--accent', '#b8c7e6'),
    accent2: get('--accent-2', '#d3b9d9'),
    accent3: get('--accent-3', '#e6b8a4'),
  };
}

function circleRect(cx: number, cy: number, r: number, rx: number, ry: number, rw: number, rh: number) {
  const nx = clamp(cx, rx, rx + rw);
  const ny = clamp(cy, ry, ry + rh);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

const gapFor = (score: number) => Math.max(118, 152 - score * 2);
const speedFor = (score: number) => Math.min(198, 126 + score * 1.6);

function randGap(gap: number, prev: number) {
  const half = gap / 2;
  const min = half + 38;
  const max = GROUND_Y - half - 34;
  const y = min + Math.random() * (max - min);
  return clamp(y, Math.max(min, prev - 104), Math.min(max, prev + 104));
}

function createRun(): Run {
  const gap = gapFor(0);
  return {
    birdY: 168,
    vy: 0,
    pipes: [{ x: W + 84, y: randGap(gap, 150), g: gap / 2, passed: false }],
    score: 0,
    finished: false,
  };
}

function readSave(): Save {
  const raw = loadToyState<Partial<Save> | null>(STORAGE_KEY, null);
  const best = typeof raw?.best === 'number' && Number.isFinite(raw.best) ? Math.max(0, Math.floor(raw.best)) : 0;
  const r = raw?.run;
  if (!r || typeof r.birdY !== 'number' || !Array.isArray(r.pipes)) return { best, run: null };

  const pipes: Pipe[] = [];
  for (const p of r.pipes) {
    if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') continue;
    pipes.push({
      x: p.x,
      y: clamp(p.y, 40, GROUND_Y - 40),
      g: clamp(typeof p.g === 'number' ? p.g : 72, 40, 96),
      passed: !!p.passed,
    });
  }
  const score = typeof r.score === 'number' && Number.isFinite(r.score) ? Math.max(0, Math.floor(r.score)) : 0;
  const run: Run = {
    birdY: clamp(r.birdY, BIRD_R, GROUND_Y - BIRD_R),
    vy: typeof r.vy === 'number' && Number.isFinite(r.vy) ? r.vy : 0,
    pipes,
    score,
    finished: !!r.finished,
  };
  if (!run.finished && run.pipes.length === 0) run.pipes = createRun().pipes;
  return { best: Math.max(best, run.score), run };
}

function drawPipe(ctx: CanvasRenderingContext2D, pal: Palette, p: Pipe) {
  const topH = p.y - p.g;
  const botY = p.y + p.g;

  // Soft halo
  ctx.fillStyle = rgba(pal.accent, 0.14);
  rr(ctx, p.x - 4, -30, PIPE_W + 8, topH + 30, 12);
  ctx.fill();
  rr(ctx, p.x - 4, botY, PIPE_W + 8, GROUND_Y - botY + 24, 12);
  ctx.fill();

  // Shafts
  ctx.fillStyle = pal.accent;
  rr(ctx, p.x, -30, PIPE_W, topH + 30 - 14, 8);
  ctx.fill();
  rr(ctx, p.x, botY + 14, PIPE_W, GROUND_Y - botY - 14 + 24, 8);
  ctx.fill();

  // Vertical shade ribbon
  ctx.fillStyle = rgba(pal.bg2, 0.2);
  if (topH - 22 > 0) ctx.fillRect(p.x + 10, 0, 10, topH - 22);
  if (GROUND_Y - botY - 22 > 0) ctx.fillRect(p.x + 10, botY + 22, 10, GROUND_Y - botY - 22);

  // Caps
  ctx.fillStyle = pal.accent;
  rr(ctx, p.x - 5, topH - 22, PIPE_W + 10, 22, 7);
  ctx.fill();
  rr(ctx, p.x - 5, botY, PIPE_W + 10, 22, 7);
  ctx.fill();

  // Shaded lips facing the gap
  ctx.fillStyle = rgba(pal.bg2, 0.26);
  rr(ctx, p.x - 5, topH - 4, PIPE_W + 10, 4, 2);
  ctx.fill();
  rr(ctx, p.x - 5, botY, PIPE_W + 10, 4, 2);
  ctx.fill();

  // Cap highlight
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rr(ctx, p.x - 1, topH - 18, 7, 14, 3.5);
  ctx.fill();
  rr(ctx, p.x - 1, botY + 4, 7, 14, 3.5);
  ctx.fill();
}

function drawBird(ctx: CanvasRenderingContext2D, pal: Palette, run: Run, fx: Fx, calm: boolean) {
  const tilt = calm ? -0.05 : clamp(run.vy / 820, -0.36, 0.95);
  const lift = calm ? 0 : clamp(fx.wing, 0, 1);

  ctx.save();
  ctx.translate(BIRD_X, run.birdY);
  ctx.rotate(tilt);
  // Bird artwork is drawn at 1/5 of its original size; pipes keep the same
  // gap height, only their width changed below.
  ctx.scale(BIRD_SCALE, BIRD_SCALE);

  // Glow
  ctx.fillStyle = rgba(pal.accent3, 0.18);
  dot(ctx, 0, 0, 25);

  // Tail
  ctx.fillStyle = pal.accent2;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(-23, -6);
  ctx.lineTo(-21, 6);
  ctx.closePath();
  ctx.fill();

  // Body
  ctx.fillStyle = pal.accent3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 13.2, 0, 0, TAU);
  ctx.fill();

  // Belly
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 5.2, 10, 6.6, 0, 0, TAU);
  ctx.fill();

  // Wing
  ctx.save();
  ctx.translate(-4, -1 - lift * 5);
  ctx.rotate(-0.25 - lift * 0.85);
  ctx.fillStyle = pal.accent2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 9, 5.2, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Eye
  ctx.fillStyle = '#fffdf6';
  dot(ctx, 6.6, -4.6, 5.3);
  ctx.fillStyle = '#141821';
  dot(ctx, 8.3, -4.2, 2.5);
  ctx.fillStyle = '#ffffff';
  dot(ctx, 9.1, -5.1, 0.9);

  // Beak
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(12.5, 0.2);
  ctx.lineTo(23, 2.6);
  ctx.lineTo(12.8, 6.2);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawScene(ctx: CanvasRenderingContext2D, pal: Palette, run: Run, fx: Fx, calm: boolean) {
  // Sun / moon halo
  const halo = ctx.createRadialGradient(282, 74, 2, 282, 74, 82);
  halo.addColorStop(0, rgba(pal.accent2, 0.3));
  halo.addColorStop(1, rgba(pal.accent2, 0));
  ctx.fillStyle = halo;
  dot(ctx, 282, 74, 82);
  ctx.fillStyle = rgba(pal.accent2, 0.62);
  dot(ctx, 282, 74, 16);

  // Slowly drifting clouds
  const clouds: Array<[number, number, number, number]> = [
    [52, 86, 1, 0.09],
    [196, 132, 0.72, 0.06],
    [306, 178, 0.5, 0.05],
  ];
  const span = W + 180;
  for (const [cx, cy, sc, al] of clouds) {
    const x = (((cx - fx.time * 6 * sc + 90) % span) + span) % span - 90;
    ctx.fillStyle = rgba(pal.text, al);
    ctx.beginPath();
    ctx.ellipse(x, cy, 34 * sc, 11 * sc, 0, 0, TAU);
    ctx.ellipse(x - 20 * sc, cy + 4 * sc, 20 * sc, 8 * sc, 0, 0, TAU);
    ctx.ellipse(x + 22 * sc, cy + 5 * sc, 22 * sc, 8 * sc, 0, 0, TAU);
    ctx.fill();
  }

  // Rolling hills
  ctx.fillStyle = rgba(pal.accent, 0.1);
  ctx.beginPath();
  ctx.ellipse(46, GROUND_Y + 14, 150, 66, 0, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = rgba(pal.accent, 0.08);
  ctx.beginPath();
  ctx.ellipse(206, GROUND_Y + 10, 190, 92, 0, Math.PI, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(336, GROUND_Y + 14, 140, 56, 0, Math.PI, TAU);
  ctx.fill();

  // Pipes
  for (const p of run.pipes) {
    if (p.x < W + 24 && p.x + PIPE_W > -24) drawPipe(ctx, pal, p);
  }

  // Ground
  ctx.fillStyle = pal.bg3;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = rgba(pal.accent, 0.5);
  ctx.fillRect(0, GROUND_Y, W, 3);
  ctx.fillStyle = rgba(pal.text, 0.09);
  const off = fx.ground % 26;
  for (let x = -off - 26; x < W + 26; x += 26) {
    rr(ctx, x, GROUND_Y + 17, 13, 3.5, 1.75);
    ctx.fill();
    rr(ctx, x + 13, GROUND_Y + 33, 13, 3.5, 1.75);
    ctx.fill();
    rr(ctx, x, GROUND_Y + 48, 13, 3.5, 1.75);
    ctx.fill();
  }

  drawBird(ctx, pal, run, fx, calm);
}

export function FlappyBird({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const tx =
    lang === 'zh'
      ? {
          kicker: '单指街机',
          title: 'Flappy',
          hint: '点击屏幕或按空格键拍打翅膀，穿过水管。',
          newBest: '新纪录',
        }
      : lang === 'yue'
        ? {
            kicker: '單指街機',
            title: 'Flappy',
            hint: '點擊畫面或按空白鍵拍翼，穿過水管。',
            newBest: '新紀錄',
          }
        : {
            kicker: 'One-tap arcade',
            title: 'Flappy',
            hint: 'Tap, click or press Space to flap through the pipes.',
            newBest: 'New best',
          };

  const [boot] = useState<Save>(() => readSave());
  const [phase, setPhase] = useState<Phase>(() => (boot.run?.finished ? 'over' : 'ready'));
  const [hasRun, setHasRun] = useState(() => !!boot.run && !boot.run.finished);
  const [hud, setHud] = useState(() => ({ score: boot.run?.score ?? 0, best: boot.best }));
  const [newBest, setNewBest] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<{ best: number; startBest: number; run: Run } | null>(null);
  if (stateRef.current === null) {
    stateRef.current = { best: boot.best, startBest: boot.best, run: boot.run ?? createRun() };
  }
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const activeRef = useRef(active);
  activeRef.current = active;
  const onGameOverRef = useRef(onGameOver);
  onGameOverRef.current = onGameOver;

  const paletteRef = useRef<Palette | null>(null);
  const fxRef = useRef<Fx>({ wing: 0, ground: 0, time: 0 });
  const drawRef = useRef<(() => void) | null>(null);

  const persist = useCallback(() => {
    const st = stateRef.current!;
    saveToyState<Save>(STORAGE_KEY, { best: st.best, run: st.run });
  }, []);

  const endRun = useCallback(() => {
    const st = stateRef.current!;
    const run = st.run;
    if (run.finished) return;
    run.finished = true;
    const prevBest = st.startBest;
    if (run.score > st.best) st.best = run.score;
    persist();
    setHud({ score: run.score, best: st.best });
    setNewBest(run.score > prevBest && run.score > 0);
    setPhase('over');
    onGameOverRef.current?.(run.score, { best: st.best });
  }, [persist]);

  const startFresh = useCallback(() => {
    if (!activeRef.current) return;
    const st = stateRef.current!;
    st.startBest = st.best;
    st.run = createRun();
    fxRef.current = { wing: 0, ground: 0, time: 0 };
    persist();
    setNewBest(false);
    setHasRun(false);
    setHud({ score: 0, best: st.best });
    setPhase('playing');
  }, [persist]);

  const resume = useCallback(() => {
    if (!activeRef.current) return;
    if (stateRef.current!.run.finished) return;
    setPhase('playing');
  }, []);

  const flap = useCallback(() => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const run = stateRef.current!.run;
    if (run.finished) return;
    run.vy = FLAP_V;
    fxRef.current.wing = 1;
  }, []);

  const stepRun = (run: Run, h: number) => {
    const fx = fxRef.current;
    const speed = speedFor(run.score);
    fx.ground = (fx.ground + speed * h) % 26;

    run.vy = Math.min(MAX_FALL, run.vy + GRAVITY * h);
    run.birdY += run.vy * h;

    let scored = false;
    for (const p of run.pipes) {
      p.x -= speed * h;
      if (!p.passed && p.x + PIPE_W < BIRD_X) {
        p.passed = true;
        run.score += 1;
        scored = true;
      }
    }

    const last = run.pipes[run.pipes.length - 1];
    if (last && last.x < W + 20) {
      const gap = gapFor(run.score);
      run.pipes.push({ x: last.x + PIPE_SPACING, y: randGap(gap, last.y), g: gap / 2, passed: false });
    }
    while (run.pipes.length > 2 && run.pipes[0].x + PIPE_W < -24) run.pipes.shift();

    if (scored) {
      const st = stateRef.current!;
      if (run.score > st.best) st.best = run.score;
      persist();
      setHud({ score: run.score, best: st.best });
    }

    let dead = false;
    if (run.birdY - BIRD_R <= 0) {
      run.birdY = BIRD_R;
      dead = true;
    }
    if (run.birdY + BIRD_R >= GROUND_Y) {
      run.birdY = GROUND_Y - BIRD_R;
      dead = true;
    }
    const hitR = BIRD_R - 1.5;
    for (const p of run.pipes) {
      if (p.x > BIRD_X + BIRD_R || p.x + PIPE_W < BIRD_X - BIRD_R) continue;
      const top = p.y - p.g;
      const bottom = p.y + p.g;
      const hitsTop = circleRect(BIRD_X, run.birdY, hitR, p.x, -1000, PIPE_W, top + 1000);
      const hitsBottom = circleRect(BIRD_X, run.birdY, hitR, p.x, bottom, PIPE_W, GROUND_Y - bottom);
      if (hitsTop || hitsBottom) {
        dead = true;
        break;
      }
    }
    if (dead) endRun();
  };

  const draw = () => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sx = canvas.width / W;
    const sy = canvas.height / H;
    if (!(sx > 0) || !(sy > 0)) return;
    if (!paletteRef.current) paletteRef.current = readPalette(root);
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawScene(ctx, paletteRef.current, stateRef.current!.run, fxRef.current, phaseRef.current === 'ready');
  };
  drawRef.current = draw;

  // Keep the backing store crisp and re-read theme variables when the theme changes.
  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    const sync = () => {
      const rect = root.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      paletteRef.current = readPalette(root);
      drawRef.current?.();
    };
    const onTheme = () => {
      paletteRef.current = readPalette(root);
      drawRef.current?.();
    };

    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(root);
    const mo = new MutationObserver(onTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, []);

  // Main loop: only alive while playing and the card is fully active.
  useEffect(() => {
    if (phase !== 'playing' || !active) return;
    const run = stateRef.current!.run;
    if (run.finished) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
      last = ts;
      const fx = fxRef.current;
      fx.time += dt;
      fx.wing = Math.max(0, fx.wing - dt * 4.2);
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 10) {
        acc -= STEP;
        guard += 1;
        stepRun(run, STEP);
        if (run.finished) {
          acc = 0;
          break;
        }
      }
      if (acc > STEP * 4) acc = 0;
      drawRef.current?.();
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      persist();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, active, persist]);

  // Persist on page hide / reload so Continue picks up the current run.
  useEffect(() => {
    const saveIfPlaying = () => {
      if (phaseRef.current === 'playing') persist();
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') saveIfPlaying();
    };
    window.addEventListener('pagehide', saveIfPlaying);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', saveIfPlaying);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [persist]);

  // Keyboard: Space / ArrowUp flaps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'ArrowUp') return;
      if (!activeRef.current || phaseRef.current !== 'playing') return;
      e.preventDefault();
      if (e.repeat) return;
      flap();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flap]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!e.isPrimary) return;
    flap();
  };

  return (
    <div
      ref={rootRef}
      className="toy-game toy-flappy"
      onPointerDown={onPointerDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvasRef} className="toy-flappy__canvas" aria-hidden="true" />

      {phase === 'playing' && (
        <div className="tf-hud">
          <span className="tf-stat">
            <span>{s.score}</span>
            <b key={hud.score} className="tf-stat__pop">
              {hud.score}
            </b>
          </span>
          <span className="tf-stat">
            <span>{s.best}</span>
            <b>{hud.best}</b>
          </span>
        </div>
      )}

      {phase === 'ready' && (
        <div className="tf-overlay">
          <span className="tf-kicker">{tx.kicker}</span>
          <h3 className="tf-title">{tx.title}</h3>
          <p className="tf-hint">{tx.hint}</p>
          <button
            type="button"
            className="tf-btn"
            disabled={!active}
            onClick={() => (hasRun ? resume() : startFresh())}
          >
            {hasRun ? s.continue : s.start}
          </button>
          {hud.best > 0 && (
            <span className="tf-meta">
              {s.best} <b>{hud.best}</b>
            </span>
          )}
          {!active && <span className="tf-slide">{s.slide}</span>}
        </div>
      )}

      {phase === 'over' && (
        <div className="tf-overlay tf-overlay--over">
          <span className="tf-kicker">{s.gameOver}</span>
          <strong className="tf-over__score">{hud.score}</strong>
          <div className="tf-over__row">
            <span className="tf-meta">
              {s.best} <b>{hud.best}</b>
            </span>
            {newBest && <span className="tf-badge">{tx.newBest}</span>}
          </div>
          <button type="button" className="tf-btn" disabled={!active} onClick={startFresh}>
            {s.playAgain}
          </button>
          {!active && <span className="tf-slide">{s.slide}</span>}
        </div>
      )}

      {phase === 'playing' && !active && (
        <div className="tf-overlay tf-overlay--paused">
          <span className="tf-paused">{s.paused}</span>
          <span className="tf-slide">{s.slide}</span>
        </div>
      )}
    </div>
  );
}
