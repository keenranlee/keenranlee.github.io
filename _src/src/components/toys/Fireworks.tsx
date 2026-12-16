import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { MoveHorizontal, Sparkles } from 'lucide-react';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './Fireworks.css';

const TAU = Math.PI * 2;
const MAX_PARTICLES = 680;

const FIREWORKS_TEXT = {
  en: {
    hint: 'Tap to launch · drag for sparklers',
    canvasAria: 'Interactive fireworks. Tap or click to launch a firework, drag to scatter sparkles.',
  },
  yue: {
    hint: '撳一下發射 · 拖動灑花',
    canvasAria: '互動煙花。撳一下或單擊發射煙花，拖動可以灑出火花。',
  },
  zh: {
    hint: '点按发射 · 拖动撒花',
    canvasAria: '互动烟花。点按或单击发射烟花，拖动可以洒出火花。',
  },
} as const;

type ColorSlot = 0 | 1 | 2 | 3;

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

const ROCKET_COLORS: ColorSlot[] = [0, 0, 1, 1, 2, 2, 3];

interface Rocket {
  startX: number;
  startY: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  age: number;
  dur: number;
  color: ColorSlot;
  scale: number;
  trail: number;
}

interface Particle {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
  size: number;
  color: ColorSlot;
  kind: 'spark' | 'trail';
  flicker: number;
  seed: number;
  trailLine: boolean;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  tw: number;
  c: 0 | 1;
}

interface World {
  rockets: Rocket[];
  particles: Particle[];
  stars: StarDot[];
  ambient: number;
  time: number;
}

interface SizeInfo {
  dpr: number;
  w: number;
  h: number;
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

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

function createStars(): StarDot[] {
  const stars: StarDot[] = [];
  for (let i = 0; i < 46; i += 1) {
    stars.push({
      x: Math.random(),
      y: Math.random() * 0.9,
      r: 0.35 + Math.random() * 0.95,
      tw: Math.random() * TAU,
      c: Math.random() > 0.45 ? 0 : 1,
    });
  }
  return stars;
}

/* ------------------------------------------------------------------ */
/* simulation                                                          */
/* ------------------------------------------------------------------ */

function trimParticles(world: World) {
  if (world.particles.length > MAX_PARTICLES) {
    world.particles.splice(0, world.particles.length - MAX_PARTICLES);
  }
}

function pushSpark(
  world: World,
  x: number,
  y: number,
  power: number,
  lifeMin: number,
  lifeMax: number,
  gravity: number,
  slot?: ColorSlot,
) {
  const colors: ColorSlot[] = slot != null ? [slot, 3] : [0, 1, 2, 3];
  const angle = Math.random() * TAU;
  const speed = power * (0.25 + Math.random() * 0.95);
  const life = lifeMin + Math.random() * (lifeMax - lifeMin);
  world.particles.push({
    x,
    y,
    px: x,
    py: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed - 20,
    gravity,
    drag: 1.9,
    life,
    maxLife: life,
    size: 1 + Math.random() * 1.4,
    color: colors[Math.floor(Math.random() * colors.length)],
    kind: 'spark',
    flicker: Math.random() < 0.3 ? 1 : 0,
    seed: Math.random() * TAU,
    trailLine: true,
  });
}

function sparkleTrail(world: World, x0: number, y0: number, x1: number, y1: number) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.min(6, Math.ceil(dist / 10)));
  for (let i = 0; i < steps; i += 1) {
    const t = (i + 1) / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const count = 1 + Math.floor(Math.random() * 2);
    for (let k = 0; k < count; k += 1) {
      pushSpark(world, x + rand(-2, 2), y + rand(-2, 2), 95, 0.3, 0.75, 90);
    }
  }
  trimParticles(world);
}

function launchRocket(
  world: World,
  w: number,
  h: number,
  tx: number,
  ty: number,
  opts?: { color?: ColorSlot; scale?: number },
) {
  const color = opts?.color ?? ROCKET_COLORS[Math.floor(Math.random() * ROCKET_COLORS.length)];
  const scale = opts?.scale ?? 1;
  const targetX = clamp(tx, 14, Math.max(14, w - 14));
  const targetY = clamp(ty, 16, Math.max(16, h - 24));
  const startX = clamp(targetX + rand(-1, 1) * Math.min(64, w * 0.14), 12, Math.max(12, w - 12));
  const startY = h + 4;
  const dist = Math.hypot(targetX - startX, startY - targetY);
  const dur = clamp(0.5 + dist / (Math.max(h, 200) * 1.9), 0.48, 1.05);
  world.rockets.push({
    startX,
    startY,
    x: startX,
    y: startY,
    tx: targetX,
    ty: targetY,
    age: 0,
    dur,
    color,
    scale,
    trail: 0,
  });
}

