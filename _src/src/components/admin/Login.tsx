import { useState } from 'react';
import { AlertTriangle, ArrowLeft, Eye, EyeOff, LockKeyhole, Sparkles } from 'lucide-react';
import { verifyCredentials } from '@/admin/auth';
import { ThemeToggle } from '@/components/ThemeToggle';

export function Login({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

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
            <span className="login-orbit__mark">K.</span>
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

          <p className="login-panel__note">
            <span className="status-dot" aria-hidden="true" />
            Client-side gate + a GitHub token for publishing. Keys stay in this browser.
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
