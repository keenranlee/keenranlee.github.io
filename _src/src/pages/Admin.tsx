import { useEffect, useState } from 'react';
import { beginSession, endSession, hasSession } from '@/admin/auth';
import { backendBase } from '@/lib/backend';
import { ADMIN_URL, isCustomDomainHost, studioHomeHref } from '@/lib/domains';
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
  return isCustomDomainHost() ? ADMIN_URL : 'https://keenran-api.pages.dev';
}

async function redirectToLogin(decoy = false) {
  const base = await backendUrl();
  window.location.replace(`${base}/login${decoy ? '?decoy=1' : ''}`);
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

    const verify = async (initial: boolean) => {
      if (!getSecuritySession()) {
        clearSecuritySession();
        endSession();
        await redirectToLogin(false);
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
          await redirectToLogin(true);
          return;
        }
        if (result.reason === 'blocked') {
          window.location.replace(studioHomeHref());
          return;
        }
        await redirectToLogin(false);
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
          window.history.replaceState(null, '', window.location.pathname);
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
          void redirectToLogin(false);
        }}
      />
    </div>
  );
}
