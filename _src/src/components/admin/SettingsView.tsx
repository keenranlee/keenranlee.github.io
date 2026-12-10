import {
  AlertTriangle,
  Check,
  ClipboardCheck,
  Download,
  ExternalLink,
  KeyRound,
  Languages,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
import {
  clearTranslateKey,
  getTranslateConfig,
  saveTranslateConfig,
  setTranslateRuntime,
} from '@/admin/translate';
import {
  loadStudioPrivateData,
  privateRepoName,
  saveStudioPrivateData,
} from '@/admin/private-data';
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
  const [translateKey, setTranslateKey] = useState('');
  const [showTranslateKey, setShowTranslateKey] = useState(false);
  const [translateSaved, setTranslateSaved] = useState(() => getTranslateConfig().hasKey);
  const [translateEndpoint, setTranslateEndpoint] = useState(() => getTranslateConfig().endpoint);
  const [translateModel, setTranslateModel] = useState(() => getTranslateConfig().model);
  const [privateBusy, setPrivateBusy] = useState(false);
  const current = getToken();

  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    void loadStudioPrivateData(current)
      .then((data) => {
        if (cancelled || !data?.translation) return;
        const translation = data.translation;
        if (translation.endpoint) setTranslateEndpoint(translation.endpoint);
        if (translation.model) setTranslateModel(translation.model);
        if (translation.key) {
          setTranslateRuntime(translation);
          setTranslateSaved(true);
        }
      })
      .catch(() => {
        // The private repo is optional; local settings still work.
      });
    return () => {
      cancelled = true;
    };
  }, [current]);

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

  const saveTranslation = async () => {
    if (!translateKey.trim() && !translateSaved) {
      notify('Paste an API key first.', 'error');
      return;
    }
    setPrivateBusy(true);
    let storedPrivately = false;
    try {
      if (current) {
        try {
          const existing = (await loadStudioPrivateData(current)) ?? {};
          await saveStudioPrivateData(
            {
              ...existing,
              translation: {
                endpoint: translateEndpoint.trim(),
                model: translateModel.trim(),
                key: translateKey.trim() || existing.translation?.key || '',
              },
            },
            current,
          );
          storedPrivately = true;
        } catch (privateError) {
          notify(
            privateError instanceof Error
              ? `Private repo: ${privateError.message} Falling back to this browser.`
              : 'Private repo unavailable. Falling back to this browser.',
            'error',
          );
        }
      }
      saveTranslateConfig(
        {
          endpoint: translateEndpoint,
          model: translateModel,
          key: translateKey,
        },
        { persistKey: !storedPrivately },
      );
      setTranslateKey('');
      setTranslateSaved(true);
      notify(
        storedPrivately
          ? `Translation settings saved to ${privateRepoName()}.`
          : 'Translation API settings saved in this browser.',
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save translation settings.', 'error');
    } finally {
      setPrivateBusy(false);
    }
  };

  const removeTranslation = () => {
    clearTranslateKey();
    setTranslateKey('');
    setTranslateSaved(false);
    notify('Translation API key removed from this browser.');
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

          <section className="admin-card settings-translate">
            <div className="admin-card__head">
              <div>
                <span className="eyebrow eyebrow--small">TRANSLATION / AI</span>
                <h2>One-click translate.</h2>
              </div>
              <Languages size={18} color="var(--muted)" />
            </div>
            <p>
              Used only when you press Translate in the editor. Any OpenAI-compatible endpoint works;
              DeepSeek is the default. The key stays in this browser and is never committed.
            </p>
            <label className="admin-field">
              <span className="admin-label">API endpoint</span>
              <input
                className="admin-input"
                value={translateEndpoint}
                onChange={(event) => setTranslateEndpoint(event.target.value)}
                placeholder="https://api.deepseek.com/chat/completions"
                spellCheck={false}
              />
            </label>
            <label className="admin-field">
              <span className="admin-label">Model</span>
              <input
                className="admin-input"
                value={translateModel}
                onChange={(event) => setTranslateModel(event.target.value)}
                placeholder="deepseek-chat"
                spellCheck={false}
              />
            </label>
            <label className="admin-field">
              <span className="admin-label">API key</span>
              <span className="password-field">
                <input
                  type={showTranslateKey ? 'text' : 'password'}
                  value={translateKey}
                  onChange={(event) => setTranslateKey(event.target.value)}
                  placeholder={translateSaved ? 'Saved — paste a new key to replace it' : 'sk-…'}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="password-field__toggle"
                  onClick={() => setShowTranslateKey((value) => !value)}
                  aria-label={showTranslateKey ? 'Hide API key' : 'Show API key'}
                >
                  {showTranslateKey ? 'HIDE' : 'SHOW'}
                </button>
              </span>
            </label>
            <div className="settings-translate__actions">
              <button type="button" className="admin-btn admin-btn--primary" onClick={saveTranslation} disabled={privateBusy}>
                {privateBusy ? <RefreshCw size={14} className="spin" /> : <KeyRound size={14} />}
                {privateBusy ? 'Saving…' : 'Save translation settings'}
              </button>
              {translateSaved && (
                <button type="button" className="admin-btn admin-btn--ghost" onClick={removeTranslation}>
                  Remove key
                </button>
              )}
            </div>
            <span className={`admin-status ${translateSaved ? 'is-online' : 'is-offline'}`}>
              <span className="status-dot" /> {translateSaved ? 'AI translation ready' : 'Free EN ↔ 简中 fallback'}
            </span>
            <p className="admin-hint">
              Without a key, English ↔ Simplified Chinese uses a free public translation service.
              Cantonese translation needs an AI key. With a GitHub token, the key is stored in the
              private <code>{privateRepoName()}</code> repo and read into memory on demand — not
              written to localStorage.
            </p>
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
