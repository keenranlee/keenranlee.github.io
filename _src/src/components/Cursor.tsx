import { useEffect, useRef } from 'react';
import { useMediaQuery } from '@/lib/hooks';

export function Cursor() {
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');
  const reduce = useMediaQuery('(prefers-reduced-motion: reduce)');
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!finePointer || reduce) return;
    document.documentElement.classList.add('has-custom-cursor');

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let ringX = mouseX;
    let ringY = mouseY;
    let raf = 0;
    let visible = false;

    const dot = dotRef.current;
    const ring = ringRef.current;
    const label = labelRef.current;
    if (!dot || !ring || !label) return;

    const render = () => {
      // Keep the ring visually locked to the pointer; the old 0.44 lerp left it
      // roughly half a beat behind even on a 60 Hz display.
      ringX += (mouseX - ringX) * 0.86;
      ringY += (mouseY - ringY) * 0.86;
      dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0) translate(-50%, -50%)`;
      ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%)`;
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    const show = () => {
      if (visible) return;
      visible = true;
      dot.style.opacity = '1';
      ring.style.opacity = '1';
    };
    const hide = () => {
      visible = false;
      dot.style.opacity = '0';
      ring.style.opacity = '0';
    };

    const onMove = (event: PointerEvent) => {
      mouseX = event.clientX;
      mouseY = event.clientY;
      show();
      const target = (event.target as Element | null)?.closest<HTMLElement>(
        'a, button, [data-cursor], input, textarea, select',
      );
      const isInput = target?.matches('input, textarea, select');
      const cursorLabel = target?.getAttribute('data-cursor-label');
      ring.classList.toggle('is-hover', Boolean(target) && !isInput);
      ring.classList.toggle('is-input', Boolean(isInput));
      ring.classList.toggle('has-label', Boolean(cursorLabel));
      label.textContent = cursorLabel ?? '';
    };

    const onDown = () => {
      dot.classList.add('is-down');
      ring.classList.add('is-down');
    };
    const onUp = () => {
      dot.classList.remove('is-down');
      ring.classList.remove('is-down');
    };
    const onLeave = (event: MouseEvent) => {
      if (!event.relatedTarget) hide();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    document.addEventListener('mouseleave', onLeave);
    const onVisibility = () => {
      if (document.hidden) hide();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      document.documentElement.classList.remove('has-custom-cursor');
    };
  }, [finePointer, reduce]);

  if (!finePointer || reduce) return null;

  return (
    <div className="cursor" aria-hidden="true">
      <div className="cursor__dot" ref={dotRef} />
      <div className="cursor__ring" ref={ringRef}>
        <span className="cursor__label" ref={labelRef} />
      </div>
    </div>
  );
}