function explode(
  world: World,
  w: number,
  h: number,
  x: number,
  y: number,
  color: ColorSlot,
  scale: number,
) {
  const size = clamp(Math.min(w, h) / 360, 0.7, 1.35);
  const patternRoll = Math.random();
  const pattern: 'peony' | 'ring' | 'willow' =
    patternRoll < 0.45 ? 'peony' : patternRoll < 0.75 ? 'ring' : 'willow';

  const others: ColorSlot[] = ([0, 1, 2, 3] as ColorSlot[]).filter((slot) => slot !== color);
  const colors: ColorSlot[] =
    pattern === 'willow'
      ? Math.random() < 0.3
        ? [color, 3]
        : [color]
      : Math.random() < 0.5
        ? [color, others[Math.floor(Math.random() * others.length)]]
        : [color, 3];

  const baseCount = pattern === 'ring' ? 46 : pattern === 'willow' ? 46 : 58;
  const count = clamp(Math.round(baseCount * scale) + Math.floor(Math.random() * 14), 22, 88);
  const minSpeed = (pattern === 'ring' ? 155 : pattern === 'willow' ? 55 : 55) * size;
  const maxSpeed = (pattern === 'ring' ? 185 : pattern === 'willow' ? 135 : 215) * size;
  const ringRotation = Math.random() * TAU;

  for (let i = 0; i < count; i += 1) {
    let angle: number;
    let speed: number;
    if (pattern === 'ring') {
      angle = ringRotation + (i / count) * TAU + rand(-0.045, 0.045);
      speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
    } else {
      angle = Math.random() * TAU;
      const bias = Math.random();
      speed = minSpeed + Math.pow(bias, pattern === 'willow' ? 0.7 : 0.55) * (maxSpeed - minSpeed);
    }
    const life = pattern === 'willow' ? rand(1.5, 2.4) : rand(0.85, 1.5);
    const gravity = pattern === 'willow' ? 130 : 72;
    const drag = pattern === 'willow' ? 1.05 : 1.55;
    world.particles.push({
      x,
      y,
      px: x,
      py: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      gravity,
      drag,
      life,
      maxLife: life,
      size: (1.1 + Math.random() * 1.6) * Math.min(1.25, size + 0.1),
      color: colors[Math.floor(Math.random() * colors.length)],
      kind: 'spark',
      flicker: Math.random() < 0.22 ? 1 : 0,
      seed: Math.random() * TAU,
      trailLine: true,
    });
  }

  // bright core flash
  for (let i = 0; i < 6; i += 1) {
    const life = rand(0.25, 0.5);
    const angle = Math.random() * TAU;
    const speed = rand(12, 46);
    world.particles.push({
      x,
      y,
      px: x,
      py: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      gravity: 10,
      drag: 2.2,
      life,
      maxLife: life,
      size: 2.2 + Math.random() * 1.8,
      color: Math.random() < 0.6 ? 3 : color,
      kind: 'spark',
      flicker: 0,
      seed: Math.random() * TAU,
      trailLine: false,
    });
  }
  trimParticles(world);
}

