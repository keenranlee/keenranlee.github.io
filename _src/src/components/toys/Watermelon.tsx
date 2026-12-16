import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { loadToyState, saveToyState } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './Watermelon.css';

const STORAGE_KEY = 'watermelon';
const W = 360;
const H = 360;
const LEFT = 14;
const RIGHT = W - 14;
const TOP = 50;
const FLOOR = H - 10;
const DROP_Y = 67;
const DANGER_Y = 95;
const OVERFLOW_LIMIT = 1.5;
const DROP_COOLDOWN = 0.36;
const GRAVITY = 1500;
const RESTITUTION = 0.06;
const STEP = 1 / 120;
const TAU = Math.PI * 2;

const TIERS = [
  { r: 11, color: '#d94f5f' }, // cherry
  { r: 15, color: '#8a6ad6' }, // grape
  { r: 19, color: '#ef8a3a' }, // orange
  { r: 24, color: '#e9c247' }, // lemon
  { r: 30, color: '#7eb356' }, // kiwi
  { r: 36, color: '#f08fa4' }, // peach
  { r: 43, color: '#dfa43a' }, // pineapple
  { r: 52, color: '#3f9d67' }, // watermelon
] as const;
const DROP_TIERS = [0, 1, 2, 3] as const;
const DROP_WEIGHTS = [0.34, 0.3, 0.22, 0.14] as const;
const MERGE_POINTS = [1, 3, 6, 10, 15, 21, 28, 36] as const;

type Phase = 'ready' | 'playing' | 'over';

interface Body {
  id: number;
  tier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  inv: number;
}

interface SavedBody {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface SavedRun {
  bodies: SavedBody[];
  tier: number;
  dropX: number;
  score: number;
  topTier: number;
  overflow: number;
  finished: boolean;
}

interface Save {
  best: number;
  run: SavedRun | null;
}

interface Pop {
  x: number;
  y: number;
  r: number;
  tier: number;
  life: number;
  big: boolean;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
}

interface Sim {
  best: number;
  /** Best score when the current run started/resumed — used for the "new best" badge. */
  startBest: number;
  bodies: Body[];
  tier: number;
  dropX: number;
  score: number;
  topTier: number;
  overflow: number;
  cooldown: number;
  finished: boolean;
  time: number;
  nextId: number;
  pops: Pop[];
  floaters: Floater[];
}

interface Palette {
  bg2: string;
  bg3: string;
  text: string;
  accent: string;
  accent2: string;
  accent3: string;
  surface: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (n: number) => Math.round(n * 100) / 100;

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
    surface: get('--surface', 'rgba(255,255,255,0.05)'),
  };
}

function makeBody(tier: number, x: number, y: number, vx: number, vy: number, id: number): Body {
  const r = TIERS[clamp(tier, 0, TIERS.length - 1)].r;
  return { id, tier, x, y, vx, vy, r, inv: 1 / (r * r) };
}

function randomTier(): number {
  let v = Math.random();
  for (let i = 0; i < DROP_TIERS.length; i++) {
    if (v < DROP_WEIGHTS[i]) return DROP_TIERS[i];
    v -= DROP_WEIGHTS[i];
  }
  return DROP_TIERS[0];
}

function createSim(best: number): Sim {
  return {
    best,
    startBest: best,
    bodies: [],
    tier: randomTier(),
    dropX: W / 2,
    score: 0,
    topTier: 0,
    overflow: 0,
    cooldown: 0,
    finished: false,
    time: 0,
    nextId: 1,
    pops: [],
    floaters: [],
  };
}

