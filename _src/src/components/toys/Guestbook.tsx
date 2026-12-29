import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { LoaderCircle, Maximize2, MessageCircle, MoveHorizontal, Send, Trash2, UserRound, WifiOff, X } from 'lucide-react';
import {
  BackendApiError,
  BackendOfflineError,
  deleteGuestbook,
  getGuestbook,
  qqAvatar,
  submitGuestbook,
  type GuestbookMessage,
} from '@/lib/backend';
import { forgetOwnerToken, getOwnerToken, rememberOwnerToken } from '@/lib/owner-tokens';
import {
  clearStoredEmailTrust,
  emailAuthFieldsFromTrust,
  extendStoredEmailTrust,
  isEmailTrustValidFor,
  loadStoredEmailTrust,
  type StoredEmailTrust,
} from '@/lib/email-verify';
import { EmailVerifyBox } from '@/components/EmailVerifyBox';
import type { Lang } from '@/types';
import { loadToyState, saveToyState } from './storage';
import { loadProfile, saveProfile } from './profile';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './Guestbook.css';

const LOCAL_KEY = 'guestbook';
const QQ_RE = /^\d{5,12}$/;
const MAX_MESSAGE = 200;
const MAX_NICKNAME = 24;

const GUESTBOOK_TEXT = {
  en: {
    eyebrow: 'WALL / GUESTBOOK',
    title: 'Guestbook',
    nickShort: 'Nickname',
    count: (n: number) => (n === 1 ? '1 note' : `${n} notes`),
    empty: 'No messages yet — be the first to say hi.',
    listAria: 'Guestbook messages',
    errQQRequired: 'Enter your QQ number.',
    errQQFormat: 'QQ number must be 5–12 digits.',
    errMsgRequired: 'Write a message first.',
    errMsgLong: 'Message must be 200 characters or fewer.',
    errEmailRequired: 'Verify your security email above before posting a message.',
    errEmailExpired: 'Your email verification expired or this device/IP changed. Please verify your email again.',
    errSubmit: 'Could not send your message. Please try again.',
    delete: 'Delete',
    deleting: 'Deleting…',
    deleteErr: 'You can only delete your own message.',
    expand: 'Expand',
    close: 'Close',
    windowTitle: 'All messages',
  },
  yue: {
    eyebrow: '留言牆 / 留言簿',
    title: '留言簿',
    nickShort: '暱稱',
    count: (n: number) => `${n} 則留言`,
    empty: '仲未有留言，快啲嚟搶頭香啦。',
    listAria: '留言列表',
    errQQRequired: '請輸入 QQ 號。',
    errQQFormat: 'QQ 號要係 5–12 位數字。',
    errMsgRequired: '寫返啲留言內容先啦。',
    errMsgLong: '留言唔可以超過 200 個字。',
    errEmailRequired: '請先喺上面驗證安全郵箱，再發送留言。',
    errEmailExpired: '郵箱驗證已過期，或者呢部機/IP 有變，請重新驗證郵箱。',
    errSubmit: '未能發送留言，請再試一次。',
    delete: '刪除',
    deleting: '刪除緊…',
    deleteErr: '只可以刪除自己嘅留言。',
    expand: '展開查看',
    close: '關閉',
    windowTitle: '全部留言',
  },
  zh: {
    eyebrow: '留言墙 / 留言簿',
    title: '留言簿',
    nickShort: '昵称',
    count: (n: number) => `${n} 条留言`,
    empty: '还没有留言，来抢个沙发吧。',
    listAria: '留言列表',
    errQQRequired: '请输入 QQ 号。',
    errQQFormat: 'QQ 号应为 5–12 位数字。',
    errMsgRequired: '先写点留言内容吧。',
    errMsgLong: '留言不能超过 200 个字符。',
    errEmailRequired: '请先在上方验证安全邮箱，再发送留言。',
    errEmailExpired: '邮箱验证已过期，或这台设备/IP 已变化，请重新验证邮箱。',
    errSubmit: '留言发送失败，请再试一次。',
    delete: '删除',
    deleting: '删除中…',
    deleteErr: '只能删除自己的留言。',
    expand: '展开查看',
    close: '关闭',
    windowTitle: '全部留言',
  },
} as const;