function updateWorld(world: World, dt: number, w: number, h: number) {
  world.time += dt;

  // rockets follow an ease-out arc and leave a sparkly tail
  const keepRockets: Rocket[] = [];
  for (const r of world.rockets) {
    r.age += dt;
    const k = Math.min(1, r.age / r.dur);
    const eased = 1 - Math.pow(1 - k, 3);
    r.x = r.startX + (r.tx - r.startX) * eased + Math.sin(r.age * 26) * 1.2 * (1 - k);
    r.y = r.startY + (r.ty - r.startY) * eased;

    r.trail += dt;
    while (r.trail >= 0.016) {
      r.trail -= 0.016;
      const life = rand(0.2, 0.42);
      const ox = rand(-1.2, 1.2);
      const oy = rand(1, 4);
      world.particles.push({
        x: r.x + ox,
        y: r.y + oy,
        px: r.x,
        py: r.y + oy,
        vx: rand(-14, 14),
        vy: rand(10, 38),
        gravity: 18,
        drag: 1.4,
        life,
        maxLife: life,
        size: 0.8 + Math.random() * 0.9,
        color: r.color,
        kind: 'trail',
        flicker: 0,
        seed: Math.random() * TAU,
        trailLine: false,
      });
    }

    if (k >= 1) {
      explode(world, w, h, r.x, r.y, r.color, r.scale);
    } else {
      keepRockets.push(r);
    }
  }
  world.rockets = keepRockets;

  // particles
  const keep: Particle[] = [];
  for (const p of world.particles) {
    p.px = p.x;
    p.py = p.y;
    const drag = Math.exp(-p.drag * dt);
    p.vx *= drag;
    p.vy *= drag;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life > 0 && p.x > -50 && p.x < w + 50 && p.y > -70 && p.y < h + 50) keep.push(p);
  }
  world.particles = keep;
  if (world.particles.length > MAX_PARTICLES + 40) {
    world.particles.splice(0, world.particles.length - MAX_PARTICLES);
  }
}

/* ------------------------------------------------------------------ */
/* rendering                                                           */
/* ------------------------------------------------------------------ */

function drawWorld(
  ctx: CanvasRenderingContext2D,
  size: SizeInfo,
  pal: Palette,
  world: World,
) {
  const { dpr, w, h } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, w, h);

  // soft ambient wash
  const wash = ctx.createRadialGradient(
    w * 0.5,
    h * 0.94,
    10,
    w * 0.5,
    h * 0.94,
    Math.max(w, h) * 0.95,
  );
  wash.addColorStop(0, rgba(pal.accent, pal.isDark ? 0.1 : 0.08));
  wash.addColorStop(0.5, rgba(pal.accent2, pal.isDark ? 0.04 : 0.035));
  wash.addColorStop(1, rgba(pal.bg, 0));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);

  // stars (dark) / faint confetti dots (light)
  for (const star of world.stars) {
    const twinkle = 0.55 + 0.45 * Math.sin(world.time * (0.9 + star.r * 1.4) + star.tw);
    ctx.globalAlpha = clamp((pal.isDark ? 0.34 : 0.16) * twinkle, 0, 1);
    ctx.fillStyle = star.c === 0 ? pal.text : pal.accent;
    ctx.beginPath();
    ctx.arc(star.x * w, star.y * h, star.r * (pal.isDark ? 1 : 1.15), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // horizon glow
  const ground = ctx.createLinearGradient(0, h - 40, 0, h);
  ground.addColorStop(0, rgba(pal.accent, 0));
  ground.addColorStop(1, rgba(pal.accent, pal.isDark ? 0.14 : 0.08));
  ctx.fillStyle = ground;
  ctx.fillRect(0, h - 40, w, 40);

  // sparks and trails
  const additive = pal.isDark;
  ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over';
  ctx.lineCap = 'round';
  for (const p of world.particles) {
    const ratio = clamp(p.life / p.maxLife, 0, 1);
    let alpha = Math.pow(ratio, 0.8);
    if (p.flicker) alpha *= 0.62 + 0.38 * Math.sin(world.time * 30 + p.seed);
    if (alpha <= 0.01) continue;
    const color = slotColor(pal, p.color);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    if (p.kind === 'spark' && p.trailLine) {
      ctx.strokeStyle = color;
      ctx.lineWidth = p.size * (0.55 + 0.45 * ratio) * (additive ? 1 : 1.1);
      ctx.beginPath();
      ctx.moveTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      if (additive) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.75 * ratio + 0.3, 0, TAU);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * ratio), 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // rockets
  for (const r of world.rockets) {
    const color = slotColor(pal, r.color);
    const tail = ctx.createLinearGradient(r.x, r.y, r.x, r.y + 20);
    tail.addColorStop(0, rgba(pal.text, 0.85));
    tail.addColorStop(0.45, rgba(color, 0.55));
    tail.addColorStop(1, rgba(color, 0));
    ctx.strokeStyle = tail;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x, r.y + 20);
    ctx.stroke();

    ctx.globalAlpha = 0.3;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 6.5, 0, TAU);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.text;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 2, 0, TAU);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/* ------------------------------------------------------------------ */
/* component                                                           */
/* ------------------------------------------------------------------ */

