import { Moon, Sun } from 'lucide-react';
import { useI18n } from '@/i18n';
import { useTheme } from '@/lib/theme';

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();

  return (
    <button
      type="button"
      className={`theme-toggle ${className ?? ''}`}
      onClick={(event) => toggleTheme(event)}
      aria-label={`${t.common.theme}: ${theme === 'dark' ? t.common.cantonese : t.common.english}`}
      title={t.common.theme}
    >
      <Sun className="theme-toggle__icon theme-toggle__icon--sun" aria-hidden="true" />
      <Moon className="theme-toggle__icon theme-toggle__icon--moon" aria-hidden="true" />
      <span className="sr-only">{t.common.theme}</span>
    </button>
  );
}