function readBoot(): { sim: Sim; resumable: boolean; finished: boolean } {
  const raw = loadToyState<Partial<Save> | null>(STORAGE_KEY, null);
  const best = typeof raw?.best === 'number' && Number.isFinite(raw.best) ? Math.max(0, Math.floor(raw.best)) : 0;
  const r = raw?.run;
  if (!r || !Array.isArray(r.bodies)) {
    return { sim: createSim(best), resumable: false, finished: false };
  }

  const bodies: Body[] = [];
  let id = 1;
  for (const b of r.bodies.slice(0, 64)) {
    if (!b || typeof b.x !== 'number' || typeof b.y !== 'number' || typeof b.t !== 'number') continue;
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.t)) continue;
    const tier = clamp(Math.floor(b.t), 0, TIERS.length - 1);
    const rad = TIERS[tier].r;
    bodies.push(
      makeBody(
        tier,
        clamp(b.x, LEFT + rad, RIGHT - rad),
        clamp(b.y, 0, FLOOR - rad),
        typeof b.vx === 'number' && Number.isFinite(b.vx) ? b.vx : 0,
        typeof b.vy === 'number' && Number.isFinite(b.vy) ? b.vy : 0,
        id++,
      ),
    );
  }
  const rawTier = typeof r.tier === 'number' ? Math.floor(r.tier) : 0;
  const tier = clamp(rawTier, 0, DROP_TIERS.length - 1);
  const score = typeof r.score === 'number' && Number.isFinite(r.score) ? Math.max(0, Math.floor(r.score)) : 0;
  let topTier = typeof r.topTier === 'number' && Number.isFinite(r.topTier) ? clamp(Math.floor(r.topTier), 0, TIERS.length - 1) : 0;
  for (const b of bodies) topTier = Math.max(topTier, b.tier);
  const overflow = typeof r.overflow === 'number' && Number.isFinite(r.overflow) ? clamp(r.overflow, 0, OVERFLOW_LIMIT) : 0;
  const dropR = TIERS[tier].r;
  const bestNow = Math.max(best, score);
  const sim: Sim = {
    best: bestNow,
    startBest: bestNow,
    bodies,
    tier,
    dropX: clamp(typeof r.dropX === 'number' && Number.isFinite(r.dropX) ? r.dropX : W / 2, LEFT + dropR, RIGHT - dropR),
    score,
    topTier,
    overflow,
    cooldown: 0,
    finished: !!r.finished,
    time: 0,
    nextId: id,
    pops: [],
    floaters: [],
  };
  return { sim, resumable: !sim.finished, finished: sim.finished };
}

