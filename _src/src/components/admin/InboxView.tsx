import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, LoaderCircle, RefreshCw, Trash2 } from 'lucide-react';
import { getGuestbook, type GuestbookMessage } from '@/lib/backend';
import { adminDeleteGuestbookMessage } from '@/admin/security';
import { AdminPageHead } from '@/components/admin/AdminUI';

function fmt(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('zh-CN', { hour12: false });
}

export function InboxView() {
  const [messages, setMessages] = useState<GuestbookMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const gb = await getGuestbook();
      setMessages(Array.isArray(gb.messages) ? gb.messages : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : '留言加载失败。');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const removeMessage = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await adminDeleteGuestbookMessage(id);
      setMessages((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除留言失败。');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-view inbox-view">
      <AdminPageHead
        eyebrow="Inbox / guestbook messages"
        title="What people left."
        subtitle="留言板留言会显示在这里，并同时发邮件提醒。博客评论与回复不在这里，请到 Notes 列表点击“查看评论区”处理；管理员可以删除任意留言。"
        actions={
          <button type="button" className="admin-btn admin-btn--primary" onClick={() => void load()} disabled={loading}>
            {loading ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
            {loading ? '刷新中…' : '刷新留言'}
          </button>
        }
      />

      {error && (
        <div className="admin-banner admin-banner--error">
          <AlertTriangle size={14} /> {error}
        </div>
      )}

      <section className="admin-card inbox-card">
        <div className="admin-card__head">
          <div><span className="eyebrow eyebrow--small">GUESTBOOK / MESSAGES</span><h2>留言板留言</h2></div>
          <span className="mono security-count">{messages.length} MESSAGES</span>
        </div>
        {loading && messages.length === 0 ? (
          <div className="security-empty"><LoaderCircle size={18} className="spin" /> 正在读取留言…</div>
        ) : messages.length === 0 ? (
          <p className="security-muted">还没有留言。</p>
        ) : (
          <div className="inbox-list">
            {[...messages].reverse().map((item) => (
              <article className="inbox-item" key={item.id}>
                <div className="inbox-item__head">
                  <strong>{item.nickname || item.qq}</strong>
                  {item.nickname && <span className="mono">QQ {item.qq}</span>}
                  <time className="mono">{fmt(item.createdAt)}</time>
                  <button
                    type="button"
                    className="admin-btn admin-btn--tiny admin-btn--ghost inbox-delete"
                    onClick={() => void removeMessage(item.id)}
                    disabled={busyId === item.id}
                  >
                    <Trash2 size={12} /> {busyId === item.id ? '删除中…' : '删除'}
                  </button>
                </div>
                <p>{item.message}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
