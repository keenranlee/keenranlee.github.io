import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import DOMPurify from 'dompurify';
import {
  Clock3,
  Inbox,
  LoaderCircle,
  Mail,
  PenLine,
  RefreshCw,
  Reply,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteAdminMail,
  emptyAdminMailTrash,
  getAdminMailbox,
  getAdminMailMessage,
  restoreAdminMail,
  sendAdminMail,
  trashAdminMail,
  type AdminMailMessage,
} from '@/admin/security';
import { AdminPageHead } from '@/components/admin/AdminUI';

type Folder = 'inbox' | 'sent' | 'trash';

interface ComposeDraft {
  mode: 'new' | 'reply';
  replyToId?: string;
  fromLocal: string;
  fromName: string;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  text: string;
  useHtml: boolean;
  html: string;
  showCcBcc: boolean;
}

interface MailDetail {
  message: AdminMailMessage;
  text: string;
  html: string;
}

function fmt(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('zh-CN', { hour12: false });
}

function shortTime(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (d.toLocaleDateString() === now.toLocaleDateString()) {
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return d.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
}

function quoteText(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n')
    .slice(0, 12000);
}

function sanitizeMailHtml(html: string) {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'link', 'meta'],
  });
}

function emptyCompose(): ComposeDraft {
  return {
    mode: 'new',
    fromLocal: 'studio',
    fromName: 'Keenran Studio',
    to: '',
    cc: '',
    bcc: '',
    subject: '',
    text: '',
    useHtml: false,
    html: '',
    showCcBcc: false,
  };
}

