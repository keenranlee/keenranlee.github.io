import { useI18n } from '@/i18n';
import { cx } from '@/lib/utils';

const OPTIONS = [
  { code: 'en' as const, flag: 'gb', label: 'English' },
  { code: 'yue' as const, flag: 'hk', label: '粵語' },
  { code: 'zh' as const, flag: 'cn', label: '简体中文' },
];

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();

  return (
    <div
      className={cx('lang-switch', compact && 'lang-switch--compact')}
      role="group"
      aria-label={t.common.language}
    >
      {OPTIONS.map((option) => (
        <button
          key={option.code}
          type="button"
          className={cx('lang-switch__btn', lang === option.code && 'is-active')}
          aria-pressed={lang === option.code}
          aria-label={option.label}
          title={option.label}
          onClick={() => setLang(option.code)}
        >
          <span
            className={cx('lang-switch__flag', `lang-switch__flag--${option.flag}`)}
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
}
