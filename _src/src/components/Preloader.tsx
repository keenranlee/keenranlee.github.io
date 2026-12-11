import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useI18n } from '@/i18n';
import { BrandMark } from '@/components/BrandMark';

interface PreloaderProps {
  skip: boolean;
  onDone: () => void;
}

export function Preloader({ skip, onDone }: PreloaderProps) {
  const { lang, t } = useI18n();
  const [visible, setVisible] = useState(!skip);
  const [progress, setProgress] = useState(0);
  const called = useRef(false);

  useEffect(() => {
    if (skip) {
      if (!called.current) {
        called.current = true;
        onDone();
      }
      return;
    }
    document.body.style.overflow = 'hidden';
    const start = performance.now();
    const duration = 1450;
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(Math.round(eased * 100));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        window.setTimeout(() => {
          if (!called.current) {
            called.current = true;
            onDone();
          }
          setVisible(false);
        }, 260);
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = '';
    };
  }, [skip, onDone]);

  useEffect(() => {
    if (!visible) document.body.style.overflow = '';
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="preloader"
          initial={{ clipPath: 'inset(0 0 0% 0)' }}
          exit={{ clipPath: 'inset(0 0 100% 0)' }}
          transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}
          aria-hidden="true"
        >
          <div className="preloader__grain" />
          <div className="preloader__top mono">
            <span>KEENRAN LEE — {t.hero.name}</span>
            <span>V2.0 / {new Date().getFullYear()}</span>
          </div>

          <div className="preloader__center">
            <motion.div
              className="preloader__mark"
              initial={{ opacity: 0, scale: 0.9, filter: 'blur(14px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
            >
              <BrandMark />
            </motion.div>
            <div className="preloader__status mono">
              <span>{lang === 'yue' ? '砌緊啲像素' : lang === 'zh' ? '正在组装像素' : 'ASSEMBLING PIXELS'}</span>
              <span className="preloader__count">{String(progress).padStart(3, '0')}</span>
            </div>
            <div className="preloader__track">
              <div className="preloader__fill" style={{ transform: `scaleX(${progress / 100})` }} />
            </div>
          </div>

          <div className="preloader__bottom mono">
            <span>CURIOSITY / CODE / CAFFEINE</span>
            <span>LOADING THE GOOD STUFF</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
