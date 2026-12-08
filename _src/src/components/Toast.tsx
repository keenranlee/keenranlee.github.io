import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { onToast } from '@/lib/toast';

interface ToastItem {
  id: number;
  message: string;
}

export function ToastHost() {
  const [toast, setToast] = useState<ToastItem | null>(null);

  useEffect(() => {
    let timer = 0;
    const unsubscribe = onToast((message, duration) => {
      window.clearTimeout(timer);
      setToast({ id: Date.now(), message });
      timer = window.setTimeout(() => setToast(null), duration);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className="toast-host" role="status" aria-live="polite">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            className="toast"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="toast__dot" aria-hidden="true" />
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
