import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, TerminalSquare } from 'lucide-react';
import { GithubIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { useTheme } from '@/lib/theme';
import type { Post } from '@/types';
import { getTranslation } from '@/lib/posts';
import { formatDate } from '@/lib/utils';

type LineType = 'input' | 'output' | 'muted' | 'accent' | 'error';

interface TerminalLine {
  id: number;
  type: LineType;
  text: string;
}

const PROMPT = 'keenran@studio:~$';

export function Terminal({ posts }: { posts: Post[] }) {
  const { t, lang, setLang, href } = useI18n();
  const { toggleTheme } = useTheme();
  const [lines, setLines] = useState<TerminalLine[]>([
    { id: 1, type: 'accent', text: t.terminal.welcome },
    { id: 2, type: 'muted', text: `— ${t.terminal.hint}` },
  ]);
  const [value, setValue] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [inputFocused, setInputFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(3);

  const add = (type: LineType, text: string | string[]) => {
    const items = Array.isArray(text) ? text : [text];
    setLines((current) => [
      ...current,
      ...items.map((item) => ({ id: nextId.current++, type, text: item })),
    ]);
  };

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [lines]);

  const execute = (raw: string) => {
    const command = raw.trim();
    if (!command) return;
    add('input', command);
    setHistory((current) => [command, ...current].slice(0, 30));
    setHistoryIndex(-1);

    const [base, ...args] = command.split(/\s+/);
    const name = base.toLowerCase();

    switch (name) {
      case 'help':
        add('output', t.terminal.help);
        break;
      case 'whoami':
        add('accent', t.terminal.whoami);
        break;
      case 'skills':
        add('output', t.terminal.skills);
        break;
      case 'notes': {
        const latest = posts.slice(0, 3);
        if (!latest.length) {
          add('muted', t.terminal.notesEmpty);
          break;
        }
        add('output', t.terminal.notes);
        add(
          'muted',
          latest.map((post) => {
            const translation = getTranslation(post, lang);
            return `  ${formatDate(post.date, lang)}  ${translation.title}`;
          }),
        );
        add('muted', `  → ${new URL(href('/blog.html'), window.location.href).pathname}`);
        break;
      }
      case 'lang': {
        const next = args[0]?.toLowerCase();
        if (next === 'en' || next === 'yue' || next === 'zh') {
          setLang(next);
          add(
            'accent',
            next === 'en'
              ? 'Language set to English.'
              : next === 'yue'
                ? '語言切換咗去粵語。'
                : '语言已切换为简体中文。',
          );
        } else {
          add('muted', 'usage: lang en | lang yue | lang zh');
        }
        break;
      }
      case 'theme':
        toggleTheme();
        add('output', 'Lights toggled. Your eyes will adjust.');
        break;
      case 'date':
        add('output', new Date().toString());
        break;
      case 'github':
        window.open('https://github.com/keenranlee', '_blank', 'noopener');
        add('muted', 'Opening github.com/keenranlee …');
        break;
      case 'blog':
        window.location.href = href('/blog.html');
        add('muted', 'Opening the notebook …');
        break;
      case 'ls':
        add('output', ['about/   work/   playground/   notes/   contact/', 'try `notes` or `whoami`']);
        break;
      case 'echo':
        add('output', args.join(' ') || ' ');
        break;
      case 'sudo':
        add('error', t.terminal.sudo);
        break;
      case 'clear':
        setLines([]);
        break;
      default:
        add('error', [`${t.terminal.unknownPrefix} ${name}`, t.terminal.unknownSuffix]);
    }
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    execute(value);
    setValue('');
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const next = Math.min(history.length - 1, historyIndex + 1);
      if (history[next]) {
        setHistoryIndex(next);
        setValue(history[next]);
      }
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = Math.max(-1, historyIndex - 1);
      setHistoryIndex(next);
      setValue(next === -1 ? '' : history[next] ?? '');
    }
  };

  const quickCommands = ['help', 'whoami', 'notes', 'sudo hire-me'];

  return (
    <div
      className="terminal"
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('button, a')) return;
        inputRef.current?.focus();
      }}
    >
      <div className="terminal__bar">
        <div className="terminal__dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="terminal__title">
          <TerminalSquare size={14} strokeWidth={1.7} aria-hidden="true" />
          <span>{t.terminal.title}</span>
          <span className="terminal__subtitle mono">{t.terminal.subtitle}</span>
        </div>
        <span className="terminal__live mono">
          <span className={inputFocused ? 'status-dot' : 'status-dot status-dot--dim'} />
          {inputFocused ? 'INPUT' : 'IDLE'}
        </span>
      </div>

      <div className="terminal__output" ref={outputRef} aria-live="polite">
        {lines.map((line) => (
          <div key={line.id} className={`terminal__line terminal__line--${line.type}`}>
            {line.type === 'input' ? (
              <>
                <span className="terminal__prompt">{PROMPT}</span>
                <span>{line.text}</span>
              </>
            ) : (
              <span>{line.text}</span>
            )}
          </div>
        ))}
      </div>

      <form className="terminal__form" onSubmit={onSubmit}>
        <span className="terminal__prompt">{PROMPT}</span>
        <input
          ref={inputRef}
          className="terminal__input"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setInputFocused(true)}
          onBlur={() => setInputFocused(false)}
          aria-label={t.terminal.hint}
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
        />
        <button type="submit" className="terminal__submit" aria-label="Run command">
          <CornerDownLeft size={14} aria-hidden="true" />
        </button>
      </form>

      <div className="terminal__footer">
        <div className="terminal__quick">
          {quickCommands.map((command) => (
            <button
              key={command}
              type="button"
              className="terminal__quick-btn mono"
              onClick={() => {
                execute(command);
                inputRef.current?.focus();
              }}
            >
              {command}
            </button>
          ))}
        </div>
        <a
          className="terminal__github mono"
          href="https://github.com/keenranlee"
          target="_blank"
          rel="noreferrer"
          aria-label="GitHub"
        >
          <GithubIcon size={13} /> keenranlee
        </a>
      </div>
    </div>
  );
}
