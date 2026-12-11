import { cx } from '@/lib/utils';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cx('brand-mark', className)} aria-label="Keenran Lee">
      <span className="brand-mark__first">Keenran</span>
      <span className="brand-mark__last">Lee</span>
    </span>
  );
}
