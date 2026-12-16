import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { loadToyState, saveToyState } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './JumpGame.css';

const STORAGE_KEY = 'jump-jump';
const W = 360;
const H = 360;
const ANCHOR_X = 90;
const MAX_DIST = 250;
const G_JUMP = 1900;
const CHARGE_RATE = 1 / 1.05;
const STEP = 1 / 120;
const BLOCK_H = 30;
const TAU = Math.PI * 2;

type Phase = 'ready' | 'playing' | 'over';
type Mode = 'stand' | 'charge' | 'fly';
type LandKind = 'perfect' | 'nice' | 'ok';

interface Plat {
  /** Left edge in world coordinates. */
  x: number;
  w: number;
  /** Top surface (where the player's feet rest). */
  y: number;
  hue: number;
}

interface JumpRun {
  /** platforms[0] is the block under the player, platforms[1] is the next target. */
  platforms: Plat[];
  /** Player centre in world coordinates. */
  px: number;
  /** Player feet in world coordinates. */
  py: number;
  score: number;
  finished: boolean;
}

interface Save {
  best: number;
  run: JumpRun | null;
}

interface FloatText {
  text: string;
  wx: number;
  wy: number;
  life: number;
  kind: LandKind;
}

interface Ring {
  x: number;
  y: number;
  life: number;
}

interface Sim {
  best: number;
  /** Best score when the current run started/resumed — used for the "new best" badge. */
  startBest: number;
  run: JumpRun;
  mode: Mode;
  charge: number;
  vx: number;
  vy: number;
  camX: number;
  wobble: number;
  landSquash: number;
  time: number;
  fxText: FloatText | null;
  ring: Ring | null;
}

type FlightResult = { type: 'land'; kind: LandKind; gain: number } | { type: 'fall' } | null;

interface Palette {
  bg2: string;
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
    text: get('--text', '#f4f1e7'),
    accent: get('--accent', '#b8c7e6'),
    accent2: get('--accent-2', '#d3b9d9'),
    accent3: get('--accent-3', '#e6b8a4'),
  };
}

function makeNext(prev: Plat, score: number): Plat {
  const w = 50 + Math.random() * Math.max(16, 34 - score * 0.9);
  const gap = 32 + Math.random() * Math.min(32 + score * 1.8, 92);
  let x = prev.x + prev.w + gap;
  // Keep the next block comfortably on screen while aiming.
  const prevCenter = prev.x + prev.w / 2;
  const maxCenter = prevCenter + 198;
  if (x + w / 2 > maxCenter) x = maxCenter - w / 2;
  const y = clamp(prev.y + (Math.random() * 2 - 1) * 15, 250, 282);
  return { x, w, y, hue: Math.floor(Math.random() * 3) };
}

function makeSim(best: number, run: JumpRun): Sim {
  return {
    best,
    startBest: best,
    run,
    mode: 'stand',
    charge: 0,
    vx: 0,
    vy: 0,
    camX: run.platforms[0].x + run.platforms[0].w / 2 - ANCHOR_X,
    wobble: 0,
    landSquash: 0,
    time: 0,
    fxText: null,
    ring: null,
  };
}

function createWorld(best: number): Sim {
  const p0: Plat = { x: 40, w: 76, y: 268, hue: 0 };
  const p1 = makeNext(p0, 0);
  return makeSim(best, {
    platforms: [p0, p1],
    px: p0.x + p0.w / 2,
    py: p0.y,
    score: 0,
    finished: false,
  });
}