function stepPhysics(sim: Sim, dt: number) {
  const bodies = sim.bodies;

  // Integrate
  for (const b of bodies) {
    b.vy += GRAVITY * dt;
    b.vx *= 0.999;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }

  // Merge equal tiers on contact (each fruit merges at most once per step)
  const dead = new Set<Body>();
  const newborns: Body[] = [];
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (dead.has(a)) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (dead.has(b) || a.tier !== b.tier) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const sum = a.r + b.r;
      if (dx * dx + dy * dy >= sum * sum) continue;

      dead.add(a);
      dead.add(b);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const gain = MERGE_POINTS[a.tier];
      sim.score += gain;
      const nextTier = a.tier + 1;
      if (nextTier < TIERS.length) {
        const nr = TIERS[nextTier].r;
        const nb = makeBody(
          nextTier,
          clamp(mx, LEFT + nr, RIGHT - nr),
          Math.min(my, FLOOR - nr),
          (a.vx + b.vx) * 0.5,
          (a.vy + b.vy) * 0.5 - 70,
          sim.nextId++,
        );
        newborns.push(nb);
        sim.topTier = Math.max(sim.topTier, nextTier);
        sim.pops.push({ x: nb.x, y: nb.y, r: nb.r, tier: nextTier, life: 1, big: false });
      } else {
        // Two watermelons pop for a big bonus
        sim.topTier = Math.max(sim.topTier, a.tier);
        sim.pops.push({ x: mx, y: my, r: a.r * 1.25, tier: a.tier, life: 1, big: true });
      }
      sim.floaters.push({ x: clamp(mx, LEFT + 22, RIGHT - 22), y: Math.max(my - a.r, TOP + 14), text: `+${gain}`, life: 1 });
      break;
    }
  }
  if (dead.size > 0) {
    for (let i = bodies.length - 1; i >= 0; i--) {
      if (dead.has(bodies[i])) bodies.splice(i, 1);
    }
    for (const nb of newborns) bodies.push(nb);
    if (sim.score > sim.best) sim.best = sim.score;
  }

  // Collision solver: walls + pairwise circle collisions
  for (let iter = 0; iter < 4; iter++) {
    for (const b of bodies) {
      if (b.x - b.r < LEFT) {
        b.x = LEFT + b.r;
        if (b.vx < 0) b.vx = -b.vx < 26 ? 0 : -b.vx * RESTITUTION;
      } else if (b.x + b.r > RIGHT) {
        b.x = RIGHT - b.r;
        if (b.vx > 0) b.vx = b.vx < 26 ? 0 : -b.vx * RESTITUTION;
      }
      if (b.y + b.r > FLOOR) {
        b.y = FLOOR - b.r;
        if (b.vy > 0) b.vy = b.vy < 70 ? 0 : -b.vy * RESTITUTION;
      }
    }

    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        let dist = Math.sqrt(d2);
        if (dist < 0.0001) {
          dx = 0;
          dy = -1;
          dist = 0.0001;
        } else {
          dx /= dist;
          dy /= dist;
        }
        const invSum = a.inv + b.inv;
        const pen = min - dist;
        if (pen > 0.04) {
          const corr = ((pen - 0.04) * 0.55) / invSum;
          a.x -= dx * corr * a.inv;
          a.y -= dy * corr * a.inv;
          b.x += dx * corr * b.inv;
          b.y += dy * corr * b.inv;
        }
        if (iter === 0) {
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * dx + rvy * dy;
          if (vn < 0) {
            const jn = (-(1 + RESTITUTION) * vn) / invSum;
            a.vx -= dx * jn * a.inv;
            a.vy -= dy * jn * a.inv;
            b.vx += dx * jn * b.inv;
            b.vy += dy * jn * b.inv;

            // Light tangential friction
            const tx = -dy;
            const ty = dx;
            const vt = rvx * tx + rvy * ty;
            const jt = clamp(-vt / invSum, -jn * 0.18, jn * 0.18);
            a.vx -= tx * jt * a.inv;
            a.vy -= ty * jt * a.inv;
            b.vx += tx * jt * b.inv;
            b.vy += ty * jt * b.inv;
          }
        }
      }
    }
  }

  // Floor friction + settle tiny sideways drift
  for (const b of bodies) {
    if (b.y + b.r >= FLOOR - 0.6) b.vx *= 1 - 3 * dt;
    if (Math.abs(b.vx) < 0.5) b.vx = 0;
  }
}