interface FormErrors {
  qq?: string;
  message?: string;
  form?: string;
}

function timeValue(iso: string) {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? time : 0;
}

function sortMessages(list: GuestbookMessage[]) {
  return [...list].sort((a, b) => timeValue(b.createdAt) - timeValue(a.createdAt));
}

function normalizeList(input: unknown, prefix: string): GuestbookMessage[] {
  if (!Array.isArray(input)) return [];
  const out: GuestbookMessage[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const qq = typeof raw.qq === 'string' ? raw.qq.trim() : '';
    const message = typeof raw.message === 'string' ? raw.message : '';
    if (!qq || !message.trim()) continue;
    const nickname = typeof raw.nickname === 'string' ? raw.nickname.trim().slice(0, MAX_NICKNAME) : '';
    out.push({
      id:
        typeof raw.id === 'string' && raw.id
          ? raw.id
          : `${prefix}-${out.length + 1}-${timeValue(String(raw.createdAt ?? ''))}`,
      qq,
      nickname: nickname || undefined,
      avatar: typeof raw.avatar === 'string' && raw.avatar ? raw.avatar : qqAvatar(qq, 100),
      message: message.slice(0, MAX_MESSAGE),
      createdAt:
        typeof raw.createdAt === 'string' && raw.createdAt
          ? raw.createdAt
          : new Date().toISOString(),
    });
  }
  return sortMessages(out);
}

function readLocalMessages(): GuestbookMessage[] {
  return normalizeList(loadToyState<unknown>(LOCAL_KEY, []), 'local');
}