export function MailView() {
  const [messages, setMessages] = useState<AdminMailMessage[]>([]);
  const [folder, setFolder] = useState<Folder>('inbox');
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<MailDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [compose, setCompose] = useState<ComposeDraft | null>(null);
  const [sending, setSending] = useState(false);

  const refreshMailbox = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await getAdminMailbox();
      setMessages(Array.isArray(res.messages) ? res.messages : []);
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : '邮箱加载失败。');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMailbox();
    const timer = window.setInterval(() => void refreshMailbox(true), 25000);
    return () => window.clearInterval(timer);
  }, [refreshMailbox]);

  const inboxUnread = useMemo(() => messages.filter((m) => m.folder === 'inbox' && !m.read).length, [messages]);
  const counts = useMemo(
    () => ({
      inbox: messages.filter((m) => m.folder === 'inbox').length,
      sent: messages.filter((m) => m.folder === 'sent').length,
      trash: messages.filter((m) => m.folder === 'trash').length,
    }),
    [messages],
  );

  const folderMessages = useMemo(() => {
    const q = query.trim().toLowerCase();
    return messages
      .filter((m) => m.folder === folder)
      .filter((m) => {
        if (!q) return true;
        const hay = `${m.subject} ${m.from} ${m.fromAddress} ${(m.to || []).join(' ')} ${m.snippet}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
  }, [messages, folder, query]);

  const selectFolder = (next: Folder) => {
    setFolder(next);
    setSelectedId('');
    setDetail(null);
    setError('');
    setNotice('');
  };

  const openMessage = async (message: AdminMailMessage) => {
    if (busyId) return;
    setSelectedId(message.id);
    setDetail(null);
    setDetailLoading(true);
    setError('');
    try {
      const res = await getAdminMailMessage(message.id, true);
      setDetail({ message: res.message, text: res.text || '', html: res.html || '' });
      if (!message.read && res.message.folder === 'inbox') {
        setMessages((prev) => prev.map((item) => (item.id === message.id ? { ...item, read: true } : item)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '邮件内容加载失败。');
    } finally {
      setDetailLoading(false);
    }
  };

  const startCompose = () => {
    setNotice('');
    setError('');
    setCompose(emptyCompose());
  };

  const startReply = () => {
    if (!detail) return;
    const source = detail.message;
    const to =
      source.folder === 'inbox'
        ? source.replyToAddress || source.fromAddress || source.from
        : (source.to || []).join(', ');
    const subject = /^re:/i.test(source.subject || '') ? source.subject : `Re: ${source.subject || ''}`;
    const originalText = detail.text || detail.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    setNotice('');
    setError('');
    setCompose({
      mode: 'reply',
      replyToId: source.id,
      fromLocal: 'studio',
      fromName: 'Keenran Studio',
      to,
      cc: '',
      bcc: '',
      subject,
      text: `\n\n--- 原邮件 ---\n${quoteText(originalText)}`,
      useHtml: false,
      html: '',
      showCcBcc: false,
    });
  };

  const moveToTrash = async (message: AdminMailMessage) => {
    setBusyId(message.id);
    setError('');
    setNotice('');
    try {
      const res = await trashAdminMail(message.id);
      setMessages((prev) => prev.map((item) => (item.id === message.id ? res.message : item)));
      setSelectedId('');
      setDetail(null);
      setNotice('邮件已移到回收站。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '移到回收站失败。');
    } finally {
      setBusyId(null);
    }
  };

  const restoreMessage = async (message: AdminMailMessage) => {
    setBusyId(message.id);
    setError('');
    setNotice('');
    try {
      const res = await restoreAdminMail(message.id);
      setMessages((prev) => prev.map((item) => (item.id === message.id ? res.message : item)));
      setSelectedId('');
      setDetail(null);
      setNotice(`邮件已恢复到${res.message.folder === 'sent' ? '已发送' : '收件箱'}。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '恢复邮件失败。');
    } finally {
      setBusyId(null);
    }
  };

  const purgeMessage = async (message: AdminMailMessage) => {
    if (!window.confirm('彻底删除后将无法恢复，确定删除这封邮件吗？')) return;
    setBusyId(message.id);
    setError('');
    setNotice('');
    try {
      await deleteAdminMail(message.id);
      setMessages((prev) => prev.filter((item) => item.id !== message.id));
      setSelectedId('');
      setDetail(null);
      setNotice('邮件已永久删除。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除邮件失败。');
    } finally {
      setBusyId(null);
    }
  };

  const emptyTrash = async () => {
    if (!counts.trash) return;
    if (!window.confirm(`确定清空回收站中的 ${counts.trash} 封邮件吗？此操作无法恢复。`)) return;
    setBusyId('empty');
    setError('');
    setNotice('');
    try {
      const res = await emptyAdminMailTrash();
      setMessages((prev) => prev.filter((item) => item.folder !== 'trash'));
      setSelectedId('');
      setDetail(null);
      setNotice(`回收站已清空（${res.deleted} 封）。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '清空回收站失败。');
    } finally {
      setBusyId(null);
    }
  };

  const updateCompose = (patch: Partial<ComposeDraft>) => {
    setCompose((current) => (current ? { ...current, ...patch } : current));
  };

  const submitCompose = async (event: FormEvent) => {
    event.preventDefault();
    if (!compose || sending) return;
    setError('');
    setNotice('');
    const local = compose.fromLocal.trim().replace(/@keenran\.top$/i, '');
    if (!local) {
      setError('请输入 @keenran.top 前面的邮箱名。');
      return;
    }
    if (!compose.to.trim()) {
      setError('请输入收件邮箱。');
      return;
    }
    if (!compose.subject.trim()) {
      setError('请输入邮件主题。');
      return;
    }
    if (!compose.text.trim() && !(compose.useHtml && compose.html.trim())) {
      setError('请输入邮件正文。');
      return;
    }
    setSending(true);
    try {
      const res = await sendAdminMail({
        fromLocal: local,
        fromName: compose.fromName.trim() || undefined,
        to: compose.to.trim(),
        cc: compose.cc.trim() || undefined,
        bcc: compose.bcc.trim() || undefined,
        subject: compose.subject.trim(),
        text: compose.text,
        ...(compose.useHtml && compose.html.trim() ? { html: compose.html } : {}),
        replyToId: compose.replyToId,
      });
      const message = res.message;
      setMessages((prev) => [message, ...prev.filter((item) => item.id !== message.id)]);
      setFolder('sent');
      setSelectedId(message.id);
      setDetail({
        message,
        text: compose.text,
        html: compose.useHtml ? compose.html : '',
      });
      setCompose(null);
      setNotice('邮件已发送，并保存在“已发送”。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '邮件发送失败。');
    } finally {
      setSending(false);
    }
  };

  const folders: Array<{ key: Folder; label: string; icon: typeof Inbox; count: number; unread?: number }> = [
    { key: 'inbox', label: '收件箱', icon: Inbox, count: counts.inbox, unread: inboxUnread },
    { key: 'sent', label: '已发送', icon: Send, count: counts.sent },
    { key: 'trash', label: '回收站', icon: Trash2, count: counts.trash },
  ];

  const folderTitle = folder === 'inbox' ? '收件箱' : folder === 'sent' ? '已发送' : '回收站';
  const fromPreview = `${compose?.fromLocal.trim().replace(/@keenran\.top$/i, '') || 'name'}@keenran.top`;

  return (
    <div className="admin-view mail-view">
      <AdminPageHead
        eyebrow="Mail / Resend inbox & outbox"
        title="Mailbox."
        subtitle="通过 Resend 收发邮件：查看收件箱与已发送，在线回复、写信、移入回收站并恢复或彻底删除。发件地址可以是任意 @keenran.top 邮箱。"
        actions={
          <button type="button" className="admin-btn admin-btn--ghost" onClick={() => void refreshMailbox()} disabled={loading}>
            {loading ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
            {loading ? '刷新中…' : '刷新邮箱'}
          </button>
        }
      />

      {error && <div className="admin-banner admin-banner--error">{error}</div>}
      {notice && <div className="admin-banner mail-success">{notice}</div>}

      <div className="mail-app">
        <aside className="admin-card mail-folders">
          <button type="button" className="mail-compose-btn" onClick={startCompose}>
            <PenLine size={15} /> 写邮件
          </button>
          <nav className="mail-folder-nav" aria-label="Mail folders">
            {folders.map((item) => {
              const Icon = item.icon;
              const active = folder === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`mail-folder-btn${active ? ' is-active' : ''}${item.key === 'inbox' && inboxUnread > 0 ? ' has-unread' : ''}`}
                  onClick={() => selectFolder(item.key)}
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                  {item.key === 'inbox' && inboxUnread > 0 ? <em>{item.unread}</em> : <em>{item.count}</em>}
                </button>
              );
            })}
          </nav>
          {folder === 'trash' && counts.trash > 0 && (
            <button
              type="button"
              className="admin-btn admin-btn--tiny admin-btn--ghost mail-empty-trash"
              onClick={() => void emptyTrash()}
              disabled={busyId === 'empty'}
            >
              {busyId === 'empty' ? <LoaderCircle size={12} className="spin" /> : <Trash2 size={12} />} 清空回收站
            </button>
          )}
          <div className="mail-folder-hint">
            <span className="mono">INBOX / SENT / TRASH</span>
            <p>新邮件会通过 Resend 接收并自动出现在收件箱，页面每 25 秒自动刷新。</p>
          </div>
        </aside>

        <section className="admin-card mail-list-panel">
          <div className="mail-list-head">
            <div>
              <span className="eyebrow eyebrow--small">MAIL / {folder.toUpperCase()}</span>
              <h2>{folderTitle}</h2>
            </div>
            <span className="mono mail-count">{folderMessages.length} MESSAGES</span>
          </div>
          <div className="admin-search mail-search">
            <Search size={14} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索发件人、收件人、主题…"
              aria-label="Search mail"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                <X size={13} />
              </button>
            )}
          </div>

          {loading && messages.length === 0 ? (
            <div className="security-empty"><LoaderCircle size={18} className="spin" /> 正在读取邮箱…</div>
          ) : folderMessages.length === 0 ? (
            <div className="mail-empty">
              <Mail size={22} />
              <p>{query ? '没有匹配的邮件。' : folder === 'inbox' ? '收件箱是空的。' : folder === 'sent' ? '还没有发送过邮件。' : '回收站是空的。'}</p>
            </div>
          ) : (
            <div className="mail-message-list">
              {folderMessages.map((message) => {
                const active = selectedId === message.id;
                const senderLabel =
                  message.folder === 'sent'
                    ? `发给：${(message.to || []).join(', ') || '—'}`
                    : `${message.fromName || message.fromAddress || message.from}`;
                return (
                  <button
                    key={message.id}
                    type="button"
                    className={`mail-row${active ? ' is-active' : ''}${!message.read && message.folder === 'inbox' ? ' is-unread' : ''}`}
                    onClick={() => void openMessage(message)}
                  >
                    <div className="mail-row__top">
                      <strong>{senderLabel}</strong>
                      <time className="mono">{shortTime(message.createdAt)}</time>
                    </div>
                    <div className="mail-row__subject">{message.subject || '(无主题)'}</div>
                    <div className="mail-row__snippet">{message.snippet || '（无正文预览）'}</div>
                    {message.folder === 'trash' && message.originalFolder && (
                      <span className="mono mail-row__from-folder">原位置：{message.originalFolder === 'sent' ? '已发送' : '收件箱'}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="admin-card mail-reader-panel">
          {detailLoading ? (
            <div className="security-empty"><LoaderCircle size={18} className="spin" /> 正在读取邮件…</div>
          ) : !detail ? (
            <div className="mail-reader-empty">
              <Mail size={28} />
              <h2>选择一封邮件</h2>
              <p>从左侧列表选择邮件查看内容，或者点击“写邮件”发送新邮件。</p>
            </div>
          ) : (
            <article className="mail-reader">
              <div className="mail-reader__head">
                <div>
                  <span className="eyebrow eyebrow--small">{detail.message.folder.toUpperCase()} / MESSAGE</span>
                  <h2>{detail.message.subject || '(无主题)'}</h2>
                </div>
                <div className="mail-reader__actions">
                  {detail.message.folder === 'trash' ? (
                    <>
                      <button
                        type="button"
                        className="admin-btn admin-btn--tiny admin-btn--ghost"
                        onClick={() => void restoreMessage(detail.message)}
                        disabled={busyId === detail.message.id}
                      >
                        <RotateCcw size={12} /> 恢复
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn--tiny archive-block-btn"
                        onClick={() => void purgeMessage(detail.message)}
                        disabled={busyId === detail.message.id}
                      >
                        <Trash2 size={12} /> 彻底删除
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="admin-btn admin-btn--tiny admin-btn--primary" onClick={startReply}>
                        <Reply size={12} /> 回复
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn--tiny admin-btn--ghost"
                        onClick={() => void moveToTrash(detail.message)}
                        disabled={busyId === detail.message.id}
                      >
                        <Trash2 size={12} /> 移到回收站
                      </button>
                    </>
                  )}
                </div>
              </div>
              <dl className="mail-meta-grid">
                <div>
                  <dt className="mono">发件人</dt>
                  <dd>{detail.message.from}</dd>
                </div>
                <div>
                  <dt className="mono">收件人</dt>
                  <dd>{(detail.message.to || []).join(', ') || '—'}</dd>
                </div>
                {detail.message.cc && detail.message.cc.length > 0 && (
                  <div>
                    <dt className="mono">抄送</dt>
                    <dd>{detail.message.cc.join(', ')}</dd>
                  </div>
                )}
                <div>
                  <dt className="mono">时间</dt>
                  <dd><Clock3 size={12} /> {fmt(detail.message.createdAt)}</dd>
                </div>
              </dl>
              <div className="mail-body-view">
                {detail.html && detail.html.trim() ? (
                  <div
                    className="mail-html"
                    dangerouslySetInnerHTML={{ __html: sanitizeMailHtml(detail.html) }}
                  />
                ) : (
                  <pre className="mail-text">{detail.text || '（无正文）'}</pre>
                )}
              </div>
            </article>
          )}
        </section>
      </div>

      {compose && (
        <div className="mail-compose-backdrop" role="dialog" aria-modal="true" aria-label={compose.mode === 'reply' ? '回复邮件' : '写邮件'}>
          <form className="mail-compose-modal" onSubmit={submitCompose}>
            <div className="mail-compose-modal__head">
              <div>
                <span className="eyebrow eyebrow--small">{compose.mode === 'reply' ? 'REPLY / RESEND' : 'NEW MESSAGE / RESEND'}</span>
                <h2>{compose.mode === 'reply' ? '回复邮件' : '写邮件'}</h2>
              </div>
              <button type="button" className="admin-icon-btn" onClick={() => setCompose(null)} aria-label="关闭">
                <X size={15} />
              </button>
            </div>

            <div className="mail-compose-from">
              <label className="admin-field mail-sender-name">
                <span className="admin-label">显示名称（可选）</span>
                <input
                  className="admin-input"
                  value={compose.fromName}
                  onChange={(event) => updateCompose({ fromName: event.target.value })}
                  placeholder="Keenran Studio"
                  maxLength={80}
                />
              </label>
              <label className="admin-field mail-sender-local">
                <span className="admin-label">发件地址</span>
                <div className="mail-address-input">
                  <input
                    className="admin-input"
                    value={compose.fromLocal}
                    onChange={(event) => updateCompose({ fromLocal: event.target.value.replace(/\s+/g, '').replace(/@keenran\.top$/i, '') })}
                    placeholder="studio"
                    spellCheck={false}
                    maxLength={64}
                  />
                  <span className="mono">@keenran.top</span>
                </div>
              </label>
            </div>

            <label className="admin-field">
              <span className="admin-label">收件人</span>
              <div className="mail-address-row">
                <input
                  className="admin-input"
                  value={compose.to}
                  onChange={(event) => updateCompose({ to: event.target.value })}
                  placeholder="someone@example.com（多个用逗号分隔）"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="admin-btn admin-btn--tiny admin-btn--ghost"
                  onClick={() => updateCompose({ showCcBcc: !compose.showCcBcc })}
                >
                  {compose.showCcBcc ? '收起抄送' : '抄送 / 密送'}
                </button>
              </div>
            </label>
            {compose.showCcBcc && (
              <div className="mail-compose-from">
                <label className="admin-field">
                  <span className="admin-label">抄送 Cc</span>
                  <input
                    className="admin-input"
                    value={compose.cc}
                    onChange={(event) => updateCompose({ cc: event.target.value })}
                    placeholder="cc@example.com"
                    spellCheck={false}
                  />
                </label>
                <label className="admin-field">
                  <span className="admin-label">密送 Bcc</span>
                  <input
                    className="admin-input"
                    value={compose.bcc}
                    onChange={(event) => updateCompose({ bcc: event.target.value })}
                    placeholder="bcc@example.com"
                    spellCheck={false}
                  />
                </label>
              </div>
            )}
            <label className="admin-field">
              <span className="admin-label">主题</span>
              <input
                className="admin-input"
                value={compose.subject}
                onChange={(event) => updateCompose({ subject: event.target.value })}
                placeholder="邮件主题"
                maxLength={300}
              />
            </label>
            <label className="admin-field">
              <span className="admin-label">正文</span>
              <textarea
                className="admin-input mail-body"
                value={compose.text}
                onChange={(event) => updateCompose({ text: event.target.value })}
                placeholder="写点什么…"
                rows={9}
              />
            </label>
            <label className="mail-check">
              <input
                type="checkbox"
                checked={compose.useHtml}
                onChange={(event) => updateCompose({ useHtml: event.target.checked })}
              />
              <span>同时发送 HTML 版本（可选）</span>
            </label>
            {compose.useHtml && (
              <label className="admin-field">
                <span className="admin-label">HTML 正文</span>
                <textarea
                  className="admin-input mail-body mail-body--code"
                  value={compose.html}
                  onChange={(event) => updateCompose({ html: event.target.value })}
                  placeholder="<p>Hello</p>"
                  rows={6}
                  spellCheck={false}
                />
              </label>
            )}
            <div className="mail-actions">
              <span className="mono mail-from-preview">FROM: {compose.fromName.trim() ? `${compose.fromName.trim()} <${fromPreview}>` : fromPreview}</span>
              <button type="submit" className="admin-btn admin-btn--primary" disabled={sending}>
                {sending ? <LoaderCircle size={14} className="spin" /> : <Send size={14} />}
                {sending ? '发送中…' : '发送邮件'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