function drawFruit(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, tier: number, alpha = 1) {
  const info = TIERS[clamp(tier, 0, TIERS.length - 1)];
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);

  // Soft halo so fruit pops from the panel
  ctx.fillStyle = rgba(info.color, 0.2);
  ctx.beginPath();
  ctx.arc(0, 0, r + 2.5, 0, TAU);
  ctx.fill();

  // Base circle
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = info.color;
  ctx.fill();

  // Volume + tier decoration clipped to the fruit
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();

  const hg = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.05, -r * 0.15, -r * 0.15, r * 1.3);
  hg.addColorStop(0, 'rgba(255,255,255,0.5)');
  hg.addColorStop(0.45, 'rgba(255,255,255,0.08)');
  hg.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = hg;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  if (tier === 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    dot(ctx, -r * 0.35, -r * 0.25, r * 0.26);
    dot(ctx, r * 0.3, -r * 0.42, r * 0.18);
    dot(ctx, r * 0.42, r * 0.15, r * 0.2);
  } else if (tier === 2) {
    ctx.fillStyle = 'rgba(110,50,5,0.18)';
    const pores = [
      [-0.45, -0.2],
      [0.35, -0.45],
      [0.5, 0.25],
      [-0.2, 0.5],
      [0.1, -0.1],
      [-0.5, 0.3],
    ] as const;
    for (const [dx, dy] of pores) dot(ctx, dx * r, dy * r, Math.max(1, r * 0.055));
  } else if (tier === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    dot(ctx, -r * 0.4, -r * 0.32, r * 0.2);
    dot(ctx, r * 0.05, -r * 0.52, r * 0.1);
  } else if (tier === 4) {
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    dot(ctx, 0, 0, r * 0.64);
    ctx.fillStyle = 'rgba(64,96,30,0.55)';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.25;
      dot(ctx, Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, Math.max(1, r * 0.05));
    }
  } else if (tier === 5) {
    ctx.strokeStyle = 'rgba(150,50,75,0.26)';
    ctx.lineWidth = Math.max(1.5, r * 0.09);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.36, 0, 0, r);
    ctx.stroke();
  } else if (tier === 6) {
    ctx.strokeStyle = 'rgba(110,64,8,0.24)';
    ctx.lineWidth = Math.max(1.2, r * 0.06);
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(-r, k * r * 0.42 - r * 0.6);
      ctx.lineTo(r, k * r * 0.42 + r * 0.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r, k * r * 0.42 + r * 0.6);
      ctx.lineTo(r, k * r * 0.42 - r * 0.6);
      ctx.stroke();
    }
  } else if (tier === 7) {
    ctx.strokeStyle = 'rgba(10,70,40,0.38)';
    ctx.lineWidth = Math.max(3, r * 0.14);
    for (const dx of [-0.55, 0, 0.55]) {
      ctx.beginPath();
      ctx.moveTo(dx * r * 0.8, -r);
      ctx.quadraticCurveTo(dx * r * 1.7, 0, dx * r * 0.8, r);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Outline
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.4, 0, TAU);
  ctx.stroke();

  // Stems, leaves and crowns
  if (tier === 0) {
    ctx.strokeStyle = '#6a4a3a';
    ctx.lineWidth = Math.max(1.5, r * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.9);
    ctx.quadraticCurveTo(r * 0.1, -r * 1.45, r * 0.45, -r * 1.3);
    ctx.stroke();
    ctx.fillStyle = '#6cae62';
    ctx.beginPath();
    ctx.ellipse(r * 0.78, -r * 1.34, r * 0.42, r * 0.2, -0.5, 0, TAU);
    ctx.fill();
  } else if (tier === 3 || tier === 5 || tier === 7) {
    ctx.fillStyle = '#6cae62';
    ctx.beginPath();
    ctx.ellipse(r * 0.34, -r * 0.98, r * 0.38, r * 0.18, -0.55, 0, TAU);
    ctx.fill();
  } else if (tier === 6) {
    ctx.fillStyle = '#5a9a58';
    const crown = [
      [-0.65, 0.55],
      [0, 0.72],
      [0.65, 0.55],
    ] as const;
    for (const [ang, len] of crown) {
      ctx.save();
      ctx.translate(0, -r * 0.92);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, -r * len * 0.5, r * 0.14, r * len * 0.55, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  // Cute face
  const eye = Math.max(1.25, r * 0.085);
  const ey = -r * 0.04;
  ctx.fillStyle = 'rgba(22,18,30,0.78)';
  dot(ctx, -r * 0.3, ey, eye);
  dot(ctx, r * 0.3, ey, eye);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  dot(ctx, -r * 0.3 + eye * 0.35, ey - eye * 0.35, eye * 0.34);
  dot(ctx, r * 0.3 + eye * 0.35, ey - eye * 0.35, eye * 0.34);
  ctx.strokeStyle = 'rgba(22,18,30,0.72)';
  ctx.lineWidth = Math.max(1.1, r * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, r * 0.08, r * 0.19, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  dot(ctx, -r * 0.46, r * 0.17, r * 0.1);
  dot(ctx, r * 0.46, r * 0.17, r * 0.1);

  ctx.restore();
}

function drawScene(ctx: CanvasRenderingContext2D, pal: Palette, sim: Sim) {
  // Jar panel
  rr(ctx, LEFT, TOP, RIGHT - LEFT, FLOOR - TOP, 22);
  ctx.fillStyle = pal.surface;
  ctx.fill();

  const glow = ctx.createLinearGradient(0, TOP, 0, FLOOR);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(1, rgba(pal.accent, 0.07));
  rr(ctx, LEFT, TOP, RIGHT - LEFT, FLOOR - TOP, 22);
  ctx.fillStyle = glow;
  ctx.fill();

  // Open jar walls
  ctx.save();
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(pal.accent, 0.5);
  ctx.beginPath();
  ctx.moveTo(LEFT, TOP + 4);
  ctx.lineTo(LEFT, FLOOR - 24);
  ctx.quadraticCurveTo(LEFT, FLOOR, LEFT + 24, FLOOR);
  ctx.lineTo(RIGHT - 24, FLOOR);
  ctx.quadraticCurveTo(RIGHT, FLOOR, RIGHT, FLOOR - 24);
  ctx.lineTo(RIGHT, TOP + 4);
  ctx.stroke();
  ctx.restore();

  // Danger line
  const danger = clamp(sim.overflow / OVERFLOW_LIMIT, 0, 1);
  const pulse = danger > 0 ? 0.5 + 0.5 * Math.sin(sim.time * 16) : 0;
  if (danger > 0) {
    ctx.fillStyle = rgba(pal.accent3, 0.04 + 0.1 * danger * pulse);
    rr(ctx, LEFT + 2, TOP + 2, RIGHT - LEFT - 4, DANGER_Y - TOP - 2, 14);
    ctx.fill();
  }
  ctx.save();
  ctx.setLineDash([5, 6]);
  ctx.lineDashOffset = -((sim.time * 18) % 11);
  ctx.lineWidth = 1.5 + danger * 1.4;
  ctx.strokeStyle = rgba(pal.accent3, clamp(0.45 + danger * (0.3 + 0.25 * pulse), 0, 1));
  ctx.beginPath();
  ctx.moveTo(LEFT + 4, DANGER_Y);
  ctx.lineTo(RIGHT - 4, DANGER_Y);
  ctx.stroke();
  ctx.restore();

  // Drop guide
  if (!sim.finished) {
    ctx.save();
    ctx.setLineDash([3, 7]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rgba(pal.text, 0.14);
    ctx.beginPath();
    ctx.moveTo(sim.dropX, DROP_Y + 22);
    ctx.lineTo(sim.dropX, FLOOR - 6);
    ctx.stroke();
    ctx.restore();
  }

  // The pile
  for (const b of sim.bodies) drawFruit(ctx, b.x, b.y, b.r, b.tier);

  // Merge rings
  for (const pop of sim.pops) {
    const k = 1 - clamp(pop.life, 0, 1);
    ctx.save();
    ctx.globalAlpha = clamp(pop.life, 0, 1) * 0.85;
    ctx.strokeStyle = TIERS[pop.tier].color;
    ctx.lineWidth = Math.max(1.8, pop.r * 0.12) * (1 - k * 0.55);
    ctx.beginPath();
    ctx.arc(pop.x, pop.y, pop.r * (1 + k * (pop.big ? 0.9 : 0.5)), 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // Floating score notes
  for (const f of sim.floaters) {
    ctx.save();
    ctx.globalAlpha = clamp(f.life * 1.4, 0, 1);
    ctx.font = '600 13px ui-monospace, "JetBrains Mono", "SFMono-Regular", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = pal.bg2;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = pal.text;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }

  // Fruit waiting at the top
  if (!sim.finished) {
    const fade = clamp(1 - sim.cooldown / DROP_COOLDOWN, 0, 1);
    if (fade > 0.01) {
      const r = TIERS[sim.tier].r;
      const bob = Math.sin(sim.time * 3.2) * 1.8 * fade;
      drawFruit(ctx, sim.dropX, DROP_Y + bob, r, sim.tier, fade);
    }
  }
}

export function Watermelon({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const tx =
    lang === 'zh'
      ? {
          kicker: '合成挑战',
          title: '合成大西瓜',
          hint: '移动并投放水果，相同水果相撞会合成。别让果堆高过警戒线！',
          biggest: '最大',
          newBest: '新纪录',
          fruits: ['樱桃', '葡萄', '橘子', '柠檬', '猕猴桃', '桃子', '菠萝', '西瓜'],
        }
      : lang === 'yue'
        ? {
            kicker: '合成挑戰',
            title: '合成大西瓜',
            hint: '移動再投放水果，相同水果一撞就會合成。唔好俾果堆高過警戒線！',
            biggest: '最大',
            newBest: '新紀錄',
            fruits: ['車厘子', '提子', '柑', '檸檬', '奇異果', '桃', '菠蘿', '西瓜'],
          }
        : {
            kicker: 'Merge & grow',
            title: 'Watermelon',
            hint: 'Aim, drop and merge matching fruits. Keep the pile below the dashed line.',
            biggest: 'Biggest',
            newBest: 'New best',
            fruits: ['Cherry', 'Grape', 'Orange', 'Lemon', 'Kiwi', 'Peach', 'Pineapple', 'Watermelon'],
          };

  const [boot] = useState(() => readBoot());
  const [phase, setPhase] = useState<Phase>(() => (boot.finished ? 'over' : 'ready'));
  const [hasRun, setHasRun] = useState(() => boot.resumable);
  const [hud, setHud] = useState(() => ({ score: boot.sim.score, best: boot.sim.best, topTier: boot.sim.topTier }));
  const [newBest, setNewBest] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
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
  const draggingRef = useRef(false);

  const persist = useCallback(() => {
    const sim = simRef.current!;
    const run: SavedRun = {
      bodies: sim.bodies.map((b) => ({ t: b.tier, x: r2(b.x), y: r2(b.y), vx: r2(b.vx), vy: r2(b.vy) })),
      tier: sim.tier,
      dropX: r2(sim.dropX),
      score: sim.score,
      topTier: sim.topTier,
      overflow: r2(sim.overflow),
      finished: sim.finished,
    };
    saveToyState<Save>(STORAGE_KEY, { best: sim.best, run });
  }, []);

  const endRun = useCallback(() => {
    const sim = simRef.current!;
    if (sim.finished) return;
    sim.finished = true;
    if (sim.score > sim.best) sim.best = sim.score;
    persist();
    setHud({ score: sim.score, best: sim.best, topTier: sim.topTier });
    setNewBest(sim.score > sim.startBest && sim.score > 0);
    setPhase('over');
    onGameOverRef.current?.(sim.score, { topTier: sim.topTier });
  }, [persist]);

  const playAgain = useCallback(() => {
    if (!activeRef.current) return;
    const prev = simRef.current!;
    simRef.current = createSim(prev.best);
    draggingRef.current = false;
    persist();
    setNewBest(false);
    setHasRun(false);
    setHud({ score: 0, best: prev.best, topTier: 0 });
    setPhase('playing');
  }, [persist]);

  const resume = useCallback(() => {
    if (!activeRef.current) return;
    const sim = simRef.current!;
    if (sim.finished) return;
    setPhase('playing');
  }, []);

  const drop = useCallback(() => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const sim = simRef.current!;
    if (sim.finished || sim.cooldown > 0) return;
    const r = TIERS[sim.tier].r;
    const x = clamp(sim.dropX, LEFT + r, RIGHT - r);
    sim.bodies.push(makeBody(sim.tier, x, DROP_Y + 2, 0, 140, sim.nextId++));
    sim.topTier = Math.max(sim.topTier, sim.tier);
    sim.tier = randomTier();
    const nr = TIERS[sim.tier].r;
    sim.dropX = clamp(sim.dropX, LEFT + nr, RIGHT - nr);
    sim.cooldown = DROP_COOLDOWN;
    persist();
  }, [persist]);

  const aim = (clientX: number) => {
    const root = rootRef.current;
    const sim = simRef.current;
    if (!root || !sim) return;
    const rect = root.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = ((clientX - rect.left) / rect.width) * W;
    const r = TIERS[sim.tier].r;
    sim.dropX = clamp(x, LEFT + r, RIGHT - r);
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
    drawScene(ctx, paletteRef.current, simRef.current!);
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

  // Physics loop (paused whenever the card is not active or not playing)
  useEffect(() => {
    if (phase !== 'playing' || !active) return;
    const sim = simRef.current!;
    if (sim.finished) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
      last = ts;
      const cur = simRef.current!;
      cur.time += dt;
      if (cur.cooldown > 0) cur.cooldown = Math.max(0, cur.cooldown - dt);
      for (let i = cur.pops.length - 1; i >= 0; i--) {
        cur.pops[i].life -= dt * 2.6;
        if (cur.pops[i].life <= 0) cur.pops.splice(i, 1);
      }
      for (let i = cur.floaters.length - 1; i >= 0; i--) {
        const f = cur.floaters[i];
        f.life -= dt * 1.3;
        f.y -= dt * 24;
        if (f.life <= 0) cur.floaters.splice(i, 1);
      }

      const scoreBefore = cur.score;
      const topBefore = cur.topTier;
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 10) {
        acc -= STEP;
        guard += 1;
        stepPhysics(cur, STEP);
      }
      if (acc > STEP * 4) acc = 0;

      let over = false;
      for (const b of cur.bodies) {
        if (b.y - b.r < DANGER_Y) {
          over = true;
          break;
        }
      }
      if (over) cur.overflow += dt;
      else cur.overflow = Math.max(0, cur.overflow - dt * 2.6);

      if (cur.score > cur.best) cur.best = cur.score;
      if (cur.score !== scoreBefore || cur.topTier !== topBefore) {
        persist();
        setHud({ score: cur.score, best: cur.best, topTier: cur.topTier });
      }
      if (cur.overflow >= OVERFLOW_LIMIT) {
        acc = 0;
        endRun();
      }
      drawRef.current?.();
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      persist();
    };
  }, [phase, active, persist, endRun]);

  // Leaving the play state releases any drag in progress
  useEffect(() => {
    if (!active || phase !== 'playing') draggingRef.current = false;
  }, [active, phase]);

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

  // Keyboard: arrows aim, Space / ArrowDown / Enter drops
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current || phaseRef.current !== 'playing') return;
      const sim = simRef.current!;
      if (sim.finished) return;
      const r = TIERS[sim.tier].r;
      let handled = true;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        sim.dropX = clamp(sim.dropX - 18, LEFT + r, RIGHT - r);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        sim.dropX = clamp(sim.dropX + 18, LEFT + r, RIGHT - r);
      } else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') {
        if (!e.repeat) drop();
      } else {
        handled = false;
      }
      if (handled) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drop]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!e.isPrimary) return;
    draggingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // pointer capture can fail if the pointer is already gone
    }
    aim(e.clientX);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    if (e.pointerType === 'mouse' || draggingRef.current) aim(e.clientX);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    aim(e.clientX);
    drop();
  };

  const onPointerCancel = () => {
    draggingRef.current = false;
  };

  return (
    <div
      ref={rootRef}
      className="toy-game toy-watermelon"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvasRef} className="toy-watermelon__canvas" aria-hidden="true" />

      {phase === 'playing' && (
        <div className="wm-hud">
          <span className="wm-stat">
            <span>{s.score}</span>
            <b key={hud.score} className="wm-stat__pop">
              {hud.score}
            </b>
          </span>
          <span className="wm-stat">
            <span>{s.best}</span>
            <b>{hud.best}</b>
          </span>
        </div>
      )}

      {phase === 'ready' && (
        <div className="wm-overlay">
          <span className="wm-kicker">{tx.kicker}</span>
          <h3 className="wm-title">{tx.title}</h3>
          <p className="wm-hint">{tx.hint}</p>
          <button
            type="button"
            className="wm-btn"
            disabled={!active}
            onClick={() => (hasRun ? resume() : playAgain())}
          >
            {hasRun ? s.continue : s.start}
          </button>
          {hud.best > 0 && (
            <span className="wm-chip">
              {s.best} <b>{hud.best}</b>
            </span>
          )}
          {!active && <span className="wm-slide">{s.slide}</span>}
        </div>
      )}

      {phase === 'over' && (
        <div className="wm-overlay wm-overlay--over">
          <span className="wm-kicker">{s.gameOver}</span>
          <strong className="wm-over__score">{hud.score}</strong>
          <div className="wm-over__row">
            <span className="wm-chip">
              {s.best} <b>{hud.best}</b>
            </span>
            <span className="wm-chip">
              {tx.biggest} <b>{tx.fruits[hud.topTier] ?? tx.fruits[0]}</b>
            </span>
            {newBest && <span className="wm-badge">{tx.newBest}</span>}
          </div>
          <button type="button" className="wm-btn" disabled={!active} onClick={playAgain}>
            {s.playAgain}
          </button>
          {!active && <span className="wm-slide">{s.slide}</span>}
        </div>
      )}

      {phase === 'playing' && !active && (
        <div className="wm-overlay wm-overlay--paused">
          <span className="wm-paused">{s.paused}</span>
          <span className="wm-slide">{s.slide}</span>
        </div>
      )}
    </div>
  );
}