function readBoot(): { sim: Sim; resumable: boolean; finished: boolean } {
  const raw = loadToyState<Partial<Save> | null>(STORAGE_KEY, null);
  const best = typeof raw?.best === 'number' && Number.isFinite(raw.best) ? Math.max(0, Math.floor(raw.best)) : 0;
  const r = raw?.run;
  if (r && Array.isArray(r.platforms) && r.platforms.length >= 2 && typeof r.px === 'number' && typeof r.py === 'number') {
    const plats: Plat[] = [];
    let ok = true;
    for (const p of r.platforms.slice(0, 2)) {
      if (!p || typeof p.x !== 'number' || typeof p.w !== 'number' || typeof p.y !== 'number') {
        ok = false;
        break;
      }
      if (!Number.isFinite(p.x) || !Number.isFinite(p.w) || !Number.isFinite(p.y)) {
        ok = false;
        break;
      }
      plats.push({
        x: p.x,
        w: clamp(p.w, 34, 140),
        y: clamp(p.y, 220, 300),
        hue: clamp(Math.floor(Number(p.hue) || 0), 0, 2),
      });
    }
    if (ok && Number.isFinite(r.px) && Number.isFinite(r.py)) {
      const score = typeof r.score === 'number' && Number.isFinite(r.score) ? Math.max(0, Math.floor(r.score)) : 0;
      const finished = !!r.finished;
      const run: JumpRun = {
        platforms: plats,
        px: r.px,
        py: finished ? Math.max(r.py, H + 40) : r.py,
        score,
        finished,
      };
      return { sim: makeSim(Math.max(best, score), run), resumable: !finished, finished };
    }
  }
  return { sim: createWorld(best), resumable: false, finished: false };
}

function stepFlight(sim: Sim, h: number): FlightResult {
  const run = sim.run;
  const next = run.platforms[1];
  const prevY = run.py;
  sim.vy += G_JUMP * h;
  run.px += sim.vx * h;
  run.py += sim.vy * h;

  // Only the next platform is a valid landing spot.
  if (sim.vy > 0 && prevY <= next.y && run.py >= next.y) {
    if (run.px >= next.x + 2 && run.px <= next.x + next.w - 2) {
      run.py = next.y;
      const off = Math.abs(run.px - (next.x + next.w / 2));
      const kind: LandKind = off <= 5 ? 'perfect' : off <= 12 ? 'nice' : 'ok';
      const bonus = kind === 'perfect' ? 2 : kind === 'nice' ? 1 : 0;
      const gain = 1 + bonus;
      run.score += gain;
      if (run.score > sim.best) sim.best = run.score;

      run.platforms = [next, makeNext(next, run.score)];
      sim.mode = 'stand';
      sim.vx = 0;
      sim.vy = 0;
      sim.charge = 0;
      sim.landSquash = 1;
      return { type: 'land', kind, gain };
    }
  }
  if (sim.vy > 0 && run.py > H + 46) return { type: 'fall' };
  return null;
}

function drawBackdrop(ctx: CanvasRenderingContext2D, pal: Palette, camX: number) {
  // Big soft sun / moon
  const halo = ctx.createRadialGradient(286, 76, 4, 286, 76, 100);
  halo.addColorStop(0, rgba(pal.accent2, 0.26));
  halo.addColorStop(1, rgba(pal.accent2, 0));
  ctx.fillStyle = halo;
  dot(ctx, 286, 76, 100);
  ctx.fillStyle = rgba(pal.accent2, 0.34);
  dot(ctx, 286, 76, 24);

  // Parallax floating slabs
  const shift = camX * 0.28;
  const slabs: Array<[number, number, number, number, number]> = [
    [90, 118, 120, 10, 0.055],
    [230, 168, 84, 8, 0.045],
    [340, 96, 130, 11, 0.05],
    [520, 148, 110, 9, 0.055],
    [710, 108, 140, 10, 0.045],
  ];
  for (const [bx, by, bw, bh, al] of slabs) {
    const x = (((bx - shift) % 820) + 820) % 820 - 130;
    ctx.fillStyle = rgba(pal.text, al);
    rr(ctx, x, by, bw, bh, bh / 2);
    ctx.fill();
  }

  // Dotted baseline
  ctx.fillStyle = rgba(pal.text, 0.1);
  const off = (((camX * 0.55) % 24) + 24) % 24;
  for (let x = -off; x < W + 24; x += 24) {
    ctx.beginPath();
    ctx.arc(x, 340, 1.6, 0, TAU);
    ctx.fill();
  }
}

