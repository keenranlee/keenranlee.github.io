import {
  ArrowUpRight,
  BookOpen,
  FileText,
  PenLine,
  Plus,
  Settings,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import type { DraftPost, Post } from '@/types';
import { getTranslation, postReadingTime, postUrl } from '@/lib/posts';
import { formatDateForAdmin, preferredLang, relativeTime, titleOf } from '@/admin/utils';
import { AdminPageHead } from '@/components/admin/AdminUI';
import { GithubIcon } from '@/components/icons';
import { coverStyle } from '@/lib/posts';

interface DashboardProps {
  posts: Post[];
  drafts: DraftPost[];
  source: 'github' | 'pages';
  updatedAt: string;
  tokenReady: boolean;
  onOpenPost: (post: Post) => void;
  onOpenDraft: (draft: DraftPost) => void;
  onNew: () => void;
  onImport: () => void;
  onSettings: () => void;
  onPosts: () => void;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Still awake, Keenran?';
  if (hour < 12) return 'Good morning, Keenran.';
  if (hour < 18) return 'Good afternoon, Keenran.';
  return 'Good evening, Keenran.';
}

export function Dashboard({
  posts,
  drafts,
  source,
  updatedAt,
  tokenReady,
  onOpenPost,
  onOpenDraft,
  onNew,
  onImport,
  onSettings,
  onPosts,
}: DashboardProps) {
  const languages = new Set(posts.flatMap((post) => Object.keys(post.translations))).size;
  const newDrafts = drafts.filter((draft) => !draft.originalSlug);
  const editedPosts = drafts.filter((draft) => draft.originalSlug);
  const recent = posts.slice(0, 5);

  return (
    <div className="admin-view dashboard-view">
      <AdminPageHead
        eyebrow="Overview / private studio"
        title={greeting()}
        subtitle="This is where the quiet work happens. Draft something, import an old note, or just check that the lights are still on."
        actions={
          <>
            <button type="button" className="admin-btn admin-btn--ghost" onClick={onImport}>
              <UploadCloud size={15} /> Import
            </button>
            <button type="button" className="admin-btn admin-btn--primary" onClick={onNew}>
              <Plus size={15} /> New note
            </button>
          </>
        }
      />

      <div className="dashboard-status-row">
        <span className={`admin-status ${tokenReady ? 'is-online' : 'is-offline'}`}>
          <span className="status-dot" /> {tokenReady ? 'GitHub publishing ready' : 'Draft mode — no publishing token'}
        </span>
        <span className="mono dashboard-sync">
          {source === 'github' ? 'SIGNED SOURCE / GITHUB API' : 'SIGNED SOURCE / GITHUB PAGES'} · SYNCED {relativeTime(updatedAt)}
        </span>
      </div>

      <div className="dashboard-stats">
        <button type="button" className="dash-stat" onClick={onPosts}>
          <span className="dash-stat__icon"><FileText size={18} /></span>
          <span className="dash-stat__value">{String(posts.length).padStart(2, '0')}</span>
          <span className="dash-stat__label mono">LIVE NOTES</span>
          <span className="dash-stat__foot">Read on the site <ArrowUpRight size={12} /></span>
        </button>

        <button type="button" className="dash-stat" onClick={() => (drafts[0] ? onOpenDraft(drafts[0]) : onNew())}>
          <span className="dash-stat__icon"><PenLine size={18} /></span>
          <span className="dash-stat__value">{String(drafts.length).padStart(2, '0')}</span>
          <span className="dash-stat__label mono">LOCAL DRAFTS</span>
          <span className="dash-stat__foot">{newDrafts.length} new · {editedPosts.length} edits</span>
        </button>

        <div className="dash-stat dash-stat--static">
          <span className="dash-stat__icon"><Sparkles size={18} /></span>
          <span className="dash-stat__value">{String(languages || 2).padStart(2, '0')}</span>
          <span className="dash-stat__label mono">LANGUAGES</span>
          <span className="dash-stat__foot">EN / 粵語</span>
        </div>

        <div className="dash-stat dash-stat--static dash-stat--accent">
          <span className="dash-stat__icon"><GithubIcon size={18} /></span>
          <span className="dash-stat__value dash-stat__value--small">{tokenReady ? 'LIVE' : 'SETUP'}</span>
          <span className="dash-stat__label mono">PUBLISHING</span>
          <button type="button" className="dash-stat__foot dash-stat__link" onClick={onSettings}>
            {tokenReady ? 'Manage token' : 'Connect GitHub'} <ArrowUpRight size={12} />
          </button>
        </div>
      </div>

      <div className="dashboard-grid">
        <section className="admin-card dashboard-recent">
          <div className="admin-card__head">
            <div>
              <span className="eyebrow eyebrow--small">RECENTLY WRITTEN</span>
              <h2>Latest notes</h2>
            </div>
            <button type="button" className="admin-btn admin-btn--tiny admin-btn--ghost" onClick={onPosts}>
              All notes <ArrowUpRight size={12} />
            </button>
          </div>

          {recent.length === 0 ? (
            <div className="dashboard-empty">
              <BookOpen size={22} />
              <p>No notes yet. The first one is always the hardest.</p>
              <button type="button" className="admin-btn admin-btn--primary" onClick={onNew}>
                <Plus size={14} /> Write the first note
              </button>
            </div>
          ) : (
            <div className="recent-list">
              {recent.map((post, index) => {
                const draft = drafts.find((item) => item.originalSlug === post.slug);
                const shown = draft ?? post;
                const lang = preferredLang(shown);
                return (
                  <button type="button" key={post.slug} className="recent-row" onClick={() => onOpenPost(post)}>
                    <span className="recent-row__number mono">{String(index + 1).padStart(2, '0')}</span>
                    <span className="recent-row__thumb" style={coverStyle(shown.cover)} />
                    <span className="recent-row__body">
                      <strong>{titleOf(shown)}</strong>
                      <span className="mono">
                        {formatDateForAdmin(shown.date)} · {postReadingTime(shown, lang)} MIN · {draft ? 'DRAFT EDIT' : 'LIVE'}
                      </span>
                    </span>
                    <span className="recent-row__lang mono">{Object.keys(shown.translations).join(' / ')}</span>
                    <span className="recent-row__arrow"><ArrowUpRight size={14} /></span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="dashboard-side">
          <section className="admin-card connection-card">
            <div className="connection-card__top">
              <span className="eyebrow eyebrow--small">PIPELINE</span>
              <GithubIcon size={18} />
            </div>
            <h2>{tokenReady ? 'GitHub connected.' : 'Not publishing yet.'}</h2>
            <p>
              {tokenReady
                ? 'Notes are committed to the main branch and go live without a rebuild.'
                : 'Add a fine-grained GitHub token in settings to publish notes and upload images.'}
            </p>
            <div className="connection-card__target">
              <span className="mono">TARGET</span>
              <strong>keenranlee.github.io</strong>
              <span className="mono">BRANCH / main · posts.json</span>
            </div>
            <button type="button" className="admin-btn admin-btn--ghost connection-card__button" onClick={onSettings}>
              <Settings size={14} /> {tokenReady ? 'Publishing settings' : 'Connect GitHub'}
            </button>
          </section>

          <section className="admin-card next-card">
            <span className="eyebrow eyebrow--small">NEXT / NOTES TO SELF</span>
            <ul>
              <li><span className="next-card__dot" /> Fill in X / Bilibili / TikTok links</li>
              <li><span className="next-card__dot" /> Add an RSS feed</li>
              <li><span className="next-card__dot" /> Move old PMSS notes across</li>
              <li><span className="next-card__dot" /> Sleep before 3am. Maybe.</li>
            </ul>
            <a href="/" target="_blank" rel="noreferrer" className="next-card__link">
              <ArrowUpRight size={13} /> Open the live site
            </a>
          </section>
        </aside>
      </div>

      <div className="dashboard-foot mono">
        <span>KEENRAN STUDIO / {new Date().getFullYear()}</span>
        <span>{posts.length} notes · {drafts.length} local drafts · all systems curious</span>
      </div>
    </div>
  );
}
