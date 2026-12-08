import { useEffect, useRef } from 'react';
import { useI18n } from '@/i18n';
import { enhanceArticle } from '@/lib/markdown';
import { cx } from '@/lib/utils';

export function ArticleHTML({ html, className }: { html: string; className?: string }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    enhanceArticle(ref.current, {
      copyLabel: t.common.copy,
      copiedLabel: t.common.copied,
      mermaidError: t.common.error,
    }).then((fn) => {
      if (cancelled) fn();
      else cleanup = fn;
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [html, t.common.copy, t.common.copied, t.common.error]);

  return (
    <div
      ref={ref}
      className={cx('prose', className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