function drawPlatform(ctx: CanvasRenderingContext2D, pal: Palette, sx: number, p: Plat, isNext: boolean) {
  const base = p.hue === 0 ? pal.accent : p.hue === 1 ? pal.accent2 : pal.accent3;
  const { w, y } = p;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(sx + w / 2, y + BLOCK_H + 15, w * 0.46, 6, 0, 0, TAU);
  ctx.fill();

  // Front face
  rr(ctx, sx, y, w, BLOCK_H, 8);
  ctx.fillStyle = base;
  ctx.fill();
  const grad = ctx.createLinearGradient(0, y, 0, y + BLOCK_H);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.24)');
  rr(ctx, sx, y, w, BLOCK_H, 8);
  ctx.fillStyle = grad;
  ctx.fill();

  // 2.5D top face
  ctx.beginPath();
  ctx.moveTo(sx - 4, y - 7);
  ctx.lineTo(sx + w + 4, y - 7);
  ctx.lineTo(sx + w, y + 1.5);
  ctx.lineTo(sx, y + 1.5);
  ctx.closePath();
  ctx.fillStyle = base;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.30)';
  ctx.fill();

  // Crisp top edge
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(sx - 4, y - 7);
  ctx.lineTo(sx + w + 4, y - 7);
  ctx.stroke();

  // Centre notch — the aim cue for the landing bonus
  ctx.fillStyle = rgba(pal.bg2, isNext ? 0.62 : 0.38);
  rr(ctx, sx + w / 2 - 1.5, y - 7, 3, 8, 1.5);
  ctx.fill();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  pal: Palette,
  sim: Sim,
  x: number,
  y: number,
  grounded: boolean,
) {
  const charging = sim.mode === 'charge';
  const flying = sim.mode === 'fly';
  const sx = 1 + sim.landSquash * 0.16 + (charging ? sim.charge * 0.16 : 0);
  const sy = 1 - sim.landSquash * 0.2 - (charging ? sim.charge * 0.26 : 0);
  const tilt = flying ? clamp(sim.vx * 0.0005, -0.14, 0.18) : Math.sin(sim.time * 46) * sim.wobble * 0.12;

  if (grounded) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 15 * sx, 4.2, 0, 0, TAU);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(sx, sy);

  // Block body
  rr(ctx, -13, -26, 26, 26, 8);
  ctx.fillStyle = pal.text;
  ctx.fill();

  // Sheen
  ctx.fillStyle = rgba(pal.bg2, 0.16);
  rr(ctx, -9, -23.5, 18, 5, 2.5);
  ctx.fill();

  // Cheeks
  ctx.fillStyle = rgba(pal.accent3, 0.6);
  dot(ctx, -8.6, -11.4, 2.4);
  dot(ctx, 8.6, -11.4, 2.4);

  // Eyes
  if (charging && sim.charge > 0.75) {
    ctx.strokeStyle = pal.bg2;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, -15.6);
    ctx.lineTo(-3.4, -15.6);
    ctx.moveTo(3.4, -15.6);
    ctx.lineTo(7, -15.6);
    ctx.stroke();
  } else {
    ctx.fillStyle = pal.bg2;
    dot(ctx, -5, -15.5, 2.1);
    dot(ctx, 5, -15.5, 2.1);
  }

  // Mouth
  ctx.strokeStyle = pal.bg2;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (charging) {
    ctx.moveTo(-2.4, -10.4);
    ctx.lineTo(2.4, -10.4);
  } else {
    ctx.arc(0, -12, 3.2, 0.18 * Math.PI, 0.82 * Math.PI);
  }
  ctx.stroke();

  ctx.restore();
}