function formatDate(iso: string, lang: Lang) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const locale = lang === 'zh' ? 'zh-CN' : lang === 'yue' ? 'zh-HK' : 'en';
  try {
    return date.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function Avatar({ qq, src, size = 'md' }: { qq: string; src?: string; size?: 'sm' | 'md' }) {
  const url = src || (qq ? qqAvatar(qq, 100) : '');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!url || failed) {
    return (
      <span
        className={`toy-guestbook__avatar toy-guestbook__avatar--${size} toy-guestbook__avatar--fallback`}
        aria-hidden="true"
      >
        <UserRound size={size === 'sm' ? 14 : 17} strokeWidth={1.6} />
      </span>
    );
  }
  return (
    <img
      className={`toy-guestbook__avatar toy-guestbook__avatar--${size}`}
      src={url}
      alt=""
      loading="lazy"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

export function Guestbook({ active }: ToyProps) {
  const { lang, s } = useToyText();
  const L = GUESTBOOK_TEXT[lang];

  const [messages, setMessages] = useState<GuestbookMessage[]>(() => readLocalMessages());
  const initialProfile = useRef(loadProfile());
  const initialEmailTrust = useRef(loadStoredEmailTrust());
  const [qq, setQq] = useState(initialProfile.current.qq);
  const [nickname, setNickname] = useState(initialProfile.current.nickname);
  const [email, setEmail] = useState(initialEmailTrust.current?.email || '');
  const [emailTrust, setEmailTrust] = useState<StoredEmailTrust | null>(initialEmailTrust.current);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // fetch only while the card is fully in view
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setLoading(true);
    getGuestbook()
      .then((res) => {
        if (cancelled) return;
        setMessages(normalizeList(res?.messages, 'remote'));
        setOffline(false);
      })
      .catch(() => {
        if (cancelled) return;
        setOffline(true);
        setMessages(readLocalMessages());
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active, reloadTick]);

  useEffect(() => {
    if (!active && expanded) setExpanded(false);
  }, [active, expanded]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [expanded]);

  const openWindow = () => {
    if (!active) return;
    setExpanded(true);
    if (!loading) setReloadTick((value) => value + 1);
  };

  const scrollToTop = () => {
    window.requestAnimationFrame(() => {
      if (listRef.current) listRef.current.scrollTop = 0;
    });
  };

  const saveLocally = (input: { qq: string; nickname?: string; message: string }) => {
    const entry: GuestbookMessage = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      qq: input.qq,
      nickname: input.nickname,
      avatar: qqAvatar(input.qq, 100),
      message: input.message,
      createdAt: new Date().toISOString(),
    };
    const local = sortMessages([entry, ...readLocalMessages()]);
    saveToyState(LOCAL_KEY, local);
    setMessages((prev) => sortMessages([entry, ...prev.filter((item) => item.id !== entry.id)]));
    setOffline(true);
    setMessage('');
    setErrors({});
    scrollToTop();
  };

  const validate = () => {
    const next: FormErrors = {};
    const trimmedQQ = qq.trim();
    const trimmedMessage = message.trim();
    if (!trimmedQQ) next.qq = L.errQQRequired;
    else if (!QQ_RE.test(trimmedQQ)) next.qq = L.errQQFormat;
    if (!trimmedMessage) next.message = L.errMsgRequired;
    else if (trimmedMessage.length > MAX_MESSAGE) next.message = L.errMsgLong;
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!active || submitting) return;
    if (!validate()) return;

    const trimmedQQ = qq.trim();
    const trimmedNick = nickname.trim().slice(0, MAX_NICKNAME);
    saveProfile({ qq: trimmedQQ, nickname: trimmedNick });
    const trimmedMessage = message.trim();
    const input = {
      qq: trimmedQQ,
      nickname: trimmedNick || undefined,
      message: trimmedMessage,
    };

    if (!offline && !isEmailTrustValidFor(emailTrust, email)) {
      setErrors({ form: L.errEmailRequired });
      return;
    }
    const trust = emailTrust;
    setSubmitting(true);
    setErrors((prev) => ({ ...prev, form: undefined }));
    try {
      if (offline) {
        saveLocally(input);
        return;
      }
      const res = await submitGuestbook({
        ...input,
        ...emailAuthFieldsFromTrust(trust!),
      });
      const nextTrust = extendStoredEmailTrust(trust!.email, res.emailExpiresAt);
      if (nextTrust) setEmailTrust(nextTrust);
      const stored = res?.message;
      const entry: GuestbookMessage =
        stored && typeof stored.message === 'string' && stored.message.trim()
          ? {
              id: stored.id || `remote-${Date.now()}`,
              qq: stored.qq || trimmedQQ,
              nickname: stored.nickname?.trim() || trimmedNick || undefined,
              avatar: stored.avatar || qqAvatar(stored.qq || trimmedQQ, 100),
              message: stored.message,
              createdAt: stored.createdAt || new Date().toISOString(),
            }
          : {
              id: `remote-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              qq: trimmedQQ,
              nickname: trimmedNick || undefined,
              avatar: qqAvatar(trimmedQQ, 100),
              message: trimmedMessage,
              createdAt: new Date().toISOString(),
            };
      if (res?.deleteToken) rememberOwnerToken('guestbook', entry.id, res.deleteToken);
      setMessages((prev) => sortMessages([entry, ...prev.filter((item) => item.id !== entry.id)]));
      setMessage('');
      setErrors({});
      scrollToTop();
    } catch (error) {
      if (error instanceof BackendApiError && error.code === 'EMAIL_VERIFICATION_REQUIRED') {
        clearStoredEmailTrust();
        setEmailTrust(null);
        setErrors((prev) => ({ ...prev, form: L.errEmailExpired }));
      } else if (error instanceof BackendOfflineError || error instanceof TypeError) {
        saveLocally(input);
      } else {
        setErrors((prev) => ({ ...prev, form: error instanceof Error && error.message ? error.message : L.errSubmit }));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const removeMessage = async (item: GuestbookMessage) => {
    if (deletingId) return;
    setDeletingId(item.id);
    setErrors((prev) => ({ ...prev, form: undefined }));
    try {
      if (item.id.startsWith('local-')) {
        const next = readLocalMessages().filter((entry) => entry.id !== item.id);
        saveToyState(LOCAL_KEY, next);
        setMessages(next);
      } else {
        await deleteGuestbook(item.id, getOwnerToken('guestbook', item.id));
        setMessages((prev) => prev.filter((entry) => entry.id !== item.id));
        forgetOwnerToken('guestbook', item.id);
      }
    } catch (error) {
      setErrors((prev) => ({ ...prev, form: error instanceof Error ? error.message : L.deleteErr }));
    } finally {
      setDeletingId(null);
    }
  };

  const handleQQChange = (value: string) => {
    setQq(value.replace(/\D/g, '').slice(0, 12));
    if (errors.qq || errors.form) {
      setErrors((prev) => ({ ...prev, qq: undefined, form: undefined }));
    }
  };

  const handleMessageChange = (value: string) => {
    setMessage(value.slice(0, MAX_MESSAGE));
    if (errors.message || errors.form) {
      setErrors((prev) => ({ ...prev, message: undefined, form: undefined }));
    }
  };

  const previewQQ = QQ_RE.test(qq.trim()) ? qq.trim() : '';
  const disabled = !active;

  const renderItem = (item: GuestbookMessage, inWindow = false) => {
    const date = formatDate(item.createdAt, lang);
    const canDelete = item.id.startsWith('local-') || Boolean(getOwnerToken('guestbook', item.id));
    return (
      <article
        className="toy-guestbook__item"
        key={`${inWindow ? 'window' : 'tile'}-${item.id}`}
        onClick={inWindow ? undefined : () => openWindow()}
        title={inWindow ? undefined : L.expand}
      >
        <Avatar qq={item.qq} src={item.avatar} size="sm" />
        <div className="toy-guestbook__body">
          <div className="toy-guestbook__meta">
            <span className="toy-guestbook__name">{item.nickname || item.qq}</span>
            {item.nickname && <span className="toy-guestbook__qq">QQ {item.qq}</span>}
            {date && (
              <time className="toy-guestbook__date" dateTime={item.createdAt}>
                {date}
              </time>
            )}
            {canDelete && (
              <button
                type="button"
                className="toy-guestbook__delete"
                onClick={(event) => {
                  event.stopPropagation();
                  void removeMessage(item);
                }}
                disabled={deletingId === item.id}
              >
                <Trash2 size={11} aria-hidden="true" />
                {deletingId === item.id ? L.deleting : L.delete}
              </button>
            )}
          </div>
          <p className="toy-guestbook__message">{item.message}</p>
        </div>
      </article>
    );
  };

  return (
    <div className="toy-game toy-guestbook">
      <header className="toy-guestbook__head">
        <div className="toy-guestbook__heading">
          <span className="toy-guestbook__eyebrow">{L.eyebrow}</span>
          <h3 className="toy-guestbook__title">{L.title}</h3>
        </div>
        <div className="toy-guestbook__head-actions">
          <span className="toy-guestbook__count">
            <MessageCircle size={12} aria-hidden="true" />
            {L.count(messages.length)}
          </span>
          <button
            type="button"
            className="toy-guestbook__expand"
            onClick={openWindow}
            disabled={disabled}
            aria-label={L.expand}
            title={L.expand}
          >
            <Maximize2 size={12} aria-hidden="true" />
            <span>{L.expand}</span>
          </button>
        </div>
      </header>

      <form className="toy-guestbook__form" onSubmit={handleSubmit} noValidate>
        <div className="toy-guestbook__who">
          <Avatar qq={previewQQ} size="md" />
          <div className="toy-guestbook__fields">
            <input
              className={`toy-guestbook__input toy-guestbook__input--qq${errors.qq ? ' is-invalid' : ''}`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={s.yourQQ}
              aria-label={s.yourQQ}
              value={qq}
              onChange={(event) => handleQQChange(event.target.value)}
              disabled={disabled || submitting}
              maxLength={12}
              aria-invalid={errors.qq ? true : undefined}
              aria-describedby={errors.qq ? 'gb-qq-error' : undefined}
            />
            <input
              className="toy-guestbook__input toy-guestbook__input--nick"
              type="text"
              autoComplete="off"
              placeholder={L.nickShort}
              aria-label={s.nickname}
              value={nickname}
              onChange={(event) => setNickname(event.target.value.slice(0, MAX_NICKNAME))}
              disabled={disabled || submitting}
              maxLength={MAX_NICKNAME}
            />
          </div>
        </div>
        {errors.qq && (
          <p className="toy-guestbook__error" id="gb-qq-error" role="alert">
            {errors.qq}
          </p>
        )}

        <EmailVerifyBox
          lang={lang}
          email={email}
          onEmailChange={(value) => {
            setEmail(value);
            if (errors.form) setErrors((prev) => ({ ...prev, form: undefined }));
          }}
          trust={emailTrust}
          onTrustChange={(next) => {
            setEmailTrust(next);
            if (next) {
              setEmail(next.email);
              setErrors((prev) => ({ ...prev, form: undefined }));
            }
          }}
          disabled={disabled || submitting}
          compact
        />

        <div className={`toy-guestbook__compose${errors.message ? ' is-invalid' : ''}`}>
          <textarea
            className="toy-guestbook__textarea"
            rows={2}
            placeholder={s.message}
            aria-label={s.message}
            value={message}
            onChange={(event) => handleMessageChange(event.target.value)}
            disabled={disabled || submitting}
            maxLength={MAX_MESSAGE}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={errors.message ? 'gb-message-error' : undefined}
          />
          <div className="toy-guestbook__compose-foot">
            <span className="toy-guestbook__counter" aria-hidden="true">
              {message.length}/{MAX_MESSAGE}
            </span>
            <button
              type="submit"
              className="toy-guestbook__send"
              disabled={disabled || submitting}
            >
              {submitting ? (
                <LoaderCircle size={12} className="toy-guestbook__spin" aria-hidden="true" />
              ) : (
                <Send size={12} aria-hidden="true" />
              )}
              {s.send}
            </button>
          </div>
        </div>
        {errors.message && (
          <p className="toy-guestbook__error" id="gb-message-error" role="alert">
            {errors.message}
          </p>
        )}
        {errors.form && (
          <p className="toy-guestbook__error" id="gb-form-error" role="alert">
            {errors.form}
          </p>
        )}
        {offline && (
          <p className="toy-guestbook__offline" role="status">
            <WifiOff size={12} aria-hidden="true" />
            <span>{s.offline}</span>
            <button
              type="button"
              className="toy-guestbook__retry"
              onClick={() => setReloadTick((value) => value + 1)}
              disabled={loading || disabled}
            >
              {loading ? s.loading : s.retry}
            </button>
          </p>
        )}
      </form>

      <div className="toy-guestbook__list" ref={listRef} role="log" aria-label={L.listAria}>
        {loading ? (
          <div className="toy-guestbook__state">
            <LoaderCircle size={16} className="toy-guestbook__spin" aria-hidden="true" />
            <span>{s.loading}</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="toy-guestbook__state">
            <MessageCircle size={18} aria-hidden="true" />
            <span>{L.empty}</span>
          </div>
        ) : (
          messages.map((item) => renderItem(item))
        )}
      </div>

      {!active && (
        <div className="toy-guestbook__slide" role="status">
          <span className="toy-guestbook__slide-pill">
            <MoveHorizontal size={14} aria-hidden="true" />
            {s.slide}
          </span>
        </div>
      )}

      {expanded &&
        createPortal(
          <div className="toy-guestbook-window" role="dialog" aria-modal="true" aria-label={L.windowTitle}>
            <button
              type="button"
              className="toy-guestbook-window__scrim"
              aria-label={L.close}
              onClick={() => setExpanded(false)}
            />
            <div className="toy-guestbook-window__panel">
              <header className="toy-guestbook-window__head">
                <div>
                  <span className="toy-guestbook__eyebrow">{L.eyebrow}</span>
                  <h3>{L.windowTitle}</h3>
                </div>
                <div className="toy-guestbook-window__actions">
                  <span className="toy-guestbook__count">
                    <MessageCircle size={13} aria-hidden="true" />
                    {L.count(messages.length)}
                  </span>
                  <button
                    type="button"
                    className="toy-guestbook-window__close"
                    onClick={() => setExpanded(false)}
                    aria-label={L.close}
                    title={L.close}
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                </div>
              </header>
              <div className="toy-guestbook-window__list" role="log" aria-label={L.listAria}>
                {loading ? (
                  <div className="toy-guestbook__state">
                    <LoaderCircle size={18} className="toy-guestbook__spin" aria-hidden="true" />
                    <span>{s.loading}</span>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="toy-guestbook__state">
                    <MessageCircle size={20} aria-hidden="true" />
                    <span>{L.empty}</span>
                  </div>
                ) : (
                  messages.map((item) => renderItem(item, true))
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
