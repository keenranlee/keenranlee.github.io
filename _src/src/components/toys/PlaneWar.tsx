import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Heart, MoveHorizontal, Play, RotateCcw } from 'lucide-react';
import { clearToyState, loadToyState, saveToyState, useToyStorage } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './PlaneWar.css';

const RUN_KEY = 'planewar-run';
const BEST_KEY = 'planewar-best';
const WORLD_W = 360;
const WORLD_H = 360;
const MAX_LIVES = 3;
const PLAYER_MIN_X = 18;
const PLAYER_MAX_X = WORLD_W - 18;
const PLAYER_MIN_Y = 46;
// The canvas uses cover scaling on wide cards, so keep the ship above the crop line.
const PLAYER_MAX_Y = WORLD_H - 42;
const TAU = Math.PI * 2;

type EnemyKind = 'scout' | 'gunner' | 'tank';
type Phase = 'idle' | 'playing' | 'over';
type ColorSlot = 0 | 1 | 2 | 3;

const PLANEWAR_TEXT = {
  en: {
    eyebrow: 'ARCADE / PLANE WAR',
    title: 'Plane War',
    hint: 'Drag to fly, or use WASD / arrow keys. Guns fire on their own.',
    wave: 'Wave',
    savedRun: 'Saved run',
    newBest: 'New best',
    canvasAria: 'Plane War playfield. Drag or use the arrow keys to move.',
  },
  yue: {
    eyebrow: '街機 / 雷霆戰機',
    title: '雷霆戰機',
    hint: '拖動戰機，或者用 WASD / 方向鍵移動，會自動開火。',
    wave: '波次',
    savedRun: '已儲存進度',
    newBest: '新紀錄',
    canvasAria: '雷霆戰機遊戲畫面，拖動或用方向鍵移動。',
  },
  zh: {
    eyebrow: '街机 / 雷霆战机',
    title: '雷霆战机',
    hint: '拖动战机，或用 WASD / 方向键移动，自动开火。',
    wave: '波次',
    savedRun: '已保存进度',
    newBest: '新纪录',
    canvasAria: '雷霆战机游戏画面，拖动或用方向键移动。',
  },
} as const;

interface Palette {
  bg: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  accent3: string;
  line: string;
  isDark: boolean;
}

const FALLBACK_PALETTE: Palette = {
  bg: '#0a0c12',
  text: '#f4f1e7',
  muted: '#a3a7b1',
  accent: '#b8c7e6',
  accent2: '#d3b9d9',
  accent3: '#e6b8a4',
  line: 'rgba(255,255,255,0.19)',
  isDark: true,
};

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  x0: number;
  amp: number;
  freq: number;
  phase: number;
  age: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  fireT: number;
  hitFlash: number;
  dead: boolean;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  friendly: boolean;
  dead?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: ColorSlot;
}

interface Star {
  x: number;
  y: number;
  z: number;
  tw: number;
  c: 0 | 1;
}

interface GameState {
  phase: Phase;
  score: number;
  lives: number;
  wave: number;
  elapsed: number;
  playerX: number;
  playerY: number;
  invuln: number;
  spawnTimer: number;
  fireTimer: number;
  enemies: Enemy[];
  bullets: Bullet[];
  particles: Particle[];
  shake: number;
  saveTimer: number;
  waveFlash: number;
  nextId: number;
  pointerActive: boolean;
  pointerX: number;
  pointerY: number;
}

interface SavedEnemy {
  kind: EnemyKind;
  x: number;
  y: number;
  x0: number;
  amp: number;
  freq: number;
  phase: number;
  age: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  fireT: number;
}

interface SavedBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  f: boolean;
}

interface SavedRun {
  v: 1;
  score: number;
  lives: number;
  wave: number;
  elapsed: number;
  playerX: number;
  playerY: number;
  invuln: number;
  spawnTimer: number;
  fireTimer: number;
  enemies: SavedEnemy[];
  bullets: SavedBullet[];
  savedAt: number;
}

interface SavedPreview {
  score: number;
  wave: number;
  lives: number;
}

interface ViewInfo {
  dpr: number;
  scale: number;
  ox: number;
  oy: number;
  cw: number;
  ch: number;
}

interface HudState {
  phase: Phase;
  score: number;
  lives: number;
  wave: number;
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

function hexToRgb(input: string): [number, number, number] {
  const value = input.trim();
  if (value.startsWith('#')) {
    let hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (hex.length >= 6) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      if ([r, g, b].every(Number.isFinite)) return [r, g, b];
    }
  }
  const match = value.match(/rgba?\(([^)]+)\)/i);
  if (match) {
    const parts = match[1]
      .split(/[\s,/]+/)
      .map((part) => Number.parseFloat(part))
      .filter((n) => Number.isFinite(n));
    if (parts.length >= 3) return [parts[0], parts[1], parts[2]];
  }
  return [128, 128, 128];
}

