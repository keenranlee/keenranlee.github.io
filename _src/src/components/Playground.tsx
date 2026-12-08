import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import { useI18n } from '@/i18n';
import { Reveal } from '@/components/Reveal';
import { useMediaQuery } from '@/lib/hooks';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  prev?: { x: number; y: number };
}

const PALETTES = [
  ['#d8ff63', '#b7ffb0', '#7cf6e0', '#ffffff'],
  ['#ff724c', '#ffb36b', '#ff3d84', '#ffd6a0'],
  ['#8a8cff', '#5ae4ff', '#ff7ae0', '#e7e2ff'],
];

export function Playground() {
  const { t } = useI18n();
  const [palette, setPalette] = useState(0);
  const [count, setCount] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const paletteRef = useRef(palette);
  const countRef = useRef(0);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const coarse = useMediaQuery('(pointer: coarse)');

  useEffect(() => {
    paletteRef.current = palette;
  }, [palette]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 1;
    let height = 1;
    let dpr = 1;
    let raf = 0;
    let running = true;
    let visible = true;
    let pointerDown = false;
    let lastSpawn = 0;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#07090e';
      ctx.fillRect(0, 0, width, height);
    };

    const paletteColors = () => PALETTES[paletteRef.current];
    const randomColor = () => {
      const colors = paletteColors();
      return colors[Math.floor(Math.random() * colors.length)];
    };

    const spawn = (x: number, y: number, amount = 3, intensity = 1) => {
      const limit = reduced ? 120 : coarse ? 220 : 420;
      for (let i = 0; i < amount; i++) {
        if (particlesRef.current.length >= limit) particlesRef.current.shift();
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.25 + Math.random() * 1.4) * intensity;
        const life = 40 + Math.random() * 60;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 0.25,
          vy: Math.sin(angle) * speed - 0.25 - Math.random() * 0.45,
          life,
          maxLife: life,
          size: 0.8 + Math.random() * 2.4,
          color: randomColor(),
        });
      }
    };

    const seed = () => {
      particlesRef.current = [];
      const amount = reduced ? 26 : coarse ? 40 : 60;
      for (let i = 0; i < amount; i++) {
        const life = 60 + Math.random() * 120;
        particlesRef.current.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.3,
          vy: (Math.random() - 0.5) * 0.3,
          life,
          maxLife: life,
          size: 0.5 + Math.random() * 1.6,
          color: randomColor(),
        });
      }
    };

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch' && !pointerDown) return;
      const now = performance.now();
      if (now - lastSpawn < 16) return;
      lastSpawn = now;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      spawn(x, y, coarse ? 2 : 4, 1);
    };

    const onDown = (event: PointerEvent) => {
      pointerDown = true;
      const rect = canvas.getBoundingClientRect();
      spawn(event.clientX - rect.left, event.clientY - rect.top, 18, 1.9);
    };
    const onUp = () => {
      pointerDown = false;
    };

    const draw = () => {
      if (!running) return;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(7, 9, 14, 0.15)';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      const particles = particlesRef.current;
      if (!reduced && visible && particles.length < (coarse ? 55 : 75) && Math.random() < 0.12) {
        spawn(Math.random() * width, height * (0.4 + Math.random() * 0.6), 1, 0.45);
      }

      const recent = particles.slice(-40);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.life -= 1;
        if (p.life <= 0) {
          if (p.x < 0 || p.x > width || p.y < 0 || p.y > height) {
            p.x = Math.random() * width;
            p.y = Math.random() * height;
            p.vx = (Math.random() - 0.5) * 0.3;
            p.vy = (Math.random() - 0.5) * 0.3;
            p.life = 40 + Math.random() * 80;
            p.maxLife = p.life;
            p.color = randomColor();
          }
          continue;
        }
        p.x += p.vx;
        p.y += p.vy;
        p.vx += (Math.random() - 0.5) * 0.006;
        p.vy -= 0.0035;
        const alpha = Math.min(0.8, (p.life / p.maxLife) * 0.9);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();

        if (!coarse) {
          ctx.globalAlpha = alpha * 0.13;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 0.7;
          const near = recent.find((q) => q !== p && Math.abs(q.x - p.x) < 52 && Math.abs(q.y - p.y) < 52);
          if (near) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(near.x, near.y);
            ctx.stroke();
          }
        }
      }

      ctx.globalAlpha = 1;
      particlesRef.current = particles.filter((p) => p.life > 0);
      countRef.current = particlesRef.current.length;
      if (countRef.current !== count && Math.random() < 0.05) setCount(countRef.current);
      raf = requestAnimationFrame(draw);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        running = visible && !document.hidden;
        if (running) {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(draw);
        }
      },
      { threshold: 0.01 },
    );
    observer.observe(wrap);

    const onVisibility = () => {
      running = visible && !document.hidden;
      if (running) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(draw);
      }
    };

    resize();
    seed();
    setCount(particlesRef.current.length);
    raf = requestAnimationFrame(draw);
    canvas.addEventListener('pointermove', onPointer);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('resize', () => {
      resize();
      seed();
    });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener('pointermove', onPointer);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [coarse, reduced]);

  const reset = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    particlesRef.current = [];
    setCount(0);
  };

  return (
    <section className="playground section" id="playground">
      <div className="container">
        <div className="section-head section-head--split playground__head">
          <Reveal>
            <span className="eyebrow">{t.playground.eyebrow}</span>
            <h2 className="section-title">{t.playground.title}</h2>
          </Reveal>
          <Reveal delay={0.06} className="section-head__aside">
            <p>{t.playground.intro}</p>
          </Reveal>
        </div>

        <Reveal>
          <div
            ref={wrapRef}
            className="playground-card"
            data-cursor
            data-cursor-label={t.playground.interactionHint}
          >
            <canvas ref={canvasRef} className="playground__canvas" aria-label={t.playground.interactionHint} />
            <div className="playground-card__grain" aria-hidden="true" />
            <div className="playground-card__top mono">
              <span className="playground-card__tag">
                <Sparkles size={13} aria-hidden="true" /> CANVAS / 002
              </span>
              <span>{t.playground.liveLabel}: {String(count).padStart(3, '0')}</span>
            </div>
            <div className="playground-card__hint mono">
              <span className="status-dot" aria-hidden="true" />
              {t.playground.interactionHint}
            </div>
            <div className="playground-card__controls">
              <div className="palette">
                <span className="palette__label mono">{t.playground.paletteLabel}</span>
                <div className="palette__buttons">
                  {t.playground.palettes.map((name, index) => (
                    <button
                      key={name}
                      type="button"
                      className={`palette__btn ${palette === index ? 'is-active' : ''}`}
                      onClick={() => setPalette(index)}
                      aria-pressed={palette === index}
                    >
                      <span className={`palette__swatch palette__swatch--${index}`} aria-hidden="true" />
                      {name}
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" className="icon-btn playground-card__reset" onClick={reset} aria-label={t.playground.reset}>
                <RotateCcw size={16} aria-hidden="true" />
              </button>
            </div>
            <p className="playground-card__note mono">{t.playground.note}</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
