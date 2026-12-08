import {
  ArrowLeft,
  ArrowUpRight,
  Bold,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  LoaderCircle,
  Quote,
  Save,
  Send,
  Sigma,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { DraftPost, Lang, Post, PostTranslation } from '@/types';
import {
  coverPresetKeys,
  coverStyle,
  isImageCover,
} from '@/lib/posts';
import { downloadFile, readingTime, slugify } from '@/lib/utils';
import { renderMarkdown } from '@/lib/markdown';
import {
  fromDateTimeLocal,
  toDateTimeLocal,
  validateDraft,
} from '@/admin/utils';
import { exportButterflyMarkdown, exportFilename } from '@/admin/import';
import { uploadImage } from '@/admin/github';
import { ArticleHTML } from '@/components/ArticleHTML';
import { ConfirmDialog } from '@/components/admin/AdminUI';
import { cx } from '@/lib/utils';

const EMPTY: PostTranslation = { title: '', excerpt: '', content: '' };
const LANGS: Array<{ code: Lang; label: string; short: string }> = [
  { code: 'yue', label: '粵語', short: '粵' },
  { code: 'en', label: 'English', short: 'EN' },
];

interface EditorProps {
  initialDraft: DraftPost;
  existingPosts: Post[];
  tokenReady: boolean;
  publishing: boolean;
  onDraftChange: (draft: DraftPost) => void;
  onSave: (draft: DraftPost) => void;
  onPublish: (draft: DraftPost) => Promise<{ ok: boolean; error?: string }>;
  onBack: () => void;
  onDiscard: (draft: DraftPost) => void;
  onNeedToken: () => void;
  onOpenLive: (post: Post) => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

function ToolbarButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="md-tool"
      title={label}
      aria-label={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function Editor({
  initialDraft,
  existingPosts,
  tokenReady,
  publishing,
  onDraftChange,
  onSave,
  onPublish,
  onBack,
  onDiscard,
  onNeedToken,
  onOpenLive,
  notify,
}: EditorProps) {
  const [draft, setDraft] = useState<DraftPost>(initialDraft);
  const [activeLang, setActiveLang] = useState<Lang>(() => {
    if (initialDraft.translations.yue?.title || initialDraft.translations.yue?.content) return 'yue';
    if (initialDraft.translations.en?.title || initialDraft.translations.en?.content) return 'en';
    return 'yue';
  });
  const [tagsInput, setTagsInput] = useState(initialDraft.tags.join(', '));
  const [dateInput, setDateInput] = useState(toDateTimeLocal(initialDraft.date));
  const [slugTouched, setSlugTouched] = useState(Boolean(initialDraft.originalSlug || initialDraft.slug));
  const [savedState, setSavedState] = useState<'saved' | 'unsaved' | 'saving'>('saved');
  const [errors, setErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState(true);
  const [mobilePane, setMobilePane] = useState<'write' | 'preview'>('write');
  const [discardOpen, setDiscardOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showSlugHelp, setShowSlugHelp] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const saveRef = useRef(onSave);
  const changeRef = useRef(onDraftChange);
  const savedTimer = useRef<number>(0);

  saveRef.current = onSave;
  changeRef.current = onDraftChange;

  const translation = draft.translations[activeLang] ?? EMPTY;
  const otherLang: Lang = activeLang === 'yue' ? 'en' : 'yue';
  const otherTranslation = draft.translations[otherLang];
  const livePost = draft.originalSlug
    ? existingPosts.find((post) => post.slug === draft.originalSlug)
    : undefined;
  const deferredContent = useDeferredValue(translation.content);
  const rendered = useMemo(() => renderMarkdown(deferredContent), [deferredContent]);
  const slugTaken = existingPosts.some(
    (post) => post.slug === draft.slug && post.slug !== draft.originalSlug,
  );

  const updateDraft = (next: DraftPost, markDirty = true) => {
    setDraft(next);
    setErrors([]);
    if (markDirty) {
      setSavedState('unsaved');
      changeRef.current(next);
    }
  };

  const ensureDraft = (): PostTranslation => draft.translations[activeLang] ?? EMPTY;

  const updateField = (field: keyof PostTranslation, value: string) => {
    const current = ensureDraft();
    let nextSlug = draft.slug;
    let nextSlugTouched = slugTouched;
    if (field === 'title' && !slugTouched) {
      nextSlug = slugify(value);
      setSlugTouched(false);
      nextSlugTouched = false;
    }
    const next: DraftPost = {
      ...draft,
      slug: nextSlug,
      translations: {
        ...draft.translations,
        [activeLang]: { ...current, [field]: value },
      },
    };
    updateDraft(next);
    if (nextSlugTouched !== slugTouched) setSlugTouched(nextSlugTouched);
  };

  const setSlug = (value: string) => {
    setSlugTouched(true);
    updateDraft({ ...draft, slug: value });
  };

  const setDate = (value: string) => {
    setDateInput(value);
    updateDraft({ ...draft, date: fromDateTimeLocal(value) });
  };

  const setTags = (value: string) => {
    setTagsInput(value);
    const tags = value
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    updateDraft({ ...draft, tags });
  };

  const setCover = (cover: string) => updateDraft({ ...draft, cover });

  const setFeatured = (featured: boolean) => updateDraft({ ...draft, featured });

  const toggleTranslation = (lang: Lang) => {
    setActiveLang(lang);
    if (!draft.translations[lang]) {
      const next: DraftPost = {
        ...draft,
        translations: { ...draft.translations, [lang]: { ...EMPTY } },
      };
      setDraft(next);
      changeRef.current(next);
    }
  };

  const removeTranslation = () => {
    if (!translation.title && !translation.content) return;
    const nextTranslations = { ...draft.translations };
    delete nextTranslations[activeLang];
    let nextLang: Lang = otherLang;
    if (!nextTranslations[otherLang]) nextLang = 'yue';
    const next: DraftPost = {
      ...draft,
      translations: nextTranslations,
    };
    updateDraft(next);
    setActiveLang(nextLang);
  };

  const autoSave = () => {
    setSavedState('unsaved');
  };

  useEffect(() => {
    if (savedState !== 'unsaved') return;
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => {
      setSavedState('saving');
      saveRef.current(draft);
      window.setTimeout(() => setSavedState('saved'), 260);
    }, 1200);
    return () => window.clearTimeout(savedTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, savedState]);

  const saveNow = (silent = false) => {
    window.clearTimeout(savedTimer.current);
    setSavedState('saving');
    saveRef.current(draft);
    window.setTimeout(() => setSavedState('saved'), 260);
    if (!silent) notify('Draft saved locally.');
  };

  const insertText = (before: string, after = '', placeholder = '') => {
    const textarea = textareaRef.current;
    const content = translation.content;
    const start = textarea?.selectionStart ?? content.length;
    const end = textarea?.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const nextContent = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    updateField('content', nextContent);
    requestAnimationFrame(() => {
      if (!textarea) return;
      textarea.focus();
      const position = start + before.length + selected.length;
      textarea.setSelectionRange(position, position);
    });
  };

  const prefixLine = (prefix: string) => {
    const textarea = textareaRef.current;
    const content = translation.content;
    const start = textarea?.selectionStart ?? content.length;
    const lineStart = content.lastIndexOf('\n', start - 1) + 1;
    const next = `${content.slice(0, lineStart)}${prefix}${content.slice(lineStart)}`;
    updateField('content', next);
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  };

  const onEditorKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = event.metaKey || event.ctrlKey;
    if (!mod) return;
    if (event.key.toLowerCase() === 'b') {
      event.preventDefault();
      insertText('**', '**', 'bold text');
    } else if (event.key.toLowerCase() === 'i') {
      event.preventDefault();
      insertText('*', '*', 'italic text');
    } else if (event.key.toLowerCase() === 'k') {
      event.preventDefault();
      insertText('[', '](https://)', 'link text');
    }
  };

  const insertImage = (url: string, alt = 'image') => {
    insertText(`![${alt}](${url})`);
    notify('Image inserted into the note.');
  };

  const upload = async (file: File) => {
    if (!tokenReady) {
      notify('Connect GitHub before uploading images.', 'error');
      onNeedToken();
      return;
    }
    setUploading(true);
    try {
      const result = await uploadImage(file, draft.slug || slugify(translation.title) || 'note-image');
      insertImage(result.url, file.name.replace(/\.[^.]+$/, ''));
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const publish = async () => {
    const validation = validateDraft(draft, existingPosts);
    if (validation.length) {
      setErrors(validation);
      notify('Fix the highlighted fields before publishing.', 'error');
      return;
    }
    if (!tokenReady) {
      saveNow(true);
      notify('Connect GitHub to publish.', 'error');
      onNeedToken();
      return;
    }
    setErrors([]);
    saveNow(true);
    const result = await onPublish(draft);
    if (!result.ok && result.error) {
      setErrors([result.error]);
      notify(result.error, 'error');
    }
  };

  const goBack = () => {
    if (savedState !== 'saved') saveNow(true);
    onBack();
  };

  const downloadMarkdown = () => {
    const markdown = exportButterflyMarkdown(draft, activeLang);
    downloadFile(exportFilename(draft), markdown, 'text/markdown');
    notify('Butterfly Markdown exported.');
  };

  const previewContent = translation.content.trim()
    ? rendered
    : { html: '<p class="editor-preview-empty">Start writing to see the preview.</p>', toc: [] };
  const activeLangs = LANGS.filter((item) => {
    const value = draft.translations[item.code];
    return Boolean(value?.title?.trim() || value?.content?.trim());
  });

  return (
    <div className="admin-view editor-view">
      <header className="editor-top">
        <button type="button" className="editor-back" onClick={goBack}>
          <ArrowLeft size={16} />
          <span className="mono">Back</span>
        </button>
        <div className="editor-top__title">
          <span className="mono">{draft.originalSlug ? 'EDITING LIVE NOTE' : 'NEW LOCAL DRAFT'}</span>
          <h1>{translation.title || 'Untitled note'}</h1>
        </div>
        <div className="editor-top__actions">
          <span className={cx('editor-save-state', `is-${savedState}`)}>
            {savedState === 'saved' ? 'Saved' : savedState === 'saving' ? 'Saving…' : 'Unsaved'}
          </span>
          <button type="button" className="admin-btn admin-btn--ghost" onClick={() => saveNow()}>
            <Save size={14} /> Save draft
          </button>
          <button type="button" className="admin-btn admin-btn--primary" onClick={publish} disabled={publishing}>
            {publishing ? <LoaderCircle size={14} className="spin" /> : <Send size={14} />}
            {publishing ? 'Publishing…' : draft.originalSlug ? 'Update live' : 'Publish'}
          </button>
        </div>
      </header>

      {!tokenReady && (
        <div className="editor-token-banner">
          <span className="editor-token-banner__dot" />
          <span>This draft is local. Connect a GitHub token to publish it to the site.</span>
          <button type="button" onClick={onNeedToken}>Open settings <ArrowUpRight size={12} /></button>
        </div>
      )}

      {errors.length > 0 && (
        <div className="editor-errors">
          {errors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </div>
      )}

      <div className="editor-layout">
        <div className="editor-main">
          <div className="editor-lang-tabs" role="tablist" aria-label="Note language">
            {LANGS.map((item) => {
              const value = draft.translations[item.code];
              const complete = Boolean(value?.title?.trim() && value?.content?.trim());
              return (
                <button
                  key={item.code}
                  type="button"
                  role="tab"
                  aria-selected={activeLang === item.code}
                  className={cx('editor-lang-tab', activeLang === item.code && 'is-active')}
                  onClick={() => toggleTranslation(item.code)}
                >
                  {item.label}
                  <span className={cx('editor-lang-tab__dot', complete && 'is-complete')} />
                  {draft.translations[item.code] && <em>{value?.content?.trim() ? 'WRITTEN' : 'EMPTY'}</em>}
                </button>
              );
            })}
            <span className="editor-lang-tabs__hint mono">Write one or both. Publish publishes all.</span>
          </div>

          <div className="editor-heading">
            <input
              className="editor-title-input"
              value={translation.title}
              onChange={(event) => updateField('title', event.target.value)}
              placeholder="A title worth clicking…"
              aria-label={`Title in ${activeLang === 'yue' ? 'Cantonese' : 'English'}`}
            />
            <textarea
              className="editor-excerpt-input"
              value={translation.excerpt}
              onChange={(event) => updateField('excerpt', event.target.value)}
              placeholder="One-sentence excerpt for cards, search and social previews…"
              rows={2}
              aria-label={`Excerpt in ${activeLang === 'yue' ? 'Cantonese' : 'English'}`}
            />
          </div>

          <div className="editor-panes">
            <div className={cx('editor-write', mobilePane !== 'write' && 'is-hidden-mobile')}>
              <div className="md-toolbar">
                <div className="md-toolbar__group">
                  <ToolbarButton label="Bold" onClick={() => insertText('**', '**', 'bold text')}><Bold size={14} /></ToolbarButton>
                  <ToolbarButton label="Italic" onClick={() => insertText('*', '*', 'italic text')}><Italic size={14} /></ToolbarButton>
                  <ToolbarButton label="Heading" onClick={() => prefixLine('## ')}><Heading2 size={14} /></ToolbarButton>
                  <ToolbarButton label="Quote" onClick={() => prefixLine('> ')}><Quote size={14} /></ToolbarButton>
                  <ToolbarButton label="List" onClick={() => prefixLine('- ')}><List size={14} /></ToolbarButton>
                </div>
                <div className="md-toolbar__group">
                  <ToolbarButton label="Link" onClick={() => insertText('[', '](https://)', 'link text')}><Link2 size={14} /></ToolbarButton>
                  <ToolbarButton label="Inline code" onClick={() => insertText('`', '`', 'code')}><Code2 size={14} /></ToolbarButton>
                  <ToolbarButton label="Math" onClick={() => insertText('$$\n', '\n$$', 'c = \\\\pm\\\\sqrt{a^2 + b^2}')}><Sigma size={14} /></ToolbarButton>
                  <ToolbarButton label="Upload image" onClick={() => imageInputRef.current?.click()}>
                    {uploading ? <LoaderCircle size={14} className="spin" /> : <ImagePlus size={14} />}
                  </ToolbarButton>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void upload(file);
                      event.target.value = '';
                    }}
                  />
                </div>
                <div className="md-toolbar__right">
                  <button
                    type="button"
                    className={cx('md-view-toggle', preview && 'is-active')}
                    onClick={() => setPreview((value) => !value)}
                  >
                    {preview ? <EyeOff size={13} /> : <Eye size={13} />} {preview ? 'Hide preview' : 'Show preview'}
                  </button>
                </div>
              </div>

              <textarea
                ref={textareaRef}
                className="md-editor"
                value={translation.content}
                onChange={(event) => updateField('content', event.target.value)}
                onKeyDown={onEditorKeyDown}
                onDragOver={(event) => {
                  if (event.dataTransfer.types.includes('Files')) event.preventDefault();
                }}
                onDrop={(event) => {
                  const file = event.dataTransfer.files?.[0];
                  if (file && file.type.startsWith('image/')) {
                    event.preventDefault();
                    void upload(file);
                  }
                }}
                placeholder="Write in Markdown. Drag an image in. Type a half-finished thought…"
                spellCheck={false}
              />

              <div className="editor-stats mono">
                <span>{translation.content.trim().split(/\s+/).filter(Boolean).length} words</span>
                <span>{readingTime(translation.content)} min read</span>
                <span>{translation.content.length} characters</span>
                <span className="editor-stats__lang">{activeLang === 'yue' ? '粵語' : 'ENGLISH'}</span>
              </div>
            </div>

            {preview && (
              <aside className={cx('editor-preview', mobilePane !== 'preview' && 'is-hidden-mobile')}>
                <div className="editor-preview__head mono">
                  <span>PREVIEW / {activeLang === 'yue' ? '粵語' : 'ENGLISH'}</span>
                  <span>LIVE RENDER</span>
                </div>
                <div className="editor-preview__body">
                  <ArticleHTML html={previewContent.html} />
                </div>
              </aside>
            )}
          </div>

          <div className="editor-mobile-toggle">
            <button type="button" className={cx(mobilePane === 'write' && 'is-active')} onClick={() => setMobilePane('write')}>
              Write
            </button>
            <button type="button" className={cx(mobilePane === 'preview' && 'is-active')} onClick={() => setMobilePane('preview')}>
              Preview
            </button>
          </div>
        </div>

        <aside className="editor-side">
          <section className="editor-side__card">
            <span className="eyebrow eyebrow--small">NOTE SETTINGS</span>

            <label className="admin-field">
              <span className="admin-label">Slug / URL</span>
              <span className="editor-slug">
                <input
                  className="admin-input"
                  value={draft.slug}
                  onChange={(event) => setSlug(event.target.value)}
                  placeholder="a-note-worth-linking"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="editor-slug__generate"
                  onClick={() => setSlug(slugify(translation.title))}
                  title="Generate from title"
                >
                  ↻
                </button>
              </span>
              <span className={cx('admin-hint', slugTaken && 'is-error')}>
                {slugTaken ? 'Another note already uses this slug.' : 'Letters, numbers and hyphens. GET-addressable.'}
              </span>
            </label>

            <label className="admin-field">
              <span className="admin-label">Date</span>
              <input
                className="admin-input"
                type="datetime-local"
                value={dateInput}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>

            <label className="admin-field">
              <span className="admin-label">Tags</span>
              <input
                className="admin-input"
                value={tagsInput}
                onChange={(event) => setTags(event.target.value)}
                placeholder="web, design, meta"
              />
              <span className="admin-hint">Comma-separated. First tag becomes the category.</span>
            </label>

            <div className="admin-field">
              <span className="admin-label">Cover</span>
              <div className="cover-picker">
                {coverPresetKeys.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={cx('cover-swatch', draft.cover === preset && 'is-active')}
                    style={coverStyle(preset)}
                    onClick={() => setCover(preset)}
                    title={preset}
                    aria-label={`Use ${preset} cover`}
                  />
                ))}
              </div>
              <input
                className="admin-input admin-input--sm"
                value={isImageCover(draft.cover) ? draft.cover : ''}
                onChange={(event) => setCover(event.target.value)}
                placeholder="…or paste an image URL"
                spellCheck={false}
              />
            </div>

            <label className="admin-toggle">
              <span>
                <strong>Featured note</strong>
                <span className="admin-hint">Pin this note as the featured card in the listing.</span>
              </span>
              <input type="checkbox" checked={Boolean(draft.featured)} onChange={(event) => setFeatured(event.target.checked)} />
              <span className="admin-toggle__track" aria-hidden="true"><span /></span>
            </label>

            {translation.title || translation.content ? (
              <button
                type="button"
                className="editor-remove-lang"
                onClick={removeTranslation}
                disabled={activeLangs.length <= 1}
              >
                <Trash2 size={12} />
                Remove {activeLang === 'yue' ? '粵語' : 'English'} version
              </button>
            ) : null}
          </section>

          <section className="editor-side__card editor-side__card--actions">
            <span className="eyebrow eyebrow--small">EXCHANGE</span>
            <button type="button" className="editor-side-action" onClick={downloadMarkdown}>
              <Download size={15} /><span>Export Butterfly .md</span><ArrowUpRight size={13} />
            </button>
            {livePost && (
              <button type="button" className="editor-side-action" onClick={() => onOpenLive(livePost)}>
                <ArrowUpRight size={15} /><span>Open live note</span><ArrowUpRight size={13} />
              </button>
            )}
            <button type="button" className="editor-side-action editor-side-action--danger" onClick={() => setDiscardOpen(true)}>
              <Trash2 size={15} />
              <span>{draft.originalSlug ? 'Discard local changes' : 'Delete this draft'}</span>
              <ArrowUpRight size={13} />
            </button>
          </section>

          <section className="editor-side__card editor-side__meta">
            <span className="eyebrow eyebrow--small">DETAILS</span>
            <div><span className="mono">STATUS</span><strong>{savedState === 'saved' ? 'Local draft saved' : 'Unsaved changes'}</strong></div>
            <div><span className="mono">WORDS</span><strong>{readingTime(translation.content)} min read</strong></div>
            <div><span className="mono">LANGUAGES</span><strong>{activeLangs.map((lang) => lang.short).join(' + ') || '—'}</strong></div>
            <div><span className="mono">PUBLISHED</span><strong>{livePost ? 'Yes' : 'Not yet'}</strong></div>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={discardOpen}
        title={draft.originalSlug ? 'Discard local changes?' : 'Delete this draft?'}
        body={
          draft.originalSlug
            ? 'The live note stays online. Only the unpublished changes in this browser are removed.'
            : 'This local draft will be deleted from the browser. It was never published.'
        }
        confirmLabel={draft.originalSlug ? 'Discard changes' : 'Delete draft'}
        onConfirm={() => {
          setDiscardOpen(false);
          onDiscard(draft);
        }}
        onCancel={() => setDiscardOpen(false)}
      />

      <div className="editor-saved-mark mono" aria-hidden="true">
        {savedState === 'saved' ? <><Check size={11} /> SAVED IN THIS BROWSER</> : savedState === 'saving' ? 'SAVING…' : 'LOCAL CHANGES'}
      </div>
    </div>
  );
}