function drawJumpScene(ctx: CanvasRenderingContext2D, pal: Palette, sim: Sim) {
  const run = sim.run;
  drawBackdrop(ctx, pal, sim.camX);

  const cur = run.platforms[0];
  const next = run.platforms[1];
  drawPlatform(ctx, pal, cur.x - sim.camX, cur, false);
  drawPlatform(ctx, pal, next.x - sim.camX, next, true);

  // Landing shock ring
  if (sim.ring) {
    const k = 1 - clamp(sim.ring.life, 0, 1);
    ctx.save();
    ctx.globalAlpha = clamp(sim.ring.life, 0, 1) * 0.9;
    ctx.strokeStyle = pal.accent2;
    ctx.lineWidth = 2.4 * (1 - k * 0.5);
    ctx.beginPath();
    ctx.ellipse(sim.ring.x - sim.camX, sim.ring.y + 2, 12 + k * 28, 4 + k * 9, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  drawPlayer(ctx, pal, sim, run.px - sim.camX, run.py, sim.mode !== 'fly');

  // Floating feedback text
  if (sim.fxText) {
    const f = sim.fxText;
    ctx.save();
    ctx.globalAlpha = clamp(f.life * 1.5, 0, 1);
    ctx.font = '600 13px ui-monospace, "JetBrains Mono", "SFMono-Regular", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fx = f.wx - sim.camX;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = pal.bg2;
    ctx.strokeText(f.text, fx, f.wy);
    ctx.fillStyle = f.kind === 'perfect' ? pal.accent3 : f.kind === 'nice' ? pal.accent2 : pal.text;
    ctx.fillText(f.text, fx, f.wy);
    ctx.restore();
  }
}

export function JumpGame({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const tx =
    lang === 'zh'
      ? {
          kicker: '蓄力起跳',
          title: '跳一跳',
          hint: '按住蓄力，松开起跳。落在方块中心附近可获额外加分。',
          perfect: '完美',
          nice: '不错',
          newBest: '新纪录',
        }
      : lang === 'yue'
        ? {
            kicker: '蓄力起跳',
            title: '跳一跳',
            hint: '撳住蓄力，放手起跳。落喺方塊中間附近有額外加分。',
            perfect: '完美',
            nice: '唔錯',
            newBest: '新紀錄',
          }
        : {
            kicker: 'Hold & release',
            title: 'Jump Jump',
            hint: 'Hold to charge, release to jump. Nail the centre for a bonus.',
            perfect: 'Perfect',
            nice: 'Nice',
            newBest: 'New best',
          };
  const txRef = useRef(tx);
  txRef.current = tx;

  const [boot] = useState(() => readBoot());
  const [phase, setPhase] = useState<Phase>(() => (boot.finished ? 'over' : 'ready'));
  const [hasRun, setHasRun] = useState(() => boot.resumable);
  const [hud, setHud] = useState(() => ({ score: boot.sim.run.score, best: boot.sim.best }));
  const [newBest, setNewBest] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const meterRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<Sim | null>(null);
  if (simRef.current === null) simRef.current = boot.sim;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const activeRef = useRef(active);
  activeRef.current = active;
  const onGameOverRef = useRef(onGameOver);
  onGameOverRef.current = onGameOver;

  const paletteRef = useRef<Palette | null>(null);
  const drawRef = useRef<(() => void) | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const persist = useCallback(() => {
    const sim = simRef.current!;
    const run = sim.run;
    // Mid-air flight state isn't serialisable, so keep the last grounded save
    // (the original platforms are still intact while the player is airborne).
    if (sim.mode === 'fly' && !run.finished) return;
    const snapshot: JumpRun = {
      platforms: run.platforms,
      px: Math.round(run.px * 100) / 100,
      py: Math.round(run.py * 100) / 100,
      score: run.score,
      finished: run.finished,
    };
    saveToyState<Save>(STORAGE_KEY, { best: sim.best, run: snapshot });
  }, []);

  const endRun = useCallback(() => {
    const sim = simRef.current!;
    const run = sim.run;
    if (run.finished) return;
    run.finished = true;
    if (run.py < H + 40) run.py = H + 40;
    sim.mode = 'stand';
    sim.charge = 0;
    if (run.score > sim.best) sim.best = run.score;
    persist();
    setHud({ score: run.score, best: sim.best });
    setNewBest(run.score > sim.startBest && run.score > 0);
    setPhase('over');
    onGameOverRef.current?.(run.score, { best: sim.best });
  }, [persist]);

  const playAgain = useCallback(() => {
    if (!activeRef.current) return;
    const prev = simRef.current!;
    simRef.current = createWorld(prev.best);
    pointerIdRef.current = null;
    if (meterRef.current) meterRef.current.style.width = '0%';
    persist();
    setNewBest(false);
    setHasRun(false);
    setHud({ score: 0, best: prev.best });
    setPhase('playing');
  }, [persist]);

  const resume = useCallback(() => {
    if (!activeRef.current) return;
    const sim = simRef.current!;
    if (sim.run.finished) return;
    sim.mode = 'stand';
    sim.charge = 0;
    setPhase('playing');
  }, []);

  const startCharge = useCallback(() => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const sim = simRef.current!;
    if (sim.mode !== 'stand' || sim.run.finished) return;
    sim.mode = 'charge';
    sim.charge = 0;
  }, []);

  const cancelCharge = useCallback(() => {
    const sim = simRef.current;
    if (sim && sim.mode === 'charge') {
      sim.mode = 'stand';
      sim.charge = 0;
    }
  }, []);

  const releaseCharge = useCallback(() => {
    const sim = simRef.current!;
    if (sim.mode !== 'charge') return;
    if (!activeRef.current || phaseRef.current !== 'playing') {
      sim.mode = 'stand';
      sim.charge = 0;
      return;
    }
    const run = sim.run;
    const cur = run.platforms[0];
    const dist = sim.charge * MAX_DIST;
    // Releasing too early just cancels the jump instead of falling off.
    const minDist = Math.max(cur.x + cur.w + 8 - run.px, 24);
    if (dist < minDist) {
      sim.mode = 'stand';
      sim.charge = 0;
      sim.wobble = 1;
      return;
    }
    const c = Math.max(sim.charge, 0.2);
    const t = 0.42 + 0.26 * c;
    sim.vx = dist / t;
    sim.vy = -0.5 * G_JUMP * t;
    sim.mode = 'fly';
    sim.charge = 0;
    sim.wobble = 0;
  }, []);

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
    drawJumpScene(ctx, paletteRef.current, simRef.current!);
  };
  drawRef.current = draw;

  // Canvas sizing + theme changes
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

  // Game loop — paused whenever the card is not active or not playing
  useEffect(() => {
    if (phase !== 'playing' || !active) return;
    const sim = simRef.current!;
    if (sim.run.finished) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
      last = ts;
      const cur = simRef.current!;
      cur.time += dt;

      // Camera eases so the current platform settles at the anchor
      const plat = cur.run.platforms[0];
      const camTarget = plat.x + plat.w / 2 - ANCHOR_X;
      cur.camX += (camTarget - cur.camX) * (1 - Math.exp(-dt * 9));

      if (cur.landSquash > 0) cur.landSquash = Math.max(0, cur.landSquash - dt * 4.6);
      if (cur.wobble > 0) cur.wobble = Math.max(0, cur.wobble - dt * 4.2);
      if (cur.fxText) {
        cur.fxText.life -= dt * 1.1;
        cur.fxText.wy -= dt * 26;
        if (cur.fxText.life <= 0) cur.fxText = null;
      }
      if (cur.ring) {
        cur.ring.life -= dt * 2.8;
        if (cur.ring.life <= 0) cur.ring = null;
      }
      if (cur.mode === 'charge') cur.charge = Math.min(1, cur.charge + dt * CHARGE_RATE);

      if (cur.mode === 'fly') {
        acc += dt;
        let guard = 0;
        while (acc >= STEP && guard < 12 && cur.mode === 'fly') {
          acc -= STEP;
          guard += 1;
          const res = stepFlight(cur, STEP);
          if (!res) continue;
          if (res.type === 'fall') {
            acc = 0;
            endRun();
            break;
          }
          const labels = txRef.current;
          const prefix = res.kind === 'perfect' ? labels.perfect : res.kind === 'nice' ? labels.nice : '';
          const landed = cur.run.platforms[0];
          cur.ring = { x: cur.run.px, y: landed.y, life: 1 };
          cur.fxText = {
            text: prefix ? `${prefix} +${res.gain}` : `+${res.gain}`,
            wx: cur.run.px,
            wy: landed.y - 46,
            life: 1,
            kind: res.kind,
          };
          acc = 0;
          persist();
          setHud({ score: cur.run.score, best: cur.best });
        }
        if (acc > STEP * 4) acc = 0;
      } else {
        acc = 0;
      }

      if (meterRef.current) {
        const pct = cur.mode === 'charge' ? cur.charge : 0;
        meterRef.current.style.width = `${(pct * 100).toFixed(1)}%`;
      }
      drawRef.current?.();
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      const s2 = simRef.current!;
      if (s2.mode === 'charge') {
        s2.mode = 'stand';
        s2.charge = 0;
      }
      pointerIdRef.current = null;
      if (meterRef.current) meterRef.current.style.width = '0%';
      persist();
    };
  }, [phase, active, persist, endRun]);

  // Persist on page hide / reload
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

  // Keyboard: hold Space / ArrowUp / Enter to charge, release to jump
  useEffect(() => {
    const isJumpKey = (code: string) => code === 'Space' || code === 'ArrowUp' || code === 'Enter';
    const onDown = (e: KeyboardEvent) => {
      if (!isJumpKey(e.code)) return;
      if (!activeRef.current || phaseRef.current !== 'playing') return;
      e.preventDefault();
      if (e.repeat) return;
      startCharge();
    };
    const onUp = (e: KeyboardEvent) => {
      if (!isJumpKey(e.code)) return;
      if (phaseRef.current !== 'playing') return;
      if (activeRef.current) e.preventDefault();
      releaseCharge();
    };
    const onBlur = () => cancelCharge();
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [startCharge, releaseCharge, cancelCharge]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture failures
    }
    startCharge();
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    if (e.type === 'pointercancel') cancelCharge();
    else releaseCharge();
  };

  return (
    <div
      ref={rootRef}
      className="toy-game toy-jump"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvasRef} className="toy-jump__canvas" aria-hidden="true" />

      {phase === 'playing' && (
        <>
          <div className="jg-hud">
            <span className="jg-stat">
              <span>{s.score}</span>
              <b key={hud.score} className="jg-stat__pop">
                {hud.score}
              </b>
            </span>
            <span className="jg-stat">
              <span>{s.best}</span>
              <b>{hud.best}</b>
            </span>
          </div>
          <div className="jg-meter" aria-hidden="true">
            <div ref={meterRef} className="jg-meter__fill" />
          </div>
        </>
      )}

      {phase === 'ready' && (
        <div className="jg-overlay">
          <span className="jg-kicker">{tx.kicker}</span>
          <h3 className="jg-title">{tx.title}</h3>
          <p className="jg-hint">{tx.hint}</p>
          <button
            type="button"
            className="jg-btn"
            disabled={!active}
            onClick={() => (hasRun ? resume() : playAgain())}
          >
            {hasRun ? s.continue : s.start}
          </button>
          {hud.best > 0 && (
            <span className="jg-chip">
              {s.best} <b>{hud.best}</b>
            </span>
          )}
          {!active && <span className="jg-slide">{s.slide}</span>}
        </div>
      )}

      {phase === 'over' && (
        <div className="jg-overlay jg-overlay--over">
          <span className="jg-kicker">{s.gameOver}</span>
          <strong className="jg-over__score">{hud.score}</strong>
          <div className="jg-over__row">
            <span className="jg-chip">
              {s.best} <b>{hud.best}</b>
            </span>
            {newBest && <span className="jg-badge">{tx.newBest}</span>}
          </div>
          <button type="button" className="jg-btn" disabled={!active} onClick={playAgain}>
            {s.playAgain}
          </button>
          {!active && <span className="jg-slide">{s.slide}</span>}
        </div>
      )}

      {phase === 'playing' && !active && (
        <div className="jg-overlay jg-overlay--paused">
          <span className="jg-paused">{s.paused}</span>
          <span className="jg-slide">{s.slide}</span>
        </div>
      )}
    </div>
  );
}
