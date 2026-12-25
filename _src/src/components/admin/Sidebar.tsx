import {
  AudioLines,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Mail,
  PenLine,
  Radio,
  Send,
  Settings,
  ShieldCheck,
  UploadCloud,
  Users,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { BrandMark } from '@/components/BrandMark';
import { isCustomDomainHost, STUDIO_URL } from '@/lib/domains';
import { cx } from '@/lib/utils';

export type AdminView = 'dashboard' | 'posts' | 'import' | 'site' | 'security' | 'archive' | 'inbox' | 'mail' | 'tts' | 'settings';

interface SidebarProps {
  view: AdminView;
  editing: boolean;
  postCount: number;
  draftCount: number;
  tokenReady: boolean;
  onNavigate: (view: AdminView) => void;
  onNew: () => void;
  onLogout: () => void;
}

export function Sidebar({
  view,
  editing,
  postCount,
  draftCount,
  tokenReady,
  onNavigate,
  onNew,
  onLogout,
}: SidebarProps) {
  const nav = [
    { key: 'dashboard' as const, label: 'Overview', icon: LayoutDashboard },
    { key: 'posts' as const, label: 'Notes', icon: FileText, count: postCount },
    { key: 'import' as const, label: 'Word import', icon: UploadCloud },
    { key: 'site' as const, label: 'Site & music', icon: Radio },
    { key: 'security' as const, label: 'Security', icon: ShieldCheck },
    { key: 'archive' as const, label: 'User archive', icon: Users },
    { key: 'inbox' as const, label: 'Messages', icon: Mail },
    { key: 'mail' as const, label: 'Email', icon: Send },
    { key: 'tts' as const, label: 'TTS', icon: AudioLines },
    { key: 'settings' as const, label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="studio-sidebar">
      <div className="sidebar-brand">
        <BrandMark className="sidebar-brand__mark" />
        <div>
          <strong>KEENRAN STUDIO</strong>
          <span className="mono">PRIVATE / {editing ? 'EDITING' : 'IDLE'}</span>
        </div>
      </div>

      <button type="button" className="sidebar-new" onClick={onNew}>
        <PenLine size={15} aria-hidden="true" />
        <span>New note</span>
        <span className="sidebar-new__plus" aria-hidden="true">+</span>
      </button>

      <nav className="sidebar-nav" aria-label="Studio">
        {nav.map((item) => {
          const Icon = item.icon;
          const active = view === item.key && !(editing && item.key === 'posts');
          return (
            <button
              key={item.key}
              type="button"
              className={cx('sidebar-link', active && 'is-active')}
              onClick={() => onNavigate(item.key)}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
              <span>{item.label}</span>
              {typeof item.count === 'number' && <em>{item.count}</em>}
            </button>
          );
        })}
        {draftCount > 0 && (
          <button type="button" className="sidebar-link sidebar-link--draft" onClick={() => onNavigate('posts')}>
            <span className="sidebar-link__dot" aria-hidden="true" />
            <span>Local drafts</span>
            <em>{draftCount}</em>
          </button>
        )}
      </nav>

      <div className="sidebar-links">
        <a href={isCustomDomainHost() ? `${STUDIO_URL}/` : '/'} target="_blank" rel="noreferrer">
          <ExternalLink size={14} aria-hidden="true" /> View live site
        </a>
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-status">
          <span className={cx('status-dot', !tokenReady && 'status-dot--dim')} aria-hidden="true" />
          <div>
            <strong>{tokenReady ? 'GitHub connected' : 'Drafts only'}</strong>
            <span className="mono">{tokenReady ? 'PUBLISHING READY' : 'ADD A TOKEN'}</span>
          </div>
        </div>
        <div className="sidebar-account">
          <div>
            <span className="mono">SIGNED IN AS</span>
            <strong>@keenranlee</strong>
          </div>
          <ThemeToggle />
          <button type="button" className="sidebar-logout" onClick={onLogout} aria-label="Lock studio" title="Lock studio">
            <LogOut size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
