import {
  ArrowUpRight,
  FileText,
  MessageSquare,
  PenLine,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { DraftPost, Post } from '@/types';
import { coverStyle, getTranslation, postUrl } from '@/lib/posts';
import { formatDateForAdmin, preferredLang, relativeTime, titleOf } from '@/admin/utils';
import { AdminEmpty, AdminPageHead } from '@/components/admin/AdminUI';
import { cx } from '@/lib/utils';

type Filter = 'all' | 'live' | 'drafts';

interface Item {
  kind: 'live' | 'new-draft';
  post: Post;
  display: Post;
  draft?: DraftPost;
  sortDate: string;
}

interface PostsViewProps {
  posts: Post[];
  drafts: DraftPost[];
  onOpenPost: (post: Post) => void;
  onOpenDraft: (draft: DraftPost) => void;
  onNew: () => void;
  onImport: () => void;
  onDeletePost: (post: Post) => void;
  onDeleteDraft: (draft: DraftPost) => void;
  onViewComments: (post: Post) => void;
}

export function PostsView({
  posts,
  drafts,
  onOpenPost,
  onOpenDraft,
  onNew,
  onImport,
  onDeletePost,
  onDeleteDraft,
  onViewComments,
}: PostsViewProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const items = useMemo<Item[]>(() => {
    const live = posts.map<Item>((post) => {
      const draft = drafts.find((item) => item.originalSlug === post.slug);
      const display = draft ?? post;
      return {
        kind: 'live',
        post,
        display,
        draft,
        sortDate: draft?.savedAt ?? post.date,
      };
    });

    const newDrafts = drafts
      .filter((draft) => !draft.originalSlug)
      .map<Item>((draft) => ({
        kind: 'new-draft',
        post: draft,
        display: draft,
        draft,
        sortDate: draft.savedAt,
      }));

    return [...newDrafts, ...live].sort((a, b) => +new Date(b.sortDate) - +new Date(a.sortDate));
  }, [posts, drafts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'live' && item.kind !== 'live') return false;
      if (filter === 'drafts' && !item.draft) return false;
      if (!q) return true;
      const haystack = `${titleOf(item.display)} ${item.display.slug} ${item.display.tags.join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [items, filter, query]);

  const openItem = (item: Item) => {
    if (item.kind === 'live') onOpenPost(item.post);
    else if (item.draft) onOpenDraft(item.draft);
  };

  return (
    <div className="admin-view posts-view">
      <AdminPageHead
        eyebrow="The archive / all notes"
        title="Notes & drafts."
        subtitle="Edit a live note, finish a local draft, or import something old and make it new again."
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

      <div className="posts-toolbar">
        <div className="admin-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search notes, slugs, tags…"
            aria-label="Search notes"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
              <X size={14} />
            </button>
          )}
        </div>
        <div className="posts-tabs" role="group" aria-label="Filter notes">
          {(
            [
              ['all', 'All'],
              ['live', 'Live'],
              ['drafts', 'Drafts'],
            ] as Array<[Filter, string]>
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={cx('posts-tab', filter === value && 'is-active')}
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
            >
              {label}
              <span>
                {value === 'all'
                  ? items.length
                  : value === 'live'
                    ? items.filter((item) => item.kind === 'live').length
                    : items.filter((item) => item.draft).length}
              </span>
            </button>
          ))}
        </div>
        <span className="posts-count mono">{String(filtered.length).padStart(2, '0')} RESULTS</span>
      </div>

      {filtered.length === 0 ? (
        <AdminEmpty
          icon={<FileText size={26} />}
          title={query ? 'No notes match that.' : 'Nothing here yet.'}
          body={query ? 'Try a different title, slug or tag.' : 'Start a new note, or import a .docx Word document.'}
          action={
            <button type="button" className="admin-btn admin-btn--primary" onClick={onNew}>
              <Plus size={14} /> New note
            </button>
          }
        />
      ) : (
        <div className="posts-table">
          <div className="posts-table__head mono">
            <span>NOTE</span>
            <span>LANGUAGE</span>
            <span>STATUS</span>
            <span>UPDATED</span>
            <span aria-hidden="true" />
          </div>
          {filtered.map((item) => {
            const lang = preferredLang(item.display);
            const changed = item.draft && item.draft.originalSlug;
            return (
              <div className="post-admin-row" key={`${item.kind}-${item.display.slug}-${item.display.date}`}>
                <button type="button" className="post-admin-row__main" onClick={() => openItem(item)}>
                  <span className="post-admin-row__thumb" style={coverStyle(item.display.cover)} />
                  <span className="post-admin-row__copy">
                    <strong>{titleOf(item.display)}</strong>
                    <span className="post-admin-row__meta mono">
                      /{item.display.slug || 'untitled'} · {item.display.tags.slice(0, 3).join(' / ') || 'no tags'}
                    </span>
                  </span>
                </button>

                <span className="post-admin-row__langs">
                  {Object.keys(item.display.translations).map((code) => (
                    <span className="admin-lang" key={code}>
                      {code === 'yue' ? '粵' : code === 'zh' ? '简' : 'EN'}
                    </span>
                  ))}
                </span>

                <span className="post-admin-row__status">
                  {item.kind === 'new-draft' ? (
                    <span className="admin-pill admin-pill--draft">Draft</span>
                  ) : changed ? (
                    <span className="admin-pill admin-pill--draft">Edited draft</span>
                  ) : (
                    <span className="admin-pill admin-pill--live"><span className="status-dot" /> Live</span>
                  )}
                </span>

                <span className="post-admin-row__date mono">
                  {formatDateForAdmin(item.display.date)}
                  <em>{relativeTime(item.sortDate)}</em>
                </span>

                <span className="post-admin-row__actions">
                  {item.kind === 'live' && (
                    <button
                      type="button"
                      className="admin-btn admin-btn--tiny admin-btn--ghost post-comments-btn"
                      onClick={() => onViewComments(item.post)}
                      title="查看评论区"
                    >
                      <MessageSquare size={12} /> 查看评论区
                    </button>
                  )}
                  {item.kind === 'live' && (
                    <a
                      className="admin-icon-btn"
                      href={postUrl(item.post, lang)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="View live note"
                      title="View live note"
                    >
                      <ArrowUpRight size={15} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="admin-icon-btn"
                    onClick={() => openItem(item)}
                    aria-label="Edit note"
                    title="Edit note"
                  >
                    <PenLine size={15} />
                  </button>
                  <button
                    type="button"
                    className="admin-icon-btn admin-icon-btn--danger"
                    onClick={() => {
                      if (item.kind === 'new-draft' && item.draft) onDeleteDraft(item.draft);
                      else onDeletePost(item.post);
                    }}
                    aria-label={item.kind === 'live' ? 'Delete live note' : 'Delete draft'}
                    title={item.kind === 'live' ? 'Delete live note' : 'Delete draft'}
                  >
                    <Trash2 size={15} />
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="posts-foot mono">
        <span>{posts.length} live · {drafts.length} local drafts</span>
        <span>CONTENT LIVES IN site-data/posts.json</span>
      </div>
    </div>
  );
}
