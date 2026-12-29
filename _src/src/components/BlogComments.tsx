import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Reply, Send, Trash2, X } from 'lucide-react';
import { useI18n } from '@/i18n';
import {
  BackendApiError,
  BackendOfflineError,
  deleteBlogComment,
  getComments,
  qqAvatar,
  submitComment,
  type BlogComment,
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
import { loadProfile, saveProfile } from '@/components/toys/profile';

function localKey(slug: string) {
  return `keenran-blog-comments:${slug}`;
}

function readLocal(slug: string): BlogComment[] {
  try {
    const raw = localStorage.getItem(localKey(slug));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as BlogComment[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(slug: string, list: BlogComment[]) {
  try {
    localStorage.setItem(localKey(slug), JSON.stringify(list.slice(-80)));
  } catch {
    // ignore
  }
}

function displayName(item: BlogComment, guestLabel: string) {
  return item.nickname || item.qq || guestLabel;
}

export function BlogComments({ slug }: { slug: string }) {
  const { lang } = useI18n();
  const copy = lang === 'zh'
    ? { title: '评论', count: (n: number) => `${n} 条评论`, empty: '还没有评论，来说两句。', qq: 'QQ 号（可选，填了才能收到回复邮件）', nickname: '昵称（可选）', message: '写点什么…', submit: '发表评论', sending: '发送中…', offline: '评论后端尚未接通——已暂存在本机。', error: '发送失败，请稍后重试。', qqBad: 'QQ 号需为 5–12 位数字。', msgEmpty: '评论内容不能为空。', emailRequired: '请先验证安全邮箱，再发表评论。', emailExpired: '邮箱验证已过期，或设备/IP 已变化，请重新验证邮箱。', reply: '回复', replyTo: (name: string) => `回复 @${name}`, cancel: '取消回复', delete: '删除', deleting: '删除中…', deleteErr: '只能删除自己的评论。', guest: '访客' }
    : lang === 'yue'
      ? { title: '留言', count: (n: number) => `${n} 則留言`, empty: '仲未有留言，講兩句啦。', qq: 'QQ 號（可選，填咗先收到回覆郵件）', nickname: '暱稱（可選）', message: '寫啲嘢…', submit: '發表留言', sending: '發送緊…', offline: '留言後端未接通——已暫存喺本機。', error: '發送失敗，請遲啲再試。', qqBad: 'QQ 號要 5–12 位數字。', msgEmpty: '留言內容唔可以空白。', emailRequired: '請先驗證安全郵箱，再發表留言。', emailExpired: '郵箱驗證已過期，或者呢部機/IP 有變，請重新驗證郵箱。', reply: '回覆', replyTo: (name: string) => `回覆 @${name}`, cancel: '取消回覆', delete: '刪除', deleting: '刪除緊…', deleteErr: '只可以刪除自己嘅留言。', guest: '訪客' }
      : { title: 'Comments', count: (n: number) => `${n} comment${n === 1 ? '' : 's'}`, empty: 'No comments yet. Say something.', qq: 'QQ number (optional, for reply email)', nickname: 'Nickname (optional)', message: 'Write a comment…', submit: 'Post comment', sending: 'Sending…', offline: 'Comment backend is not connected yet — saved locally.', error: 'Could not post your comment. Try again.', qqBad: 'QQ number must be 5–12 digits.', msgEmpty: 'Comment cannot be empty.', emailRequired: 'Verify your security email above before posting a comment.', emailExpired: 'Your email verification expired or this device/IP changed. Please verify your email again.', reply: 'Reply', replyTo: (name: string) => `Reply to @${name}`, cancel: 'Cancel reply', delete: 'Delete', deleting: 'Deleting…', deleteErr: 'You can only delete your own comment.', guest: 'Guest' };
  const profile = loadProfile();
  const initialEmailTrust = useRef<StoredEmailTrust | null>(loadStoredEmailTrust());
  const [qq, setQq] = useState(profile.qq);
  const [nickname, setNickname] = useState(profile.nickname);
  const [email, setEmail] = useState(initialEmailTrust.current?.email || '');
  const [emailTrust, setEmailTrust] = useState<StoredEmailTrust | null>(initialEmailTrust.current);
  const [message, setMessage] = useState('');
  const [comments, setComments] = useState<BlogComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [replyTo, setReplyTo] = useState<BlogComment | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getComments(slug)
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data.comments) ? data.comments : [];
        setComments(list);
        setOffline(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof BackendOfflineError || err instanceof TypeError) {
          setOffline(true);
          setComments(readLocal(slug));
        } else {
          setError(err instanceof Error ? err.message : copy.error);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const { roots, childrenByParent } = useMemo(() => {
    const ids = new Set(comments.map((item) => item.id));
    const map = new Map<string, BlogComment[]>();
    const top: BlogComment[] = [];
    for (const item of comments) {
      if (item.parentId && ids.has(item.parentId) && item.parentId !== item.id) {
        const list = map.get(item.parentId) || [];
        list.push(item);
        map.set(item.parentId, list);
      } else {
        top.push(item);
      }
    }
    return { roots: top, childrenByParent: map };
  }, [comments]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const cleanQQ = qq.trim();
    const cleanNick = nickname.trim().slice(0, 24);
    const cleanMessage = message.trim();
    if (cleanQQ && !/^\d{5,12}$/.test(cleanQQ)) { setError(copy.qqBad); return; }
    if (!cleanMessage) { setError(copy.msgEmpty); return; }
    if (!offline && !isEmailTrustValidFor(emailTrust, email)) { setError(copy.emailRequired); return; }
    const trust = emailTrust;
    setBusy(true);
    setError('');
    saveProfile({ qq: cleanQQ, nickname: cleanNick });
    const putLocal = (entry: BlogComment) => {
      const next = [...readLocal(slug).filter((item) => item.id !== entry.id), entry];
      writeLocal(slug, next);
      setComments(next);
    };
    const localEntry = (): BlogComment => ({
      id: `local-${Date.now()}`,
      slug,
      qq: cleanQQ || undefined,
      nickname: cleanNick || undefined,
      avatar: cleanQQ ? qqAvatar(cleanQQ, 120) : undefined,
      message: cleanMessage,
      createdAt: new Date().toISOString(),
      parentId: replyTo?.id,
      replyToNickname: replyTo ? displayName(replyTo, copy.guest) : undefined,
    });
    try {
      if (offline) {
        putLocal(localEntry());
        setMessage('');
        setReplyTo(null);
        return;
      }
      const res = await submitComment({
        slug,
        qq: cleanQQ || undefined,
        nickname: cleanNick || undefined,
        message: cleanMessage,
        parentId: replyTo?.id,
        ...emailAuthFieldsFromTrust(trust!),
      });
      const nextTrust = extendStoredEmailTrust(trust!.email, res.emailExpiresAt);
      if (nextTrust) setEmailTrust(nextTrust);
      setComments((prev) => [...prev, res.comment]);
      if (res.deleteToken) rememberOwnerToken('comments', res.comment.id, res.deleteToken);
      setMessage('');
      setReplyTo(null);
    } catch (err) {
      if (err instanceof BackendApiError && err.code === 'EMAIL_VERIFICATION_REQUIRED') {
        clearStoredEmailTrust();
        setEmailTrust(null);
        setError(copy.emailExpired);
      } else if (err instanceof BackendOfflineError || err instanceof TypeError) {
        setOffline(true);
        putLocal(localEntry());
        setMessage('');
        setReplyTo(null);
      } else {
        setError(err instanceof Error ? err.message : copy.error);
      }
    } finally {
      setBusy(false);
    }
  };

  const removeComment = async (item: BlogComment) => {
    if (deletingId) return;
    setDeletingId(item.id);
    setError('');
    try {
      const localToken = getOwnerToken('comments', item.id);
      if (item.id.startsWith('local-')) {
        const next = readLocal(slug).filter((entry) => entry.id !== item.id);
        writeLocal(slug, next);
        setComments(next);
      } else {
        await deleteBlogComment(item.id, localToken || '');
        setComments((prev) => prev.filter((entry) => entry.id !== item.id));
      }
      forgetOwnerToken('comments', item.id);
      if (replyTo?.id === item.id) setReplyTo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.deleteErr);
    } finally {
      setDeletingId(null);
    }
  };

  const renderComment = (item: BlogComment, depth = 0) => {
    const children = childrenByParent.get(item.id) || [];
    const name = displayName(item, copy.guest);
    const canDelete = Boolean(getOwnerToken('comments', item.id)) || item.id.startsWith('local-');
    return (
      <div className="blog-comment-thread" key={item.id}>
        <article className={`blog-comment${depth > 0 ? ' blog-comment--reply' : ''}`} style={depth > 0 ? { marginLeft: `${Math.min(depth, 3) * 22}px` } : undefined}>
          <span className="blog-comment__avatar" aria-hidden="true">
            {item.avatar ? <img src={item.avatar} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <MessageCircle size={16} />}
          </span>
          <div className="blog-comment__body">
            <div className="blog-comment__meta">
              <strong>{name}</strong>
              {item.replyToNickname && <span className="blog-comment__replyto">回复 @{item.replyToNickname}</span>}
              {item.qq && <span className="mono">QQ {item.qq}</span>}
              <time className="mono" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString(lang === 'en' ? 'en-GB' : 'zh-CN')}</time>
            </div>
            <p>{item.message}</p>
            <div className="blog-comment__actions">
              <button type="button" className="blog-comment__action" onClick={() => { setReplyTo(item); setError(''); }}>
                <Reply size={12} aria-hidden="true" /> {copy.reply}
              </button>
              {canDelete && (
                <button type="button" className="blog-comment__action blog-comment__action--danger" onClick={() => void removeComment(item)} disabled={deletingId === item.id}>
                  <Trash2 size={12} aria-hidden="true" /> {deletingId === item.id ? copy.deleting : copy.delete}
                </button>
              )}
            </div>
          </div>
        </article>
        {children.map((child) => renderComment(child, depth + 1))}
      </div>
    );
  };

  return (
    <section className="blog-comments" aria-label={copy.title}>
      <div className="blog-comments__head">
        <h2><MessageCircle size={18} aria-hidden="true" /> {copy.title}</h2>
        <span className="mono">{copy.count(comments.length)}</span>
      </div>
      <form className="blog-comments__form" onSubmit={submit}>
        {replyTo && (
          <div className="blog-comments__replying">
            <span>{copy.replyTo(displayName(replyTo, copy.guest))}</span>
            <button type="button" onClick={() => setReplyTo(null)} aria-label={copy.cancel}>
              <X size={12} aria-hidden="true" /> {copy.cancel}
            </button>
          </div>
        )}
        <div className="blog-comments__row">
          <input className="blog-comments__input" value={qq} onChange={(e) => setQq(e.target.value.replace(/\D/g, '').slice(0, 12))} placeholder={copy.qq} inputMode="numeric" aria-label={copy.qq} />
          <input className="blog-comments__input" value={nickname} onChange={(e) => setNickname(e.target.value.slice(0, 24))} placeholder={copy.nickname} aria-label={copy.nickname} />
        </div>
        <EmailVerifyBox
          lang={lang}
          email={email}
          onEmailChange={(value) => {
            setEmail(value);
            if (error) setError('');
          }}
          trust={emailTrust}
          onTrustChange={(next) => {
            setEmailTrust(next);
            if (next) {
              setEmail(next.email);
              setError('');
            }
          }}
          disabled={busy}
          compact
        />
        <textarea className="blog-comments__textarea" value={message} onChange={(e) => setMessage(e.target.value.slice(0, 500))} placeholder={copy.message} rows={3} aria-label={copy.message} />
        <div className="blog-comments__actions">
          <span className="mono">{message.length}/500</span>
          <button type="submit" className="blog-comments__submit" disabled={busy}>
            <Send size={13} aria-hidden="true" /> {busy ? copy.sending : copy.submit}
          </button>
        </div>
        {offline && <p className="blog-comments__note">{copy.offline}</p>}
        {error && <p className="blog-comments__error" role="alert">{error}</p>}
      </form>
      <div className="blog-comments__list">
        {loading && <p className="blog-comments__note">Loading…</p>}
        {!loading && comments.length === 0 && <p className="blog-comments__note">{copy.empty}</p>}
        {[...roots].reverse().map((item) => renderComment(item, 0))}
      </div>
    </section>
  );
}
