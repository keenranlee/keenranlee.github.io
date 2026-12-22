import { useEffect, useState } from 'react';
import { hasSession, endSession } from '@/admin/auth';
import { checkSecuritySession, clearSecuritySession, getSecuritySession, logoutSecurity } from '@/admin/security';
import { Login } from '@/components/admin/Login';
import { Studio } from '@/components/admin/Studio';

function initialAuthed() {
  if (!hasSession()) return false;
  // Every admin session must be backed by the Worker-issued security session.
  if (!getSecuritySession()) {
    endSession();
    return false;
  }
  return true;
}

export function AdminPage() {
  const [authed, setAuthed] = useState(initialAuthed);

  useEffect(() => {
    document.title = 'Studio — Private';
  }, []);

  useEffect(() => {
    if (!authed) return;
    let cancelled = false;
    const verify = async () => {
      if (!hasSession() || !getSecuritySession()) {
        clearSecuritySession();
        endSession();
        setAuthed(false);
        return;
      }
      try {
        const result = await checkSecuritySession();
        if (!result.ok && !cancelled) {
          clearSecuritySession();
          endSession();
          if (result.reason === 'mismatch') {
            window.location.replace('/admin.html?decoy=1');
            return;
          }
          if (result.reason === 'blocked') {
            window.location.replace('/');
            return;
          }
          setAuthed(false);
        }
      } catch {
        // Network blips should not immediately log the owner out; the next poll retries.
      }
    };
    void verify();
    const interval = window.setInterval(() => {
      if (!hasSession() || !getSecuritySession()) {
        clearSecuritySession();
        endSession();
        setAuthed(false);
      } else {
        void verify();
      }
    }, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [authed]);

  if (!authed) {
    return (
      <div className="admin-root">
        <Login
          onSuccess={() => {
            setAuthed(true);
            window.scrollTo({ top: 0 });
          }}
        />
      </div>
    );
  }

  return (
    <div className="admin-root">
      <Studio
        onLogout={() => {
          if (getSecuritySession()) void logoutSecurity();
          clearSecuritySession();
          endSession();
          setAuthed(false);
        }}
      />
    </div>
  );
}
