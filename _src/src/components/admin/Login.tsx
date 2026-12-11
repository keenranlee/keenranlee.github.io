import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  LockKeyhole,
  Sparkles,
} from 'lucide-react';
import { beginSession, verifyCredentials } from '@/admin/auth';
import { clearToken, saveToken, verifyToken } from '@/admin/github';
import {
  loadOAuthConfig,
  oauthConfigured,
  pollDeviceToken,
  saveOAuthConfig,
  startDeviceFlow,
  type DeviceCode,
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
  const [device, setDevice] = useState<DeviceCode | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [clientIdInput, setClientIdInput] = useState('');
  const [proxyInput, setProxyInput] = useState('');
  const showPassword = new URLSearchParams(window.location.search).get('password') === '1';

  useEffect(() => {
    void loadOAuthConfig().then((config) => {
      setOauth(config);
      setClientIdInput(config.clientId);
      setProxyInput(config.proxyUrl);
      if (!oauthConfigured(config)) setSetupOpen(true);
    });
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

  const startGithub = async () => {
    if (!oauthConfigured(oauth)) {
      setSetupOpen(true);
      return;
    }
    if (oauthBusy) return;
    setOauthBusy(true);
    setOauthError(null);
    setError(null);
    try {
      const nextDevice = await startDeviceFlow(oauth!);
      setDevice(nextDevice);
      const token = await pollDeviceToken(oauth!, nextDevice);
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
      setDevice(null);
    } finally {
      setOauthBusy(false);
    }
  };

  const copyDeviceCode = async () => {
    if (!device) return;
    await navigator.clipboard?.writeText(device.user_code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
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
              {oauthBusy ? 'Waiting for GitHub…' : 'Continue with GitHub'}
            </button>
            <button
              type="button"
              className="login-setup-link"
              onClick={() => setSetupOpen((value) => !value)}
            >
              {oauthConfigured(oauth) ? 'GitHub login settings' : 'Set up GitHub login'}
            </button>

            {device && (
              <div className="login-device">
                <p>
                  Open{' '}
                  <a href={device.verification_uri} target="_blank" rel="noreferrer">
                    {device.verification_uri} <ExternalLink size={11} />
                  </a>{' '}
                  and enter:
                </p>
                <strong className="login-device__code">{device.user_code}</strong>
                <button type="button" className="admin-btn admin-btn--tiny admin-btn--ghost" onClick={copyDeviceCode}>
                  {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                  {copiedCode ? 'Copied' : 'Copy code'}
                </button>
                <span className="login-device__wait mono">
                  <span className="status-dot" /> Waiting for GitHub authorization…
                </span>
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
                  Create a GitHub OAuth App with Device Flow enabled, deploy the included Worker,
                  then paste both values. They are public configuration, not secrets.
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
                Only the <strong>@keenranlee</strong> GitHub account can open this studio. After
                authorization, every studio feature is available — no PAT to copy.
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
