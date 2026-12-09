import { useI18n } from '@/i18n';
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
        <span className="lang-switch__flag" aria-hidden="true">🇬🇧</span>
        <span className="lang-switch__code">en</span>
      </button>
      <button
        type="button"
        className={cx('lang-switch__btn', lang === 'yue' && 'is-active')}
        aria-pressed={lang === 'yue'}
        onClick={() => setLang('yue')}
        title="粵語"
      >
        <span className="lang-switch__flag" aria-hidden="true">🇭🇰</span>
        <span className="lang-switch__code">yue</span>
      </button>
      <button
        type="button"
        className={cx('lang-switch__btn', lang === 'zh' && 'is-active')}
        aria-pressed={lang === 'zh'}
        onClick={() => setLang('zh')}
        title="简体中文（普通话）"
      >
        <span className="lang-switch__flag" aria-hidden="true">🇨🇳</span>
        <span className="lang-switch__code">zh</span>
      </button>
    </div>
  );
}
