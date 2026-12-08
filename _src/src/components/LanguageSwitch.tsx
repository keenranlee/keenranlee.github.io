import { useI18n } from '@/i18n';
import { FlagHK, FlagUK } from '@/components/Flags';
import { cx } from '@/lib/utils';

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();

  return (
    <div
      className={cx('lang-switch', compact && 'lang-switch--compact')}
      role="group"
      aria-label={t.common.language}
    >
      <button
        type="button"
        className={cx('lang-switch__btn', lang === 'en' && 'is-active')}
        aria-pressed={lang === 'en'}
        onClick={() => setLang('en')}
        title="English"
      >
        <FlagUK className="lang-switch__flag" />
        <span className="lang-switch__code">EN</span>
      </button>
      <button
        type="button"
        className={cx('lang-switch__btn', lang === 'yue' && 'is-active')}
        aria-pressed={lang === 'yue'}
        onClick={() => setLang('yue')}
        title="粵語"
      >
        <FlagHK className="lang-switch__flag" />
        <span className="lang-switch__code">YUE</span>
      </button>
    </div>
  );
}
