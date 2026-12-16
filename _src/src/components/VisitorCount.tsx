import { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { useI18n } from '@/i18n';
import { recordVisitor } from '@/lib/backend';

export function VisitorCount({ slug }: { slug: string }) {
  const { lang } = useI18n();
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setCount(null);
    void recordVisitor(slug)
      .then((data) => {
        if (!cancelled) setCount(data.count);
      })
      .catch(() => {
        // Backend not connected yet; the counter stays hidden.
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (count === null) return null;
  const label = lang === 'zh' ? '阅读' : lang === 'yue' ? '瀏覽' : 'views';
  return (
    <span className="article-meta__item mono" title={`${count} ${label}`}>
      <Eye size={13} aria-hidden="true" /> {count} {label}
    </span>
  );
}
