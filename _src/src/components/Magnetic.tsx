import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import type { ReactNode } from 'react';
import { cx } from '@/lib/utils';

interface MagneticProps {
  children: ReactNode;
  className?: string;
  strength?: number;
  as?: 'span' | 'div';
}

export function Magnetic({ children, className, strength = 0.22, as = 'span' }: MagneticProps) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 240, damping: 18, mass: 0.4 });
  const sy = useSpring(y, { stiffness: 240, damping: 18, mass: 0.4 });
  const Comp = as === 'div' ? motion.div : motion.span;

  if (reduce) return <span className={cx('magnetic', className)}>{children}</span>;

  return (
    <Comp
      className={cx('magnetic', className)}
      style={{ x: sx, y: sy, display: 'inline-flex' }}
      onPointerMove={(event) => {
        const target = event.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        x.set((event.clientX - rect.left - rect.width / 2) * strength);
        y.set((event.clientY - rect.top - rect.height / 2) * strength);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </Comp>
  );
}