export function Fireworks({ active }: ToyProps) {
  const { lang, s } = useToyText();
  const L = FIREWORKS_TEXT[lang];

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paletteRef = useRef<Palette>(FALLBACK_PALETTE);
  const sizeRef = useRef<SizeInfo>({ dpr: 1, w: 360, h: 360 });
  const worldRef = useRef<World | null>(null);
  if (!worldRef.current) {
    worldRef.current = { rockets: [], particles: [], stars: createStars(), ambient: 0.7, time: 0 };
  }
  const pointerRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const refreshPalette = useCallback(() => {
    const el = rootRef.current;
    if (el) paletteRef.current = readPalette(el);
  }, []);

  const paintIdle = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { dpr, w, h } = sizeRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = paletteRef.current.bg;
    ctx.fillRect(0, 0, w, h);
  }, []);

  const applySize = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const bw = Math.max(1, Math.round(w * dpr));
    const bh = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    sizeRef.current = { dpr, w, h };
    if (!activeRef.current) paintIdle();
  }, [paintIdle]);

  // theme observer
  useEffect(() => {
    refreshPalette();
    const observer = new MutationObserver(() => {
      refreshPalette();
      if (!activeRef.current) paintIdle();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class', 'style'],
    });
    return () => observer.disconnect();
  }, [paintIdle, refreshPalette]);

  // DPR-aware sizing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    applySize();
    const observer = new ResizeObserver(() => applySize());
    observer.observe(canvas);
    const onResize = () => applySize();
    window.addEventListener('resize', onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [applySize]);

  // animation loop: starts on active, fully stops & clears when inactive
  useEffect(() => {
    const world = worldRef.current as World;
    if (!active) {
      world.rockets = [];
      world.particles = [];
      world.ambient = 0.7;
      world.time = 0;
      pointerRef.current = null;
      paintIdle();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    refreshPalette();
    applySize();

    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
      last = now;
      const { dpr, w, h } = sizeRef.current;

      // slow ambient show while the card is awake
      world.ambient -= dt;
      if (world.ambient <= 0) {
        world.ambient = 1.6 + Math.random() * 1.5;
        if (world.rockets.length < 3) {
          launchRocket(world, w, h, w * (0.16 + Math.random() * 0.68), h * (0.14 + Math.random() * 0.36), {
            scale: 0.82,
          });
        }
      }

      updateWorld(world, dt, w, h);
      drawWorld(ctx, { dpr, w, h }, paletteRef.current, world);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active, applySize, paintIdle, refreshPalette]);

  const toLocal = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!active || pointerRef.current) return;
    const pos = toLocal(event);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture can fail for synthetic events
    }
    pointerRef.current = {
      id: event.pointerId,
      startX: pos.x,
      startY: pos.y,
      lastX: pos.x,
      lastY: pos.y,
      moved: false,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const pointer = pointerRef.current;
    if (!active || !pointer || pointer.id !== event.pointerId) return;
    const pos = toLocal(event);
    if (!pointer.moved) {
      const dx = pos.x - pointer.startX;
      const dy = pos.y - pointer.startY;
      if (dx * dx + dy * dy < 36) return;
      pointer.moved = true;
    }
    const world = worldRef.current as World;
    sparkleTrail(world, pointer.lastX, pointer.lastY, pos.x, pos.y);
    pointer.lastX = pos.x;
    pointer.lastY = pos.y;
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    pointerRef.current = null;
    if (!active || pointer.moved) return;
    const world = worldRef.current as World;
    const { w, h } = sizeRef.current;
    launchRocket(world, w, h, pointer.startX, pointer.startY, { scale: 1 });
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointerRef.current && pointerRef.current.id === event.pointerId) {
      pointerRef.current = null;
    }
  };

  return (
    <div ref={rootRef} className="toy-game toy-fireworks">
      <canvas
        ref={canvasRef}
        className="toy-fireworks__canvas"
        role="img"
        aria-label={L.canvasAria}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handlePointerCancel}
      />
      <span className="toy-fireworks__hint">
        <Sparkles size={12} aria-hidden="true" />
        {L.hint}
      </span>

      {!active && (
        <div className="toy-fireworks__slide" role="status">
          <span className="toy-fireworks__slide-pill">
            <MoveHorizontal size={14} aria-hidden="true" />
            {s.slide}
          </span>
        </div>
      )}
    </div>
  );
}
