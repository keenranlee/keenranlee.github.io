import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  LockKeyhole,
  Sparkles,
} from 'lucide-react';
import { beginSession, verifyCredentials } from '@/admin/auth';
import { clearToken, getToken, saveToken, verifyToken } from '@/admin/github';
import {
  loadOAuthConfig,
  oauthConfigured,
  oauthLoginUrl,
  readOAuthResult,
  saveOAuthConfig,
  type OAuthConfig,
} from '@/admin/oauth';
import { GithubIcon } from '@/components/icons';
import { BrandMark } from '@/components/BrandMark';
import { ThemeToggle } from '@/components/ThemeToggle';

export function Login({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [oauth, setOauth] = useState<OAuthConfig | null>(null);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [clientIdInput, setClientIdInput] = useState('');
  const [proxyInput, setProxyInput] = useState('');
  const [tokenOpen, setTokenOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const showPassword = new URLSearchParams(window.location.search).get('password') === '1';

  const useToken = async (rawToken: string) => {
    const token = rawToken.trim();
    if (!token) {
      setOauthError('Paste a GitHub token first.');
      return;
    }
    setOauthBusy(true);
    setOauthError(null);
    try {
      const info = await verifyToken(token);
      if (info.login !== 'keenranlee') throw new Error(`Token belongs to ${info.login}, not @keenranlee.`);
      saveToken(token, true);
      if (!beginSession()) throw new Error('Your browser blocked session storage.');
      setSuccess(true);
      window.setTimeout(onSuccess, 300);
    } catch (tokenError) {
      setOauthError(tokenError instanceof Error ? tokenError.message : 'Token check failed.');
    } finally {
      setOauthBusy(false);
    }
  };

  const finishOauth = async (token: string) => {
    setOauthBusy(true);
    setOauthError(null);
    try {
      const info = await verifyToken(token);
      if (info.login !== 'keenranlee') {
        clearToken();
        setOauthError('This GitHub account is not @keenranlee. Redirecting to the public site…');
        window.setTimeout(() => {
          window.location.href = '/';
        }, 1600);
        return;
      }
      if (!info.scopes.includes('repo')) {
        throw new Error('GitHub did not grant repository access. Re-authorize and allow the repo scope.');
      }
      saveToken(token, true);
      if (!beginSession()) throw new Error('Your browser blocked session storage.');
      setSuccess(true);
      window.setTimeout(onSuccess, 420);
    } catch (oauthFailure) {
      const message = oauthFailure instanceof Error ? oauthFailure.message : 'GitHub sign-in failed.';
      if (/belongs to|not keenranlee/i.test(message)) {
        clearToken();
        setOauthError('This GitHub account is not @keenranlee. Redirecting to the public site…');
        window.setTimeout(() => {
          window.location.href = '/';
        }, 1600);
      } else {
        setOauthError(message);
      }
    } finally {
      setOauthBusy(false);
    }
  };

  useEffect(() => {
    void loadOAuthConfig().then((config) => {
      setOauth(config);
      setClientIdInput(config.clientId);
      setProxyInput(config.proxyUrl);
      if (!oauthConfigured(config)) setSetupOpen(true);
    });

    const result = readOAuthResult();
    if (result.error) setOauthError(result.error);
    if (result.token) {
      void finishOauth(result.token);
      return;
    }
    // Already have a GitHub token from a previous visit? Reuse it directly —
    // no OAuth account picker and no extra confirmation step.
    const stored = getToken();
    if (stored) void useToken(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const result = await verifyCredentials(username, password);
      if (!result.ok) {
        setError(result.message ?? 'Access denied.');
        return;
      }
      setSuccess(true);
      window.setTimeout(onSuccess, 420);
    } catch {
      setError('The lock jammed. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const saveOauthSetup = () => {
    const next = {
      clientId: clientIdInput.trim(),
      proxyUrl: proxyInput.trim().replace(/\/+$/, ''),
    };
    if (!next.clientId || !next.proxyUrl) {
      setOauthError('Both the OAuth Client ID and the Worker URL are required.');
      return;
    }
    try {
      saveOAuthConfig(next);
      setOauth(next);
      setOauthError(null);
      setSetupOpen(false);
    } catch (setupError) {
      setOauthError(setupError instanceof Error ? setupError.message : 'Could not save OAuth settings.');
    }
  };

  const startGithub = () => {
    if (!oauthConfigured(oauth)) {
      setSetupOpen(true);
      return;
    }
    setOauthError(null);
    window.location.href = oauthLoginUrl(oauth!);
  };

  return (
    <div className="admin-login">
      <div className="admin-login__visual">
        <div className="login-visual__grid" aria-hidden="true" />
        <div className="login-visual__glow" aria-hidden="true" />
        <div className="login-visual__top">
          <span className="mono">KEENRAN STUDIO / PRIVATE</span>
          <span className="mono">EST. 2024</span>
        </div>
        <div className="login-visual__center">
          <div className="login-orbit" aria-hidden="true">
            <span className="login-orbit__ring login-orbit__ring--one" />
            <span className="login-orbit__ring login-orbit__ring--two" />
            <span className="login-orbit__dot" />
            <BrandMark className="login-orbit__mark" />
          </div>
          <h1>
            Welcome
            <br />
            back<span>.</span>
          </h1>
          <p>
            The quiet room behind the website. Drafts, notes and the occasional beautiful mistake
            live here.
          </p>
        </div>
        <div className="login-visual__bottom">
          <span className="mono">BUILT QUIETLY / SHIPPED LOUDLY</span>
          <span className="login-visual__spark">
            <Sparkles size={16} aria-hidden="true" />
            <span className="mono">ACCESS / 01</span>
          </span>
        </div>
      </div>

      <div className="admin-login__panel">
        <div className="login-panel__top">
          <a href="/" className="login-back">
            <ArrowLeft size={14} aria-hidden="true" /> Back to the site
          </a>
          <ThemeToggle />
        </div>

        <div className="login-panel__body">
          <span className="eyebrow">Authorised personnel only</span>
          <h2>Unlock the studio.</h2>
          <p className="login-panel__intro">
            This is the private workshop. If you are not Keenran, the door is the other way.
          </p>

          <div className="login-oauth">
            <button
              type="button"
              className="admin-submit login-oauth__btn"
              onClick={startGithub}
              disabled={oauthBusy || success}
            >
              <GithubIcon size={15} />
              {oauthBusy ? 'Verifying GitHub…' : 'Continue with GitHub'}
            </button>
            <button
              type="button"
              className="login-setup-link"
              onClick={() => setTokenOpen((value) => !value)}
            >
              {tokenOpen ? 'Hide token option' : 'Use an existing GitHub token instead'}
            </button>
            <button
              type="button"
              className="login-setup-link"
              onClick={() => setSetupOpen((value) => !value)}
            >
              {oauthConfigured(oauth) ? 'GitHub login settings' : 'Set up GitHub login'}
            </button>

            {tokenOpen && (
              <div className="login-oauth-setup">
                <p>
                  Paste the token once. It is remembered in this browser and reused automatically
                  next time, so the studio will not ask which account to use again.
                </p>
                <label className="admin-field">
                  <span className="admin-label">GitHub token (repo / site-data contents)</span>
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(event) => setTokenInput(event.target.value)}
                    placeholder="github_pat_…"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <button
                  type="button"
                  className="admin-btn admin-btn--tiny admin-btn--primary"
                  onClick={() => void useToken(tokenInput)}
                  disabled={oauthBusy}
                >
                  {oauthBusy ? 'Checking…' : 'Use this token & remember'}
                </button>
              </div>
            )}

            {oauthError && (
              <p className="admin-error" role="alert">
                <AlertTriangle size={14} aria-hidden="true" />
                {oauthError}
              </p>
            )}

            {setupOpen && (
              <div className="login-oauth-setup">
                <p>
                  Create an OAuth App and add
                  <code> https://your-worker.workers.dev/callback</code> under
                  <strong> Redirect URIs</strong> (the 2026 name for the old callback field),
                  deploy the included Worker with the Client ID + Secret, then paste the public
                  values here.
                </p>
                <p>
                  You click <strong>Authorize</strong> on github.com once. No code is typed.
                </p>
                <label className="admin-field">
                  <span className="admin-label">OAuth Client ID</span>
                  <input
                    type="text"
                    value={clientIdInput}
                    onChange={(event) => setClientIdInput(event.target.value)}
                    placeholder="Iv1.…"
                    spellCheck={false}
                  />
                </label>
                <label className="admin-field">
                  <span className="admin-label">OAuth Worker URL</span>
                  <input
                    type="text"
                    value={proxyInput}
                    onChange={(event) => setProxyInput(event.target.value)}
                    placeholder="https://keenran-oauth.workers.dev"
                    spellCheck={false}
                  />
                </label>
                <button type="button" className="admin-btn admin-btn--tiny admin-btn--primary" onClick={saveOauthSetup}>
                  Save on this device
                </button>
              </div>
            )}

            {showPassword && <div className="login-divider"><span>emergency password</span></div>}
          </div>

          {showPassword ? (
            <form className="login-form" onSubmit={submit}>
              <label className="admin-field">
                <span className="admin-label">Username</span>
                <input
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  required
                />
              </label>

              <label className="admin-field">
                <span className="admin-label">Password</span>
                <span className="password-field">
                  <input
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="password-field__toggle"
                    onClick={() => setShow((value) => !value)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                  >
                    {show ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                  </button>
                </span>
              </label>

              {error && (
                <p className="admin-error" role="alert">
                  <AlertTriangle size={14} aria-hidden="true" />
                  {error}
                </p>
              )}

              <button type="submit" className="admin-submit" disabled={loading || success}>
                <LockKeyhole size={15} aria-hidden="true" />
                {success ? 'Unlocked. Welcome.' : loading ? 'Checking…' : 'Enter the studio'}
              </button>
            </form>
          ) : (
            <p className="login-owner-note">
              <GithubIcon size={14} aria-hidden="true" />
              <span>
                Only the <strong>@keenranlee</strong> GitHub account can open this studio. Click
                Continue with GitHub, approve once, and every studio feature is available — no PAT
                to copy.
              </span>
            </p>
          )}

          <p className="login-panel__note">
            <span className="status-dot" aria-hidden="true" />
            GitHub authorisation is the only door. The token stays in this browser.
          </p>
        </div>

        <div className="login-panel__footer mono">
          <span>KEENRAN.OS / STUDIO</span>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </div>
    </div>
  );
}
