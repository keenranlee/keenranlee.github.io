import {
  AlertTriangle,
  Check,
  ClipboardCheck,
  Download,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { DraftPost, Post } from '@/types';
import {
  clearToken,
  getToken,
  maskToken,
  REPO_BRANCH,
  REPO_NAME,
  saveToken,
  tokenStorageKind,
  verifyToken,
} from '@/admin/github';
import { downloadFile, utcDate } from '@/lib/utils';
import { AdminPageHead, ConfirmDialog } from '@/components/admin/AdminUI';
import { GithubIcon } from '@/components/icons';

interface SettingsViewProps {
  tokenReady: boolean;
  posts: Post[];
  drafts: DraftPost[];
  updatedAt: string;
  onTokenChange: () => void;
  onClearDrafts: () => void;
  onRefresh: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function SettingsView({
  tokenReady,
  posts,
  drafts,
  updatedAt,
  onTokenChange,
  onClearDrafts,
  onRefresh,
  notify,
}: SettingsViewProps) {
  const [tokenInput, setTokenInput] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [confirmClearDrafts, setConfirmClearDrafts] = useState(false);
  const current = getToken();

  const save = async () => {
    if (!tokenInput.trim()) {
      notify('Paste a GitHub token first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const info = await verifyToken(tokenInput);
      saveToken(tokenInput, remember);
      setTokenInput('');
      onTokenChange();
      notify(`Connected as ${info.login}. Publishing is ready.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not verify that token.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    clearToken();
    onTokenChange();
    notify('GitHub token removed from this browser.');
  };

  return (
    <div className="admin-view settings-view">
      <AdminPageHead
        eyebrow="Settings / private studio"
        title="Keys, backups & buttons."
        subtitle="The token stays in this browser. The published content stays in your GitHub repo."
      />

      <div className="settings-grid">
        <section className="admin-card settings-token">
          <div className="admin-card__head">
            <div>
              <span className="eyebrow eyebrow--small">GITHUB / PUBLISHING</span>
              <h2>Repository connection</h2>
            </div>
            <span className={`admin-status ${tokenReady ? 'is-online' : 'is-offline'}`}>
              <span className="status-dot" /> {tokenReady ? 'Connected' : 'Not connected'}
            </span>
          </div>

          <div className="token-current">
            <span className="token-current__icon"><GithubIcon size={20} /></span>
            <div>
              <span className="mono">CURRENT TOKEN</span>
              <strong>{current ? maskToken(current) : 'No token saved'}</strong>
              <em className="mono">{tokenStorageKind() === 'local' ? 'Remembered on this device' : tokenStorageKind() === 'session' ? 'This browser session only' : 'Publishing is disabled'}</em>
            </div>
            {current && (
              <button type="button" className="admin-btn admin-btn--tiny admin-btn--ghost" onClick={remove}>
                Remove
              </button>
            )}
          </div>

          <div className="token-form">
            <label className="admin-field">
              <span className="admin-label">Fine-grained GitHub token</span>
              <span className="password-field">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={tokenInput}
                  onChange={(event) => setTokenInput(event.target.value)}
                  placeholder={current ? 'Paste a new token to replace the current one' : 'github_pat_…'}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="password-field__toggle"
                  onClick={() => setShowToken((value) => !value)}
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                >
                  {showToken ? 'HIDE' : 'SHOW'}
                </button>
              </span>
            </label>
            <label className="admin-check">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              <span>Remember on this device</span>
            </label>
            <button type="button" className="admin-btn admin-btn--primary" onClick={save} disabled={busy}>
              <KeyRound size={14} /> {busy ? 'Verifying…' : current ? 'Verify & replace token' : 'Connect GitHub'}
            </button>
          </div>

          <div className="token-help">
            <ShieldCheck size={15} />
            <div>
              <strong>Use a fine-grained token, not a full-access classic token.</strong>
              <p>
                Create one for <code>keenranlee/{REPO_NAME}</code> with <strong>Contents: Read and write</strong>.
                The token is stored locally and sent only to <code>api.github.com</code>. It is never committed to the site.
              </p>
              <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
                Create a fine-grained token <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </section>

        <aside className="settings-side">
          <section className="admin-card settings-repo">
            <span className="eyebrow eyebrow--small">TARGET</span>
            <h2>{REPO_NAME}</h2>
            <div className="settings-repo__row mono">
              <span>BRANCH</span><strong>{REPO_BRANCH}</strong>
            </div>
            <div className="settings-repo__row mono">
              <span>CONTENT</span><strong>/posts.json</strong>
            </div>
            <div className="settings-repo__row mono">
              <span>UPDATED</span><strong>{new Date(updatedAt).toLocaleDateString('en-GB')}</strong>
            </div>
            <a href={`https://github.com/keenranlee/${REPO_NAME}`} target="_blank" rel="noreferrer" className="settings-repo__link">
              <GithubIcon size={14} /> Open repository <ExternalLink size={12} />
            </a>
            <button type="button" className="admin-btn admin-btn--ghost settings-repo__refresh" onClick={onRefresh}>
              <RefreshCw size={14} /> Reload from GitHub
            </button>
          </section>

          <section className="admin-card settings-backup">
            <span className="eyebrow eyebrow--small">BACKUP / LOCAL</span>
            <h2>Do not lose the work.</h2>
            <p>Download a snapshot of the public notes or the unpublished local drafts before doing anything dramatic.</p>
            <button
              type="button"
              className="admin-btn admin-btn--ghost"
              onClick={() => {
                downloadFile(`keenran-posts-${utcDate()}.json`, JSON.stringify({ updatedAt, posts }, null, 2), 'application/json');
                notify('Posts backup downloaded.');
              }}
            >
              <Download size={14} /> Export posts.json
            </button>
            <button
              type="button"
              className="admin-btn admin-btn--ghost"
              onClick={() => {
                downloadFile(`keenran-drafts-${utcDate()}.json`, JSON.stringify(drafts, null, 2), 'application/json');
                notify('Draft backup downloaded.');
              }}
              disabled={drafts.length === 0}
            >
              <Download size={14} /> Export drafts
            </button>
          </section>

          <section className="admin-card settings-danger">
            <span className="eyebrow eyebrow--small">DANGER ZONE</span>
            <h2>Local cleanup.</h2>
            <p>Clearing drafts only affects this browser. Live notes stay on GitHub.</p>
            <button type="button" className="admin-btn admin-btn--danger" onClick={() => setConfirmClearDrafts(true)} disabled={drafts.length === 0}>
              <Trash2 size={14} /> Clear all local drafts
            </button>
          </section>

          <div className="settings-note">
            <AlertTriangle size={15} />
            <p>
              This studio is a static page with a client-side password gate. Treat the GitHub token as the real key.
              Your password is stored only as a PBKDF2 hash; the token never appears in the public JavaScript.
            </p>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmClearDrafts}
        title="Clear all local drafts?"
        body="Any unsaved ideas in this browser will disappear. Published notes are not affected."
        confirmLabel="Clear drafts"
        onConfirm={() => {
          onClearDrafts();
          setConfirmClearDrafts(false);
          notify('Local drafts cleared.');
        }}
        onCancel={() => setConfirmClearDrafts(false)}
      />
    </div>
  );
}
