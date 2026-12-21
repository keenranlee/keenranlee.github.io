import { useEffect, useState, type FormEvent } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { useI18n } from '@/i18n';
import {
  BackendOfflineError,
  getComments,
  qqAvatar,
  submitComment,
  type BlogComment,
} from '@/lib/backend';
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

export function BlogComments({ slug }: { slug: string }) {
  const { lang } = useI18n();
  const copy = lang === 'zh'
    ? { title: '评论', count: (n: number) => `${n} 条评论`, empty: '还没有评论，来说两句。', qq: 'QQ 号（可选）', nickname: '昵称（可选）', message: '写点什么…', submit: '发表评论', sending: '发送中…', offline: '评论后端尚未接通——已暂存在本机。', error: '发送失败，请稍后重试。', qqBad: 'QQ 号需为 5–12 位数字。', msgEmpty: '评论内容不能为空。' }
    : lang === 'yue'
      ? { title: '留言', count: (n: number) => `${n} 則留言`, empty: '仲未有留言，講兩句啦。', qq: 'QQ 號（可選）', nickname: '暱稱（可選）', message: '寫啲嘢…', submit: '發表留言', sending: '發送緊…', offline: '留言後端未接通——已暫存喺本機。', error: '發送失敗，請遲啲再試。', qqBad: 'QQ 號要 5–12 位數字。', msgEmpty: '留言內容唔可以空白。' }
      : { title: 'Comments', count: (n: number) => `${n} comment${n === 1 ? '' : 's'}`, empty: 'No comments yet. Say something.', qq: 'QQ number (optional)', nickname: 'Nickname (optional)', message: 'Write a comment…', submit: 'Post comment', sending: 'Sending…', offline: 'Comment backend is not connected yet — saved locally.', error: 'Could not post your comment. Try again.', qqBad: 'QQ number must be 5–12 digits.', msgEmpty: 'Comment cannot be empty.' };
  const profile = loadProfile();
  const [qq, setQq] = useState(profile.qq);
  const [nickname, setNickname] = useState(profile.nickname);
  const [message, setMessage] = useState('');
  const [comments, setComments] = useState<BlogComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const cleanQQ = qq.trim();
    const cleanNick = nickname.trim().slice(0, 24);
    const cleanMessage = message.trim();
    if (cleanQQ && !/^\d{5,12}$/.test(cleanQQ)) { setError(copy.qqBad); return; }
    if (!cleanMessage) { setError(copy.msgEmpty); return; }
    setBusy(true);
    setError('');
    saveProfile({ qq: cleanQQ, nickname: cleanNick });
    const putLocal = (entry: BlogComment) => {
      const next = [...readLocal(slug).filter((item) => item.id !== entry.id), entry];
      writeLocal(slug, next);
      setComments(next);
    };
    try {
      if (offline) {
        putLocal({ id: `local-${Date.now()}`, slug, qq: cleanQQ || undefined, nickname: cleanNick || undefined, avatar: cleanQQ ? qqAvatar(cleanQQ, 120) : undefined, message: cleanMessage, createdAt: new Date().toISOString() });
        setMessage('');
        return;
      }
      const res = await submitComment({ slug, qq: cleanQQ || undefined, nickname: cleanNick || undefined, message: cleanMessage });
      setComments((prev) => [...prev, res.comment]);
      setMessage('');
    } catch (err) {
      if (err instanceof BackendOfflineError || err instanceof TypeError) {
        setOffline(true);
        putLocal({ id: `local-${Date.now()}`, slug, qq: cleanQQ || undefined, nickname: cleanNick || undefined, avatar: cleanQQ ? qqAvatar(cleanQQ, 120) : undefined, message: cleanMessage, createdAt: new Date().toISOString() });
        setMessage('');
      } else {
        setError(copy.error);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="blog-comments" aria-label={copy.title}>
      <div className="blog-comments__head">
        <h2><MessageCircle size={18} aria-hidden="true" /> {copy.title}</h2>
        <span className="mono">{copy.count(comments.length)}</span>
      </div>
      <form className="blog-comments__form" onSubmit={submit}>
        <div className="blog-comments__row">
          <input className="blog-comments__input" value={qq} onChange={(e) => setQq(e.target.value.replace(/\D/g, '').slice(0, 12))} placeholder={copy.qq} inputMode="numeric" aria-label={copy.qq} />
          <input className="blog-comments__input" value={nickname} onChange={(e) => setNickname(e.target.value.slice(0, 24))} placeholder={copy.nickname} aria-label={copy.nickname} />
        </div>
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
        {[...comments].reverse().map((item) => (
          <article className="blog-comment" key={item.id}>
            <span className="blog-comment__avatar" aria-hidden="true">
              {item.avatar ? <img src={item.avatar} alt="" loading="lazy" /> : <MessageCircle size={16} />}
            </span>
            <div className="blog-comment__body">
              <div className="blog-comment__meta">
                <strong>{item.nickname || item.qq || (lang === 'zh' ? '访客' : lang === 'yue' ? '訪客' : 'Guest')}</strong>
                {item.qq && <span className="mono">QQ {item.qq}</span>}
                <time className="mono" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString(lang === 'en' ? 'en-GB' : 'zh-CN')}</time>
              </div>
              <p>{item.message}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