function rgba(color: string, alpha: number) {
  const [r, g, b] = hexToRgb(color);
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1)})`;
}

function readPalette(el: HTMLElement): Palette {
  const cs = getComputedStyle(el);
  const pick = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  const bg = pick('--bg-2', '#0a0c12');
  const [r, g, b] = hexToRgb(bg);
  return {
    bg,
    text: pick('--text', '#f4f1e7'),
    muted: pick('--muted', '#a3a7b1'),
    accent: pick('--accent', '#b8c7e6'),
    accent2: pick('--accent-2', '#d3b9d9'),
    accent3: pick('--accent-3', '#e6b8a4'),
    line: pick('--line-strong', 'rgba(255,255,255,0.19)'),
    isDark: 0.2126 * r + 0.7152 * g + 0.0722 * b < 128,
  };
}

function slotColor(pal: Palette, slot: ColorSlot) {
  if (slot === 0) return pal.accent;
  if (slot === 1) return pal.accent2;
  if (slot === 2) return pal.accent3;
  return pal.text;
}

function createStars(): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < 64; i += 1) {
    stars.push({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      z: 0.25 + Math.random() * 0.75,
      tw: Math.random() * TAU,
      c: Math.random() > 0.5 ? 0 : 1,
    });
  }
  return stars;
}

function enemySpec(kind: EnemyKind) {
  if (kind === 'gunner') return { r: 12, hp: 2, score: 25 };
  if (kind === 'tank') return { r: 17, hp: 4, score: 40 };
  return { r: 10, hp: 1, score: 10 };
}

/* ------------------------------------------------------------------ */
/* run state                                                           */
/* ------------------------------------------------------------------ */

function createIdle(): GameState {
  return {
    phase: 'idle',
    score: 0,
    lives: MAX_LIVES,
    wave: 1,
    elapsed: 0,
    playerX: WORLD_W / 2,
    playerY: WORLD_H - 58,
    invuln: 0,
    spawnTimer: 0.7,
    fireTimer: 0.15,
    enemies: [],
    bullets: [],
    particles: [],
    shake: 0,
    saveTimer: 0,
    waveFlash: 0,
    nextId: 1,
    pointerActive: false,
    pointerX: WORLD_W / 2,
    pointerY: WORLD_H - 58,
  };
}

function createRun(): GameState {
  const g = createIdle();
  g.phase = 'playing';
  g.invuln = 1.2;
  g.spawnTimer = 0.65;
  g.fireTimer = 0.12;
  g.waveFlash = 1.2;
  return g;
}

function isEnemyKind(value: unknown): value is EnemyKind {
  return value === 'scout' || value === 'gunner' || value === 'tank';
}

function readSavedRun(): SavedRun | null {
  const raw = loadToyState<unknown>(RUN_KEY, null);
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const score = num(r.score, Number.NaN);
  const lives = num(r.lives, Number.NaN);
  if (!Number.isFinite(score) || !Number.isFinite(lives) || lives <= 0) return null;

  const enemies: SavedEnemy[] = Array.isArray(r.enemies)
    ? r.enemies
        .flatMap((item): SavedEnemy[] => {
          if (!item || typeof item !== 'object') return [];
          const e = item as Record<string, unknown>;
          if (!isEnemyKind(e.kind)) return [];
          const x = clamp(num(e.x, WORLD_W / 2), 0, WORLD_W);
          return [
            {
              kind: e.kind,
              x,
              y: clamp(num(e.y, 0), -40, WORLD_H + 40),
              x0: clamp(num(e.x0, x), 0, WORLD_W),
              amp: clamp(num(e.amp, 0), 0, 80),
              freq: clamp(num(e.freq, 0), 0, 10),
              phase: num(e.phase, 0),
              age: num(e.age, 0),
              vy: clamp(num(e.vy, 60), 10, 400),
              r: clamp(num(e.r, 11), 6, 24),
              hp: clamp(num(e.hp, 1), 1, 12),
              maxHp: clamp(num(e.maxHp, 1), 1, 12),
              fireT: clamp(num(e.fireT, 1), 0, 10),
            },
          ];
        })
        .slice(0, 40)
    : [];

  const bullets: SavedBullet[] = Array.isArray(r.bullets)
    ? r.bullets
        .flatMap((item): SavedBullet[] => {
          if (!item || typeof item !== 'object') return [];
          const b = item as Record<string, unknown>;
          const x = num(b.x, Number.NaN);
          const y = num(b.y, Number.NaN);
          if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
          return [
            {
              x: clamp(x, -20, WORLD_W + 20),
              y: clamp(y, -20, WORLD_H + 20),
              vx: clamp(num(b.vx, 0), -600, 600),
              vy: clamp(num(b.vy, -400), -800, 800),
              r: clamp(num(b.r, 3), 1, 8),
              f: b.f === true,
            },
          ];
        })
        .slice(0, 140)
    : [];

  return {
    v: 1,
    score: clamp(score, 0, 9_999_999),
    lives: clamp(Math.round(lives), 1, MAX_LIVES),
    wave: clamp(Math.round(num(r.wave, 1)), 1, 999),
    elapsed: clamp(num(r.elapsed, 0), 0, 100_000),
    playerX: clamp(num(r.playerX, WORLD_W / 2), PLAYER_MIN_X, PLAYER_MAX_X),
    playerY: clamp(num(r.playerY, WORLD_H - 58), PLAYER_MIN_Y, PLAYER_MAX_Y),
    invuln: clamp(num(r.invuln, 0), 0, 5),
    spawnTimer: clamp(num(r.spawnTimer, 0.7), 0.05, 3),
    fireTimer: clamp(num(r.fireTimer, 0.1), 0, 1),
    enemies,
    bullets,
    savedAt: num(r.savedAt, 0),
  };
}

function previewFrom(run: SavedRun | null): SavedPreview | null {
  return run ? { score: run.score, wave: run.wave, lives: run.lives } : null;
}

function snapshotRun(g: GameState): SavedRun {
  return {
    v: 1,
    score: g.score,
    lives: g.lives,
    wave: g.wave,
    elapsed: g.elapsed,
    playerX: g.playerX,
    playerY: g.playerY,
    invuln: g.invuln,
    spawnTimer: g.spawnTimer,
    fireTimer: g.fireTimer,
    enemies: g.enemies
      .filter((e) => !e.dead)
      .slice(0, 40)
      .map((e) => ({
        kind: e.kind,
        x: e.x,
        y: e.y,
        x0: e.x0,
        amp: e.amp,
        freq: e.freq,
        phase: e.phase,
        age: e.age,
        vy: e.vy,
        r: e.r,
        hp: e.hp,
        maxHp: e.maxHp,
        fireT: e.fireT,
      })),
    bullets: g.bullets
      .filter((b) => !b.dead)
      .slice(0, 140)
      .map((b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r, f: b.friendly })),
    savedAt: Date.now(),
  };
}

function toRun(saved: SavedRun): GameState {
  const base = createIdle();
  let nextId = 1;
  const enemies: Enemy[] = saved.enemies.slice(0, 40).map((e) => {
    const spec = enemySpec(e.kind);
    return {
      ...e,
      r: clamp(e.r, 6, 24),
      hp: clamp(e.hp, 1, Math.max(e.maxHp, spec.hp)),
      maxHp: clamp(e.maxHp, 1, 12),
      id: nextId++,
      hitFlash: 0,
      dead: false,
    };
  });
  return {
    ...base,
    phase: 'playing',
    score: saved.score,
    lives: saved.lives,
    wave: saved.wave,
    elapsed: saved.elapsed,
    playerX: saved.playerX,
    playerY: saved.playerY,
    invuln: Math.max(saved.invuln, 0.8),
    spawnTimer: Math.max(saved.spawnTimer, 0.4),
    fireTimer: saved.fireTimer,
    enemies,
    bullets: saved.bullets.slice(0, 140).map((b) => ({
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      r: b.r,
      friendly: b.f,
    })),
    nextId: nextId + 1,
    pointerX: saved.playerX,
    pointerY: saved.playerY,
  };
}

/* ------------------------------------------------------------------ */
/* simulation                                                          */
/* ------------------------------------------------------------------ */

function burst(g: GameState, x: number, y: number, count: number, power: number, slots: ColorSlot[]) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * TAU;
    const speed = power * (0.25 + Math.random() * 0.95);
    const life = 0.28 + Math.random() * 0.45;
    g.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed + 20,
      life,
      maxLife: life,
      size: 1.2 + Math.random() * 2.2,
      color: slots[Math.floor(Math.random() * slots.length)],
    });
  }
  if (g.particles.length > 280) g.particles.splice(0, g.particles.length - 280);
}

function stepParticles(g: GameState, dt: number) {
  if (!g.particles.length) return;
  const damp = Math.max(0, 1 - 1.4 * dt);
  const keep: Particle[] = [];
  for (const p of g.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 130 * dt;
    p.vx *= damp;
    p.life -= dt;
    if (p.life > 0) keep.push(p);
  }
  g.particles = keep;
}

function spawnEnemy(g: GameState) {
  const roll = Math.random();
  let kind: EnemyKind = 'scout';
  if (g.wave >= 4 && roll < 0.14) kind = 'tank';
  else if (g.wave >= 2 && roll < 0.4) kind = 'gunner';

  const spec = enemySpec(kind);
  const margin = spec.r + 10;
  const x0 = margin + Math.random() * (WORLD_W - margin * 2);
  const speedScale = 1 + (g.wave - 1) * 0.1;
  const base = {
    id: g.nextId++,
    kind,
    x: x0,
    y: -spec.r - 4,
    x0,
    phase: Math.random() * TAU,
    age: 0,
    r: spec.r,
    hp: spec.hp,
    maxHp: spec.hp,
    fireT: 0,
    hitFlash: 0,
    dead: false,
  };

  if (kind === 'scout') {
    g.enemies.push({
      ...base,
      amp: 10 + Math.random() * 28,
      freq: 1.2 + Math.random() * 1.4,
      vy: (64 + Math.random() * 26) * speedScale,
    });
  } else if (kind === 'gunner') {
    g.enemies.push({
      ...base,
      amp: 8 + Math.random() * 22,
      freq: 0.8 + Math.random() * 0.9,
      vy: 44 * speedScale,
      fireT: 1.1 + Math.random() * 1.2,
    });
  } else {
    g.enemies.push({
      ...base,
      amp: 6 + Math.random() * 14,
      freq: 0.5 + Math.random() * 0.5,
      vy: 28 * speedScale,
      fireT: 1.4 + Math.random() * 1.3,
    });
  }
}

function enemyShoot(g: GameState, e: Enemy) {
  const speed = Math.min(195, e.kind === 'tank' ? 92 + g.wave * 5 : 108 + g.wave * 6);
  const aimed = g.playerY > e.y + 12;
  const baseAngle = aimed ? Math.atan2(g.playerY - e.y, g.playerX - e.x) : Math.PI / 2;
  const offsets = e.kind === 'tank' ? [-0.3, 0, 0.3] : [0];
  for (const off of offsets) {
    const a = baseAngle + off;
    g.bullets.push({
      x: e.x + Math.cos(a) * e.r * 0.55,
      y: e.y + Math.sin(a) * e.r * 0.55,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      r: e.kind === 'tank' ? 3.8 : 3.3,
      friendly: false,
    });
  }
}

function stepGame(g: GameState, dt: number, keys: Set<string>) {
  let hud = false;
  const damp = Math.max(0, 1 - 1.4 * dt);

  g.elapsed += dt;
  const wave = Math.min(999, 1 + Math.floor(g.elapsed / 18));
  if (wave !== g.wave) {
    g.wave = wave;
    g.waveFlash = 1.5;
    hud = true;
  }
  g.invuln = Math.max(0, g.invuln - dt);
  g.shake = Math.max(0, g.shake - dt);
  g.waveFlash = Math.max(0, g.waveFlash - dt);

  // player movement: keyboard or pointer target
  const moveX = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  const moveY = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
  if (moveX !== 0 || moveY !== 0) {
    g.pointerActive = false;
    const len = Math.hypot(moveX, moveY) || 1;
    const speed = 220;
    g.playerX += (moveX / len) * speed * dt;
    g.playerY += (moveY / len) * speed * dt;
  } else if (g.pointerActive) {
    const follow = 1 - Math.exp(-22 * dt);
    g.playerX += (g.pointerX - g.playerX) * follow;
    g.playerY += (g.pointerY - g.playerY) * follow;
  }
  g.playerX = clamp(g.playerX, PLAYER_MIN_X, PLAYER_MAX_X);
  g.playerY = clamp(g.playerY, PLAYER_MIN_Y, PLAYER_MAX_Y);

  // auto fire: twin stream
  g.fireTimer -= dt;
  let shots = 0;
  while (g.fireTimer <= 0 && shots < 4) {
    g.fireTimer += 0.15;
    shots += 1;
    const y = g.playerY - 13;
    g.bullets.push({ x: g.playerX - 5.5, y, vx: 0, vy: -440, r: 2.3, friendly: true });
    g.bullets.push({ x: g.playerX + 5.5, y, vx: 0, vy: -440, r: 2.3, friendly: true });
  }
  if (g.fireTimer < -0.5) g.fireTimer = 0.1;
  if (g.bullets.length > 170) g.bullets.splice(0, g.bullets.length - 170);

  // enemies spawn faster and move faster as waves climb
  g.spawnTimer -= dt;
  if (g.spawnTimer <= 0) {
    if (g.enemies.length < 24) spawnEnemy(g);
    g.spawnTimer =
      Math.max(0.34, 0.95 - (g.wave - 1) * 0.065) * (0.78 + Math.random() * 0.44);
  }

  // enemies
  for (const e of g.enemies) {
    e.age += dt;
    e.y += e.vy * dt;
    e.x = clamp(e.x0 + Math.sin(e.age * e.freq + e.phase) * e.amp, e.r + 4, WORLD_W - e.r - 4);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.kind !== 'scout' && e.y > 24 && e.y < WORLD_H * 0.72) {
      e.fireT -= dt;
      if (e.fireT <= 0) {
        enemyShoot(g, e);
        e.fireT =
          e.kind === 'tank'
            ? Math.max(1.5, 2.6 - g.wave * 0.05) + Math.random() * 0.6
            : Math.max(1.05, 1.9 - g.wave * 0.055) + Math.random() * 0.55;
      }
    }
    if (e.y > WORLD_H + e.r + 16) e.dead = true;
  }

  // bullets
  for (const b of g.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < -24 || b.x > WORLD_W + 24 || b.y < -24 || b.y > WORLD_H + 24) b.dead = true;
  }

  // player bullets vs enemies
  for (const b of g.bullets) {
    if (b.dead || !b.friendly) continue;
    for (const e of g.enemies) {
      if (e.dead) continue;
      const rr = e.r + b.r;
      const dx = e.x - b.x;
      const dy = e.y - b.y;
      if (dx * dx + dy * dy <= rr * rr) {
        b.dead = true;
        e.hp -= 1;
        e.hitFlash = 0.09;
        if (e.hp <= 0) {
          e.dead = true;
          g.score += enemySpec(e.kind).score;
          hud = true;
          burst(
            g,
            e.x,
            e.y,
            e.kind === 'tank' ? 24 : e.kind === 'gunner' ? 14 : 10,
            e.kind === 'tank' ? 165 : 115,
            [2, 0, 3],
          );
        }
        break;
      }
    }
  }

  // player hit detection
  if (g.invuln <= 0) {
    let hit = false;
    for (const b of g.bullets) {
      if (b.dead || b.friendly) continue;
      const rr = b.r + 6.5;
      const dx = b.x - g.playerX;
      const dy = b.y - g.playerY;
      if (dx * dx + dy * dy <= rr * rr) {
        b.dead = true;
        hit = true;
        break;
      }
    }
    if (!hit) {
      for (const e of g.enemies) {
        if (e.dead) continue;
        const rr = e.r + 7;
        const dx = e.x - g.playerX;
        const dy = e.y - g.playerY;
        if (dx * dx + dy * dy <= rr * rr) {
          e.dead = true;
          burst(g, e.x, e.y, e.kind === 'tank' ? 20 : 12, 135, [2, 0, 3]);
          hit = true;
          break;
        }
      }
    }
    if (hit) {
      g.lives = Math.max(0, g.lives - 1);
      hud = true;
      g.invuln = 2.4;
      g.shake = 0.5;
      burst(g, g.playerX, g.playerY, 30, 195, [0, 3, 2]);
      for (const b of g.bullets) {
        if (b.dead || b.friendly) continue;
        const dx = b.x - g.playerX;
        const dy = b.y - g.playerY;
        if (dx * dx + dy * dy < 90 * 90) {
          b.dead = true;
          burst(g, b.x, b.y, 3, 55, [2, 3]);
        }
      }
      if (g.lives <= 0) {
        g.phase = 'over';
        g.pointerActive = false;
        g.waveFlash = 0;
        burst(g, g.playerX, g.playerY, 48, 250, [0, 1, 2, 3]);
        g.enemies = g.enemies.filter((e) => !e.dead);
        g.bullets = g.bullets.filter((b) => !b.dead);
        stepParticles(g, dt);
        return { over: true, hud: true, wantSave: false };
      }
    }
  }

  // clean up
  if (g.enemies.some((e) => e.dead)) g.enemies = g.enemies.filter((e) => !e.dead);
  if (g.bullets.some((b) => b.dead)) g.bullets = g.bullets.filter((b) => !b.dead);

  // particles
  if (g.particles.length) {
    const keep: Particle[] = [];
    for (const p of g.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 130 * dt;
      p.vx *= damp;
      p.life -= dt;
      if (p.life > 0) keep.push(p);
    }
    g.particles = keep;
  }

  g.saveTimer += dt;
  let wantSave = false;
  if (g.saveTimer >= 1.2) {
    g.saveTimer = 0;
    wantSave = true;
  }
  return { over: false, hud, wantSave };
}

/* ------------------------------------------------------------------ */
/* rendering                                                           */
/* ------------------------------------------------------------------ */

function drawStars(ctx: CanvasRenderingContext2D, stars: Star[], pal: Palette, t: number) {
  for (const st of stars) {
    const twinkle = 0.62 + 0.38 * Math.sin(t * (1 + st.z * 1.8) + st.tw);
    const alpha = (pal.isDark ? 0.18 + st.z * 0.58 : 0.14 + st.z * 0.28) * twinkle;
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = st.c === 0 ? pal.accent : pal.text;
    const size = 0.6 + st.z * 1.25;
    ctx.beginPath();
    ctx.arc(st.x, st.y, size, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, pal: Palette) {
  ctx.save();
  ctx.translate(e.x, e.y);
  const flash = e.hitFlash > 0;

  if (e.kind === 'scout') {
    ctx.fillStyle = flash ? pal.text : pal.accent3;
    ctx.beginPath();
    ctx.moveTo(0, e.r + 2);
    ctx.lineTo(-e.r, -e.r + 2);
    ctx.lineTo(0, -e.r + 5);
    ctx.lineTo(e.r, -e.r + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.bg;
    ctx.beginPath();
    ctx.arc(0, -0.5, 2.2, 0, TAU);
    ctx.fill();
  } else if (e.kind === 'gunner') {
    ctx.fillStyle = flash ? pal.text : pal.accent2;
    ctx.beginPath();
    ctx.moveTo(0, e.r + 2);
    ctx.lineTo(-e.r, 0);
    ctx.lineTo(-e.r * 0.62, -e.r);
    ctx.lineTo(e.r * 0.62, -e.r);
    ctx.lineTo(e.r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.bg;
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 0.36, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = pal.text;
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 0.16, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = flash ? pal.text : pal.accent;
    ctx.beginPath();
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * TAU + Math.PI / 8;
      const px = Math.cos(a) * e.r;
      const py = Math.sin(a) * e.r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.bg;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 0.55, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = pal.accent3;
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 0.26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = pal.bg;
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 0.1, 0, TAU);
    ctx.fill();
  }

  if (e.maxHp > 1 && e.hp < e.maxHp) {
    const w = e.r * 2.2;
    const bx = -w / 2;
    const by = -e.r - 9;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = pal.muted;
    ctx.fillRect(bx, by, w, 2.4);
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.text;
    ctx.fillRect(bx, by, w * clamp(e.hp / e.maxHp, 0, 1), 2.4);
  }
  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, g: GameState, pal: Palette, t: number) {
  if (g.phase !== 'playing') return;
  const blink = g.invuln > 0 && Math.floor(t * 14) % 2 === 0;
  ctx.save();
  ctx.translate(g.playerX, g.playerY);

  if (!blink) {
    // soft halo
    ctx.globalAlpha = pal.isDark ? 0.18 : 0.12;
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    // engine flame
    const flick = 4 + Math.sin(t * 34) * 2 + Math.random() * 1.5;
    ctx.fillStyle = pal.accent3;
    ctx.beginPath();
    ctx.moveTo(-3.4, 8);
    ctx.lineTo(0, 14 + flick);
    ctx.lineTo(3.4, 8);
    ctx.closePath();
    ctx.fill();

    // hull
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(4.6, -3);
    ctx.lineTo(13, 9);
    ctx.lineTo(4, 5.6);
    ctx.lineTo(0, 10.5);
    ctx.lineTo(-4, 5.6);
    ctx.lineTo(-13, 9);
    ctx.lineTo(-4.6, -3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(pal.text, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();

    // cockpit
    ctx.fillStyle = pal.bg;
    ctx.beginPath();
    ctx.ellipse(0, -2.5, 2.4, 5, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = pal.text;
    ctx.beginPath();
    ctx.ellipse(0, -4, 1.1, 2.4, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (g.invuln > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 10);
    ctx.strokeStyle = rgba(pal.accent, 0.35 + pulse * 0.4);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 17.5 + pulse * 1.8, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  view: ViewInfo,
  pal: Palette,
  g: GameState,
  stars: Star[],
  timeMs: number,
) {
  const { dpr, scale, ox, oy, cw, ch } = view;
  const t = timeMs / 1000;

  // clear device buffer
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, cw, ch);

  // world transform (with screen shake)
  const shake = g.shake > 0 ? g.shake : 0;
  const jx = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
  const jy = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
  ctx.setTransform(
    dpr * scale,
    0,
    0,
    dpr * scale,
    dpr * (ox + jx * scale),
    dpr * (oy + jy * scale),
  );
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WORLD_W, WORLD_H);
  ctx.clip();

  // ambient sky glow
  const glow = ctx.createRadialGradient(
    WORLD_W * 0.5,
    -24,
    10,
    WORLD_W * 0.5,
    -24,
    WORLD_W * 0.9,
  );
  glow.addColorStop(0, rgba(pal.accent, pal.isDark ? 0.2 : 0.14));
  glow.addColorStop(0.55, rgba(pal.accent2, pal.isDark ? 0.06 : 0.05));
  glow.addColorStop(1, rgba(pal.bg, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  drawStars(ctx, stars, pal, t);

  if (g.phase !== 'idle') {
    // bullets
    for (const b of g.bullets) {
      if (b.dead) continue;
      if (b.friendly) {
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, 3.3, 7.6, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = pal.text;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, 1.3, 5.2, 0, 0, TAU);
        ctx.fill();
      } else {
        ctx.globalAlpha = 0.26;
        ctx.fillStyle = pal.accent3;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 3.2, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = pal.accent3;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = pal.bg;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.4, 0, TAU);
        ctx.fill();
      }
    }

    // enemies
    for (const e of g.enemies) {
      if (!e.dead) drawEnemy(ctx, e, pal);
    }

    drawPlayer(ctx, g, pal, t);

    // particles
    for (const p of g.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = slotColor(pal, p.color);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.35 + 0.65 * a), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // wave announcement
  if (g.phase === 'playing' && g.waveFlash > 0) {
    const alpha = clamp(g.waveFlash / 0.45, 0, 1);
    const rise = (1.5 - g.waveFlash) * 4;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pal.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px "Space Grotesk Variable", "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(`WAVE ${g.wave}`, WORLD_W / 2, 86 - rise);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* component                                                           */
/* ------------------------------------------------------------------ */

export function PlaneWar({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const L = PLANEWAR_TEXT[lang];

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameState | null>(null);
  if (!gameRef.current) gameRef.current = createIdle();
  const starsRef = useRef<Star[] | null>(null);
  if (!starsRef.current) starsRef.current = createStars();
  const viewRef = useRef<ViewInfo>({
    dpr: 1,
    scale: 1,
    ox: 0,
    oy: 0,
    cw: WORLD_W,
    ch: WORLD_H,
  });
  const paletteRef = useRef<Palette>(FALLBACK_PALETTE);
  const keysRef = useRef<Set<string>>(new Set());
  const dragRef = useRef<{ id: number } | null>(null);
  const onGameOverRef = useRef(onGameOver);
  onGameOverRef.current = onGameOver;

  const [best, setBest] = useToyStorage<number>(BEST_KEY, 0);
  const bestRef = useRef(best);
  bestRef.current = best;

  const [hud, setHud] = useState<HudState>({
    phase: 'idle',
    score: 0,
    lives: MAX_LIVES,
    wave: 1,
  });
  const hudRef = useRef<HudState>(hud);
  const [savedPreview, setSavedPreview] = useState<SavedPreview | null>(() =>
    previewFrom(readSavedRun()),
  );

  const pushHud = useCallback((g: GameState) => {
    const cur = hudRef.current;
    if (
      cur.phase === g.phase &&
      cur.score === g.score &&
      cur.lives === g.lives &&
      cur.wave === g.wave
    ) {
      return;
    }
    const next: HudState = { phase: g.phase, score: g.score, lives: g.lives, wave: g.wave };
    hudRef.current = next;
    setHud(next);
  }, []);

  const refreshPalette = useCallback(() => {
    const el = rootRef.current;
    if (el) paletteRef.current = readPalette(el);
  }, []);

  const applyCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, rect.width);
    const ch = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const bw = Math.max(1, Math.round(cw * dpr));
    const bh = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    const scale = Math.max(cw / WORLD_W, ch / WORLD_H);
    viewRef.current = {
      dpr,
      scale,
      ox: (cw - WORLD_W * scale) / 2,
      oy: (ch - WORLD_H * scale) / 2,
      cw,
      ch,
    };
  }, []);

  // keep the backing store in sync with layout / DPR
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    applyCanvasSize();
    const observer = new ResizeObserver(() => applyCanvasSize());
    observer.observe(canvas);
    const onResize = () => applyCanvasSize();
    window.addEventListener('resize', onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [applyCanvasSize]);

  // follow the site theme so canvas colours stay in sync
  useEffect(() => {
    refreshPalette();
    const observer = new MutationObserver(() => refreshPalette());
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class', 'style'],
    });
    return () => observer.disconnect();
  }, [refreshPalette]);

  // main loop: only runs while the card is active
  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    refreshPalette();
    applyCanvasSize();

    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
      last = now;

      const g = gameRef.current as GameState;
      const stars = starsRef.current as Star[];

      for (const st of stars) {
        st.y += (10 + st.z * 68) * dt;
        if (st.y > WORLD_H + 2) {
          st.y = -2;
          st.x = Math.random() * WORLD_W;
        }
      }

      if (g.phase === 'playing') {
        const result = stepGame(g, dt, keysRef.current);
        if (result.hud) pushHud(g);
        if (result.wantSave) saveToyState(RUN_KEY, snapshotRun(g));
        if (result.over) {
          clearToyState(RUN_KEY);
          setSavedPreview(null);
          const nextBest = Math.max(bestRef.current, g.score);
          if (nextBest !== bestRef.current) {
            bestRef.current = nextBest;
            saveToyState(BEST_KEY, nextBest);
            setBest(nextBest);
          }
          pushHud(g);
          onGameOverRef.current?.(g.score, { wave: g.wave });
        }
      } else if (g.phase === 'over') {
        // let the final explosion play out
        if (g.particles.length) stepParticles(g, dt);
        g.shake = Math.max(0, g.shake - dt);
      }

      drawScene(ctx, viewRef.current, paletteRef.current, g, stars, now);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active, applyCanvasSize, pushHud, refreshPalette, setBest]);

  // persist when sliding away
  useEffect(() => {
    if (active) return;
    const g = gameRef.current;
    if (g && g.phase === 'playing') {
      saveToyState(RUN_KEY, snapshotRun(g));
      setSavedPreview(previewFrom(readSavedRun()));
    }
  }, [active]);

  // persist on unmount / tab hide
  useEffect(() => {
    const persist = () => {
      const g = gameRef.current;
      if (g && g.phase === 'playing') saveToyState(RUN_KEY, snapshotRun(g));
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') persist();
    };
    window.addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', persist);
      document.removeEventListener('visibilitychange', onVisibility);
      persist();
    };
  }, []);

  // keyboard controls (WASD / arrows) while active
  useEffect(() => {
    if (!active) return;
    const mapKey = (key: string): string | null => {
      switch (key.toLowerCase()) {
        case 'arrowleft':
        case 'a':
          return 'left';
        case 'arrowright':
        case 'd':
          return 'right';
        case 'arrowup':
        case 'w':
          return 'up';
        case 'arrowdown':
        case 's':
          return 'down';
        default:
          return null;
      }
    };
    const isTyping = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      const dir = mapKey(event.key);
      if (!dir) return;
      if (gameRef.current?.phase === 'playing') {
        event.preventDefault();
        keysRef.current.add(dir);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const dir = mapKey(event.key);
      if (dir) keysRef.current.delete(dir);
    };
    const clearKeys = () => keysRef.current.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      keysRef.current.clear();
    };
  }, [active]);

  const mapPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scale = Math.max(rect.width / WORLD_W, rect.height / WORLD_H);
    const ox = (rect.width - WORLD_W * scale) / 2;
    const oy = (rect.height - WORLD_H * scale) / 2;
    return {
      x: ((clientX - rect.left) - ox) / scale,
      y: ((clientY - rect.top) - oy) / scale,
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const g = gameRef.current;
    if (!active || !g || g.phase !== 'playing') return;
    if (dragRef.current) return;
    const pos = mapPointer(event.clientX, event.clientY);
    if (!pos) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture can fail for synthetic events
    }
    dragRef.current = { id: event.pointerId };
    g.pointerActive = true;
    g.pointerX = clamp(pos.x, PLAYER_MIN_X, PLAYER_MAX_X);
    g.pointerY = clamp(pos.y - 14, PLAYER_MIN_Y, PLAYER_MAX_Y);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const g = gameRef.current;
    if (!dragRef.current || dragRef.current.id !== event.pointerId || !g || g.phase !== 'playing') {
      return;
    }
    const pos = mapPointer(event.clientX, event.clientY);
    if (!pos) return;
    g.pointerActive = true;
    g.pointerX = clamp(pos.x, PLAYER_MIN_X, PLAYER_MAX_X);
    g.pointerY = clamp(pos.y - 14, PLAYER_MIN_Y, PLAYER_MAX_Y);
  };

  const endDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current && dragRef.current.id === event.pointerId) dragRef.current = null;
  };

  const startNewGame = useCallback(() => {
    keysRef.current.clear();
    dragRef.current = null;
    const g = createRun();
    gameRef.current = g;
    saveToyState(RUN_KEY, snapshotRun(g));
    setSavedPreview(null);
    pushHud(g);
  }, [pushHud]);

  const continueGame = useCallback(() => {
    const saved = readSavedRun();
    if (!saved) {
      setSavedPreview(null);
      startNewGame();
      return;
    }
    keysRef.current.clear();
    dragRef.current = null;
    const g = toRun(saved);
    gameRef.current = g;
    pushHud(g);
  }, [pushHud, startNewGame]);

  const shownBest = Math.max(best, hud.score);

  return (
    <div ref={rootRef} className={`toy-game toy-planewar toy-planewar--${hud.phase}`}>
      <canvas
        ref={canvasRef}
        className="toy-planewar__canvas"
        role="img"
        aria-label={L.canvasAria}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
      />

      {hud.phase !== 'idle' && (
        <div className="toy-planewar__hud">
          <div className="toy-planewar__stat">
            <span className="toy-planewar__label">{s.score}</span>
            <strong className="toy-planewar__value">{hud.score}</strong>
          </div>
          <div className="toy-planewar__stat toy-planewar__stat--wave">
            <span className="toy-planewar__label">{L.wave}</span>
            <strong className="toy-planewar__value">{hud.wave}</strong>
          </div>
          <div
            className="toy-planewar__lives"
            role="img"
            aria-label={`${hud.lives} / ${MAX_LIVES}`}
          >
            {Array.from({ length: MAX_LIVES }, (_, index) => (
              <Heart
                key={index}
                size={14}
                className={index < hud.lives ? 'is-full' : 'is-empty'}
                fill={index < hud.lives ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            ))}
          </div>
        </div>
      )}

      {hud.phase === 'idle' && (
        <div className="toy-planewar__screen">
          <div className="toy-planewar__panel">
            <span className="toy-planewar__eyebrow">{L.eyebrow}</span>
            <h3 className="toy-planewar__title">{L.title}</h3>
            <p className="toy-planewar__hint">{L.hint}</p>
            <div className="toy-planewar__meta">
              <span className="toy-planewar__pill">
                <span>{s.best}</span>
                <strong>{best}</strong>
              </span>
              {savedPreview && (
                <span className="toy-planewar__pill">
                  <span>{L.savedRun}</span>
                  <strong>
                    {savedPreview.score} · {L.wave} {savedPreview.wave}
                  </strong>
                </span>
              )}
            </div>
            <div className="toy-planewar__actions">
              {savedPreview ? (
                <>
                  <button
                    type="button"
                    className="toy-planewar__btn toy-planewar__btn--primary"
                    onClick={continueGame}
                    disabled={!active}
                  >
                    <Play size={13} fill="currentColor" aria-hidden="true" />
                    {s.continue}
                  </button>
                  <button
                    type="button"
                    className="toy-planewar__btn"
                    onClick={startNewGame}
                    disabled={!active}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    {s.restart}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="toy-planewar__btn toy-planewar__btn--primary"
                  onClick={startNewGame}
                  disabled={!active}
                >
                  <Play size={13} fill="currentColor" aria-hidden="true" />
                  {s.start}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {hud.phase === 'over' && (
        <div className="toy-planewar__screen toy-planewar__screen--over">
          <div className="toy-planewar__panel">
            <span className="toy-planewar__eyebrow">{L.eyebrow}</span>
            <h3 className="toy-planewar__title toy-planewar__title--over">{s.gameOver}</h3>
            {hud.score > 0 && hud.score >= best && (
              <span className="toy-planewar__new">{L.newBest}</span>
            )}
            <div className="toy-planewar__result">
              <div>
                <span className="toy-planewar__label">{s.score}</span>
                <strong className="toy-planewar__big">{hud.score}</strong>
              </div>
              <div>
                <span className="toy-planewar__label">{s.best}</span>
                <strong className="toy-planewar__value">{shownBest}</strong>
              </div>
              <div>
                <span className="toy-planewar__label">{L.wave}</span>
                <strong className="toy-planewar__value">{hud.wave}</strong>
              </div>
            </div>
            <button
              type="button"
              className="toy-planewar__btn toy-planewar__btn--primary"
              onClick={startNewGame}
              disabled={!active}
            >
              <RotateCcw size={13} aria-hidden="true" />
              {s.playAgain}
            </button>
          </div>
        </div>
      )}

      {!active && (
        <div className="toy-planewar__slide" role="status">
          <span className="toy-planewar__slide-pill">
            <MoveHorizontal size={14} aria-hidden="true" />
            {s.slide}
          </span>
        </div>
      )}
    </div>
  );
}
