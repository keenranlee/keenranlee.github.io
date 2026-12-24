import { useEffect, useState } from 'react';
import { beginSession, endSession, hasSession } from '@/admin/auth';
import { backendBase } from '@/lib/backend';
import {
  checkSecuritySession,
  clearSecuritySession,
  getSecuritySession,
  logoutSecurity,
  saveSecuritySession,
  setDeviceId,
} from '@/admin/security';
import { Studio } from '@/components/admin/Studio';

async function backendUrl() {
  try {
    const base = await backendBase();
    if (base) return base.replace(/\/+$/, '');
  } catch {
    // fall through
  }
  return 'https://keenran-api.pages.dev';
}

async function redirectToLogin(backup: boolean, decoy = false) {
  const base = await backendUrl();
  const params = new URLSearchParams();
  if (backup) params.set('backup', '1');
  if (decoy) params.set('decoy', '1');
  const query = params.toString();
  window.location.replace(`${base}/login${query ? `?${query}` : ''}`);
}

export function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    document.title = 'Studio — Private';
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const backupParam =
      new URLSearchParams(window.location.search).get('backup') === '1' ||
      new URLSearchParams(window.location.search).get('recovery') === '1';

    const verify = async (initial: boolean) => {
      if (!getSecuritySession()) {
        clearSecuritySession();
        endSession();
        await redirectToLogin(backupParam, false);
        return;
      }
      try {
        const result = await checkSecuritySession();
        if (cancelled) return;
        if (result.ok) {
          if (!hasSession()) beginSession();
          if (initial) {
            setAuthed(true);
            setChecking(false);
          }
          return;
        }
        clearSecuritySession();
        endSession();
        if (initial) setAuthed(false);
        if (result.reason === 'mismatch') {
          await redirectToLogin(backupParam, true);
          return;
        }
        if (result.reason === 'blocked') {
          window.location.replace('/');
          return;
        }
        await redirectToLogin(backupParam, false);
      } catch {
        // Network blips should not immediately log the owner out; keep Studio mounted.
        if (!hasSession()) beginSession();
        if (initial) {
          setAuthed(true);
          setChecking(false);
        }
      }
    };

    const boot = async () => {
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const hashToken = hash.get('session') || '';
      const hashDevice = hash.get('device') || '';
      if (hashToken) {
        saveSecuritySession(hashToken);
        if (hashDevice) setDeviceId(hashDevice);
        try {
          window.history.replaceState(null, '', `${window.location.pathname}${backupParam ? '?backup=1' : ''}`);
        } catch {
          // ignore
        }
      }
      await verify(true);
      timer = window.setInterval(() => void verify(false), 30_000);
    };

    void boot();
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, []);

  if (checking) {
    return (
      <div className="admin-root">
        <div className="studio-loading">
          <span className="studio-spinner" />
          <p className="mono">CHECKING SECURITY SESSION…</p>
        </div>
      </div>
    );
  }

  if (!authed) return null;

  return (
    <div className="admin-root">
      <Studio
        onLogout={() => {
          if (getSecuritySession()) void logoutSecurity();
          clearSecuritySession();
          endSession();
          setAuthed(false);
          void redirectToLogin(false, false);
        }}
      />
    </div>
  );
}
