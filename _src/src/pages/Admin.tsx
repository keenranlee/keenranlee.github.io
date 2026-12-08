import { useEffect, useState } from 'react';
import { hasSession, endSession } from '@/admin/auth';
import { Login } from '@/components/admin/Login';
import { Studio } from '@/components/admin/Studio';

export function AdminPage() {
  const [authed, setAuthed] = useState(() => hasSession());

  useEffect(() => {
    document.title = 'Studio — Private';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
  }, []);

  useEffect(() => {
    if (!authed) return;
    const interval = window.setInterval(() => {
      if (!hasSession()) setAuthed(false);
    }, 30_000);
    return () => window.clearInterval(interval);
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
          endSession();
          setAuthed(false);
        }}
      />
    </div>
  );
}
