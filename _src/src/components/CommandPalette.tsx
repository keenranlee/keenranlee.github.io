import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  BookOpen,
  Briefcase,
  Compass,
  Copy,
  FlaskConical,
  Gamepad2,
  Home,
  Languages,
  Link2,
  Mail,
  Moon,
  Search,
  Sun,
  User,
} from 'lucide-react';
import { GithubIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { useTheme } from '@/lib/theme';
import { copyText } from '@/lib/utils';
import { scrollToHash } from '@/lib/scroll';
import { showToast } from '@/lib/toast';

interface CommandItem {
  id: string;
  group: 'navigation' | 'actions';
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  hint?: string;
  run: () => void;
}

export function CommandPalette() {
  const { t, lang, setLang, href, langName } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const navigate = (path: string, hash?: string) => {
    if (hash && window.location.pathname.endsWith('/') && window.location.pathname === '/') {
      window.history.pushState({}, '', hash);
      scrollToHash(hash);
      return;
    }
    window.location.href = hash ? `${href(path)}${hash}` : href(path);
  };

  const commands = useMemo<CommandItem[]>(
    () => [
      {
        id: 'home',
        group: 'navigation',
        label: t.command.home,
        icon: Home,
        run: () => {
          if (window.location.pathname === '/' || window.location.pathname.endsWith('/')) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            window.location.href = href('/');
          }
        },
      },
      {
        id: 'about',
        group: 'navigation',
        label: t.nav.about,
        icon: User,
        run: () => navigate('/', '#about'),
      },
      {
        id: 'journey',
        group: 'navigation',
        label: t.nav.journey,
        icon: Compass,
        run: () => navigate('/', '#journey'),
      },
      {
        id: 'work',
        group: 'navigation',
        label: t.nav.work,
        icon: Briefcase,
        run: () => navigate('/', '#work'),
      },
      {
        id: 'playground',
        group: 'navigation',
        label: t.nav.playground,
        icon: FlaskConical,
        run: () => navigate('/', '#playground'),
      },
      {
        id: 'toys',
        group: 'navigation',
        label: t.nav.toys,
        icon: Gamepad2,
        run: () => navigate('/', '#toys'),
      },
      {
        id: 'notes',
        group: 'navigation',
        label: t.command.notes,
        icon: BookOpen,
        run: () => {
          window.location.href = href('/blog.html');
        },
      },
      {
        id: 'contact',
        group: 'navigation',
        label: t.nav.contact,
        icon: Mail,
        run: () => navigate('/', '#contact'),
      },
      {
        id: 'theme',
        group: 'actions',
        label: t.command.theme,
        icon: theme === 'dark' ? Sun : Moon,
        hint: theme === 'dark' ? t.common.english : t.common.cantonese,
        run: () => toggleTheme(),
      },
      {
        id: 'language',
        group: 'actions',
        label: `${t.command.language}: ${langName(lang === 'en' ? 'yue' : lang === 'yue' ? 'zh' : 'en')}`,
        icon: Languages,
        run: () => setLang(lang === 'en' ? 'yue' : lang === 'yue' ? 'zh' : 'en'),
      },
      {
        id: 'copy',
        group: 'actions',
        label: t.command.copyLink,
        icon: Link2,
        run: async () => {
          await copyText(window.location.href);
          showToast(t.common.copied);
        },
      },
      {
        id: 'github',
        group: 'actions',
        label: t.command.github,
        icon: GithubIcon,
        hint: '↗',
        run: () => window.open('https://github.com/keenranlee', '_blank', 'noopener'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, lang, setLang, theme, toggleTheme, href],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((command) => `${command.label} ${command.id}`.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  useEffect(() => {
    const openHandler = () => setOpen(true);
    const onKey = (event: KeyboardEvent) => {
      const isCommand = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
      if (isCommand) {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keenran:open-command', openHandler);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keenran:open-command', openHandler);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timeout = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      document.body.style.overflow = previous;
      window.clearTimeout(timeout);
    };
  }, [open]);

  const run = (command?: CommandItem) => {
    if (!command) return;
    setOpen(false);
    window.setTimeout(() => command.run(), 40);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((value) => Math.min(filtered.length - 1, value + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((value) => Math.max(0, value - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(filtered[active]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="command-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <motion.div
            className="command-panel"
            role="dialog"
            aria-modal="true"
            aria-label={t.command.open}
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="command-search">
              <Search size={18} strokeWidth={1.7} aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onKeyDown}
                placeholder={t.command.placeholder}
                aria-label={t.command.placeholder}
                autoComplete="off"
                spellCheck={false}
              />
              <kbd>ESC</kbd>
            </div>

            <div className="command-list" ref={listRef} role="listbox" aria-label={t.command.open}>
              {filtered.length === 0 && <p className="command-empty">{t.command.noResults}</p>}
              {filtered.map((command, index) => {
                const previous = filtered[index - 1];
                const showGroup = !previous || previous.group !== command.group;
                const Icon = command.icon;
                return (
                  <div key={command.id}>
                    {showGroup && (
                      <div className="command-group-label mono">
                        {command.group === 'navigation' ? t.command.navigation : t.command.actions}
                      </div>
                    )}
                    <button
                      type="button"
                      className={`command-item ${index === active ? 'is-active' : ''}`}
                      data-active={index === active}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => run(command)}
                      role="option"
                      aria-selected={index === active}
                    >
                      <span className="command-item__icon">
                        <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
                      </span>
                      <span className="command-item__label">{command.label}</span>
                      {command.hint && <span className="command-item__hint">{command.hint}</span>}
                      <ArrowUpRight className="command-item__arrow" size={15} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="command-footer">
              <span>{t.command.hint}</span>
              <span className="command-footer__brand mono">KEENRAN / OS</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
