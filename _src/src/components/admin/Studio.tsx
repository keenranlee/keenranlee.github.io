import { useCallback, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { AdminView } from '@/components/admin/Sidebar';
import { BlogComments } from '@/components/BlogComments';
import { Sidebar } from '@/components/admin/Sidebar';
import { Dashboard } from '@/components/admin/Dashboard';
import { PostsView } from '@/components/admin/PostsView';
import { ImportView } from '@/components/admin/ImportView';
import { SiteView } from '@/components/admin/SiteView';
import { SettingsView } from '@/components/admin/SettingsView';
import { SecurityView } from '@/components/admin/SecurityView';
import { ArchiveView } from '@/components/admin/ArchiveView';
import { InboxView } from '@/components/admin/InboxView';
import { MailView } from '@/components/admin/MailView';
import { TtsView } from '@/components/admin/TtsView';
import { Editor } from '@/components/admin/Editor';
import { ConfirmDialog } from '@/components/admin/AdminUI';
import { ToastHost } from '@/components/Toast';
import { showToast } from '@/lib/toast';
import { clearPostsCache } from '@/lib/posts';
import {
  getToken,
  loadRawPosts,
  loadRemotePosts,
  publishPosts,
} from '@/admin/github';
import {
  deleteDraft as deleteLocalDraft,
  clearDrafts,
  listDrafts,
  newDraftKey,
  saveDraft as persistDraft,
} from '@/admin/drafts';
import { emptyPost } from '@/admin/import';
import {
  buildPostIndex,
  cleanDraft,
  errorMessage,
  makeDraft,
  titleOf,
  validateDraft,
} from '@/admin/utils';
import { endSession, hasSession } from '@/admin/auth';
import { postUrl } from '@/lib/posts';
import { preferredLang } from '@/admin/utils';
import type { DraftPost, Post } from '@/types';

interface StudioProps {
  onLogout: () => void;
}

export function Studio({ onLogout }: StudioProps) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [version, setVersion] = useState(1);
  const [updatedAt, setUpdatedAt] = useState(new Date().toISOString());
  const [source, setSource] = useState<'github' | 'pages'>('pages');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftPost[]>(() => listDrafts());
  const [view, setView] = useState<AdminView>('dashboard');
  const [editing, setEditing] = useState<DraftPost | null>(null);
  const [tokenReady, setTokenReady] = useState(Boolean(getToken()));
  const [publishing, setPublishing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [commentsPost, setCommentsPost] = useState<Post | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    showToast(tone === 'error' ? `⚠ ${message}` : message, tone === 'error' ? 4200 : 2800);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      if (getToken()) {
        const remote = await loadRemotePosts().catch(async (firstError) => {
          await new Promise((resolve) => window.setTimeout(resolve, 400));
          return loadRemotePosts().catch(() => {
            throw firstError;
          });
        });
        setPosts(remote.index.posts);
        setVersion(remote.index.version ?? 1);
        setUpdatedAt(remote.index.updatedAt ?? new Date().toISOString());
        setSource('github');
      } else {
        const raw = await loadRawPosts();
        setPosts(raw.posts);
        setVersion(raw.version ?? 1);
        setUpdatedAt(raw.updatedAt ?? new Date().toISOString());
        setSource('pages');
      }
    } catch (error) {
      try {
        const raw = await loadRawPosts();
        setPosts(raw.posts);
        setVersion(raw.version ?? 1);
        setUpdatedAt(raw.updatedAt ?? new Date().toISOString());
        setSource('pages');
        setLoadError(`GitHub API unavailable (${errorMessage(error)}). Showing the published file instead.`);
      } catch (fallbackError) {
        setLoadError(errorMessage(fallbackError));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!hasSession()) onLogout();
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [onLogout]);

  const saveMeaningful = useCallback((draft: DraftPost | null) => {
    if (!draft) return;
    const hasSomething =
      draft.slug.trim() ||
      Object.values(draft.translations).some(
        (translation) => translation?.title?.trim() || translation?.content?.trim(),
      );
    if (!hasSomething) return;
    persistDraft({ ...draft, savedAt: new Date().toISOString() });
    setDrafts(listDrafts());
  }, []);

  const leaveEditor = useCallback(
    (nextView: AdminView) => {
      saveMeaningful(editing);
      setEditing(null);
      setView(nextView);
    },
    [editing, saveMeaningful],
  );

  const openPost = (post: Post) => {
    setCommentsPost(null);
    const existingDraft = drafts.find((draft) => draft.originalSlug === post.slug);
    setEditing(existingDraft ?? makeDraft(post, { originalSlug: post.slug }));
  };

  const startNew = () => {
    setCommentsPost(null);
    saveMeaningful(editing);
    const base = emptyPost('yue');
    setEditing({
      ...base,
      localKey: newDraftKey(),
      savedAt: new Date().toISOString(),
      dirty: true,
    });
    setView('posts');
  };

  const handleDraftChange = (draft: DraftPost) => {
    setEditing(draft);
  };

  const handleSave = (draft: DraftPost) => {
    saveMeaningful(draft);
  };

  const handleBack = () => {
    const target: AdminView = editing?.originalSlug ? 'posts' : 'dashboard';
    saveMeaningful(editing);
    setEditing(null);
    setView(target);
  };

  const handlePublish = async (draft: DraftPost): Promise<{ ok: boolean; error?: string }> => {
    const errors = validateDraft(draft, posts);
    if (errors.length) return { ok: false, error: errors[0] };
    if (!getToken()) return { ok: false, error: 'Connect a GitHub token before publishing.' };

    const clean = cleanDraft(draft);
    const nextPosts = posts
      .filter((post) => post.slug !== draft.originalSlug && post.slug !== clean.slug)
      .concat(clean)
      .sort((a, b) => +new Date(b.date) - +new Date(a.date));
    const message = `${draft.originalSlug ? 'content: update' : 'content: publish'} "${titleOf(clean)}"`;

    setPublishing(true);
    try {
      await publishPosts(buildPostIndex(nextPosts, version), message);
      clearPostsCache();
      setPosts(nextPosts);
      setVersion((value) => value + 1);
      setUpdatedAt(new Date().toISOString());
      setSource('github');
      deleteLocalDraft(draft.localKey);
      setDrafts(listDrafts());
      setEditing(null);
      setView('posts');
      notify('Published to GitHub. The live site may take a moment to catch up.');
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePost = async () => {
    if (!deleteTarget) return;
    if (!getToken()) {
      notify('Connect GitHub to delete a live note.', 'error');
      setDeleteTarget(null);
      setView('settings');
      return;
    }
    setDeleting(true);
    try {
      const nextPosts = posts.filter((post) => post.slug !== deleteTarget.slug);
      await publishPosts(buildPostIndex(nextPosts, version), `content: delete "${titleOf(deleteTarget)}"`);
      clearPostsCache();
      setPosts(nextPosts);
      setVersion((value) => value + 1);
      setUpdatedAt(new Date().toISOString());
      const draft = drafts.find((item) => item.originalSlug === deleteTarget.slug);
      if (draft) deleteLocalDraft(draft.localKey);
      setDrafts(listDrafts());
      notify('Note deleted from the live site.');
      setDeleteTarget(null);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteDraft = (draft: DraftPost) => {
    deleteLocalDraft(draft.localKey);
    setDrafts(listDrafts());
    if (editing?.localKey === draft.localKey) {
      setEditing(null);
      setView('posts');
    }
    notify('Local draft deleted.');
  };

  const handleImport = (imported: DraftPost[]) => {
    imported.forEach((draft) => persistDraft(draft));
    setDrafts(listDrafts());
    setView('posts');
    notify(`${imported.length} draft${imported.length === 1 ? '' : 's'} added to the studio.`);
  };

  const handleClearDrafts = () => {
    clearDrafts();
    setDrafts([]);
    setEditing(null);
  };

  const handleOpenLive = (post: Post) => {
    window.open(postUrl(post, preferredLang(post)), '_blank', 'noreferrer');
  };

  const onTokenChange = () => {
    setTokenReady(Boolean(getToken()));
    void refresh();
  };

  const logout = () => {
    endSession();
    onLogout();
  };

  const navigate = (next: AdminView) => {
    setCommentsPost(null);
    leaveEditor(next);
  };

  const activeView = editing ? 'posts' : view;
  const content = useMemo(() => {
    if (editing) {
      return (
        <Editor
          key={editing.localKey}
          initialDraft={editing}
          existingPosts={posts}
          tokenReady={tokenReady}
          publishing={publishing}
          onDraftChange={handleDraftChange}
          onSave={handleSave}
          onPublish={handlePublish}
          onBack={handleBack}
          onDiscard={handleDeleteDraft}
          onNeedToken={() => {
            saveMeaningful(editing);
            setEditing(null);
            setView('settings');
          }}
          onOpenLive={handleOpenLive}
          notify={notify}
        />
      );
    }

    if (view === 'posts') {
      return (
        <PostsView
          posts={posts}
          drafts={drafts}
          onOpenPost={openPost}
          onOpenDraft={setEditing}
          onNew={startNew}
          onImport={() => setView('import')}
          onDeletePost={setDeleteTarget}
          onDeleteDraft={handleDeleteDraft}
          onViewComments={(post) => setCommentsPost(post)}
        />
      );
    }

    if (view === 'import') {
      return (
        <ImportView
          existingSlugs={[...posts.map((post) => post.slug), ...drafts.filter((draft) => !draft.originalSlug).map((draft) => draft.slug)]}
          onImport={handleImport}
        />
      );
    }

    if (view === 'site') {
      return (
        <SiteView
          tokenReady={tokenReady}
          onOpenSettings={() => setView('settings')}
          notify={notify}
        />
      );
    }

    if (view === 'security') {
      return <SecurityView />;
    }

    if (view === 'archive') {
      return <ArchiveView />;
    }

    if (view === 'inbox') {
      return <InboxView />;
    }

    if (view === 'mail') {
      return <MailView />;
    }

    if (view === 'tts') {
      return <TtsView />;
    }

    if (view === 'settings') {
      return (
        <SettingsView
          tokenReady={tokenReady}
          posts={posts}
          drafts={drafts}
          updatedAt={updatedAt}
          onTokenChange={onTokenChange}
          onClearDrafts={handleClearDrafts}
          onRefresh={() => void refresh()}
          notify={notify}
        />
      );
    }

    return (
      <Dashboard
        posts={posts}
        drafts={drafts}
        source={source}
        updatedAt={updatedAt}
        tokenReady={tokenReady}
        onOpenPost={openPost}
        onOpenDraft={setEditing}
        onNew={startNew}
        onImport={() => setView('import')}
        onSettings={() => setView('settings')}
        onPosts={() => setView('posts')}
      />
    );
  }, [
    editing,
    posts,
    drafts,
    tokenReady,
    publishing,
    view,
    source,
    updatedAt,
    notify,
    handlePublish,
    handleBack,
    handleDeleteDraft,
  ]);

  return (
    <div className="studio-shell">
      <Sidebar
        view={activeView}
        editing={Boolean(editing)}
        postCount={posts.length}
        draftCount={drafts.length}
        tokenReady={tokenReady}
        onNavigate={navigate}
        onNew={startNew}
        onLogout={logout}
      />

      <main className="studio-main">
        {loadError && (
          <div className="studio-banner">
            <span>{loadError}</span>
            <button type="button" onClick={() => void refresh()}>Retry</button>
          </div>
        )}
        {loading && posts.length === 0 ? (
          <div className="studio-loading">
            <span className="studio-spinner" />
            <p className="mono">OPENING THE STUDIO…</p>
          </div>
        ) : (
          content
        )}
      </main>

      <ToastHost />

      {commentsPost && (
        <div className="comments-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setCommentsPost(null)}>
          <div className="comments-modal" onClick={(event) => event.stopPropagation()}>
            <div className="comments-modal__head">
              <div>
                <span className="eyebrow eyebrow--small">COMMENTS / ADMIN VIEW</span>
                <h2>{titleOf(commentsPost)}</h2>
                <span className="mono">/{commentsPost.slug}</span>
              </div>
              <button
                type="button"
                className="admin-icon-btn"
                onClick={() => setCommentsPost(null)}
                aria-label="Close comments"
              >
                <X size={16} />
              </button>
            </div>
            <div className="comments-modal__body">
              <BlogComments slug={commentsPost.slug} adminMode />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this live note?"
        body={`“${deleteTarget ? titleOf(deleteTarget) : ''}” will be removed from posts.json and disappear from the site. This cannot be undone from the studio.`}
        confirmLabel="Delete note"
        loading={deleting}
        onConfirm={() => void handleDeletePost()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
