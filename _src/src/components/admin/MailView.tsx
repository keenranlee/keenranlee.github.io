import { useState, type FormEvent } from 'react';
import { CheckCircle2, LoaderCircle, Mail, Send } from 'lucide-react';
import { sendAdminMail } from '@/admin/security';
import { AdminPageHead } from '@/components/admin/AdminUI';

export function MailView() {
  const [fromLocal, setFromLocal] = useState('studio');
  const [fromName, setFromName] = useState('Keenran Studio');
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [useHtml, setUseHtml] = useState(false);
  const [html, setHtml] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ from: string; to: string[]; sentAt: string } | null>(null);

  const cleanLocal = fromLocal.trim().replace(/@keenran\.top$/i, '');
  const fromPreview = `${cleanLocal || 'name'}@keenran.top`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setSent(null);
    if (!cleanLocal) {
      setError('请输入 @keenran.top 前面的邮箱名。');
      return;
    }
    if (!to.trim()) {
      setError('请输入收件邮箱。');
      return;
    }
    if (!subject.trim()) {
      setError('请输入邮件主题。');
      return;
    }
    if (!text.trim() && !(useHtml && html.trim())) {
      setError('请输入邮件正文。');
      return;
    }
    setBusy(true);
    try {
      const result = await sendAdminMail({
        fromLocal: cleanLocal,
        fromName: fromName.trim() || undefined,
        to: to.trim(),
        subject: subject.trim(),
        text: text.trim() ? text : html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        ...(useHtml && html.trim() ? { html } : {}),
      });
      setSent({ from: result.from, to: result.to, sentAt: result.sentAt });
    } catch (err) {
      setError(err instanceof Error ? err.message : '邮件发送失败。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-view mail-view">
      <AdminPageHead
        eyebrow="Mail / Resend"
        title="Send an email."
        subtitle="通过 Resend 以任意 @keenran.top 邮箱地址向任意收件人发信。发件域名与 API Key 均保存在后端，不暴露到浏览器。"
      />

      {sent && (
        <div className="admin-banner mail-success">
          <CheckCircle2 size={15} />
          <span>
            邮件已发送：<strong>{sent.from}</strong> → {sent.to.join(', ')}
          </span>
        </div>
      )}
      {error && <div className="admin-banner admin-banner--error">{error}</div>}

      <div className="mail-grid">
        <form className="admin-card mail-compose" onSubmit={submit}>
          <div className="admin-card__head">
            <div>
              <span className="eyebrow eyebrow--small">COMPOSE / FROM @KEENRAN.TOP</span>
              <h2>New message</h2>
            </div>
            <Mail size={18} color="var(--muted)" />
          </div>

          <div className="mail-sender-row">
            <label className="admin-field mail-sender-name">
              <span className="admin-label">Display name (optional)</span>
              <input
                className="admin-input"
                value={fromName}
                onChange={(event) => setFromName(event.target.value)}
                placeholder="Keenran Studio"
                maxLength={80}
              />
            </label>
            <label className="admin-field mail-sender-local">
              <span className="admin-label">Sender address</span>
              <div className="mail-address-input">
                <input
                  className="admin-input"
                  value={fromLocal}
                  onChange={(event) => setFromLocal(event.target.value.replace(/\s+/g, '').replace(/@keenran\.top$/i, ''))}
                  placeholder="studio"
                  spellCheck={false}
                  maxLength={64}
                />
                <span className="mono">@keenran.top</span>
              </div>
            </label>
          </div>

          <label className="admin-field">
            <span className="admin-label">To</span>
            <input
              className="admin-input"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              placeholder="someone@example.com（多个收件人用逗号分隔）"
              spellCheck={false}
            />
          </label>

          <label className="admin-field">
            <span className="admin-label">Subject</span>
            <input
              className="admin-input"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="邮件主题"
              maxLength={200}
            />
          </label>

          <label className="admin-field">
            <span className="admin-label">Body</span>
            <textarea
              className="admin-input mail-body"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="写点什么…"
              rows={12}
            />
          </label>

          <label className="mail-check">
            <input type="checkbox" checked={useHtml} onChange={(event) => setUseHtml(event.target.checked)} />
            <span>同时发送 HTML 版本（可选）</span>
          </label>

          {useHtml && (
            <label className="admin-field">
              <span className="admin-label">HTML body</span>
              <textarea
                className="admin-input mail-body mail-body--code"
                value={html}
                onChange={(event) => setHtml(event.target.value)}
                placeholder="<p>Hello</p>"
                rows={8}
                spellCheck={false}
              />
            </label>
          )}

          <div className="mail-actions">
            <span className="mono mail-from-preview">FROM: {fromName.trim() ? `${fromName.trim()} <${fromPreview}>` : fromPreview}</span>
            <button type="submit" className="admin-btn admin-btn--primary" disabled={busy}>
              {busy ? <LoaderCircle size={14} className="spin" /> : <Send size={14} />}
              {busy ? '发送中…' : '发送邮件'}
            </button>
          </div>
        </form>

        <aside className="admin-card mail-side">
          <div className="admin-card__head">
            <div>
              <span className="eyebrow eyebrow--small">RESEND / DOMAIN</span>
              <h2>How it works</h2>
            </div>
          </div>
          <ul className="mail-notes">
            <li>发件地址固定为 <code>@keenran.top</code>，前缀可任意填写，例如 <code>hello</code>、<code>noreply</code>、<code>me</code>。</li>
            <li>收件人可以是任何邮箱地址，多个地址用逗号、分号或空格分隔（单次最多 10 个）。</li>
            <li>邮件由后端调用 Resend 发送，API Key 只保存在 Cloudflare 密钥和私有仓库中。</li>
            <li>勾选 HTML 版本后，后端会同时提交纯文本与 HTML；部分邮箱客户端会优先显示 HTML。</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
