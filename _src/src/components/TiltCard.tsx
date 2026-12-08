import { useRef, type CSSProperties, type ReactNode } from 'react';
import { cx } from '@/lib/utils';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  maxTilt?: number;
  glare?: boolean;
}

export function TiltCard({ children, className, style, maxTilt = 4, glare = true }: TiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const reset = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--spot-x', '50%');
    el.style.setProperty('--spot-y', '50%');
  };

  return (
    <div
      ref={ref}
      className={cx('tilt-card', glare && 'tilt-card--glare', className)}
      style={style}
      onPointerMove={(event) => {
        if (window.matchMedia('(pointer: coarse)').matches) return;
        const el = ref.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        el.style.setProperty('--tilt-x', `${(0.5 - py) * maxTilt * 2}deg`);
        el.style.setProperty('--tilt-y', `${(px - 0.5) * maxTilt * 2}deg`);
        el.style.setProperty('--spot-x', `${px * 100}%`);
        el.style.setProperty('--spot-y', `${py * 100}%`);
      }}
      onPointerLeave={reset}
    >
      {children}
    </div>
  );
}
