import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bold,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileUp,
  Heading2,
  ImagePlus,
  Italic,
  KeyRound,
  Languages,
  Link2,
  List,
  LoaderCircle,
  Paperclip,
  Pencil,
  Plus,
  Quote,
  Save,
  Send,
  Sigma,
  Trash2,
  UploadCloud,
  Video,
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
import { readingTime, slugify } from '@/lib/utils';
import { renderMarkdown } from '@/lib/markdown';
import {
  fromDateTimeLocal,
  toDateTimeLocal,
  validateDraft,
} from '@/admin/utils';
import { parseButterflyMarkdown } from '@/admin/import';
import { uploadAsset, type AssetKind } from '@/admin/github';
import { docxToMarkdown, htmlToMarkdown } from '@/admin/convert';
import { hasTranslateKey, translateText } from '@/admin/translate';
import { ArticleHTML } from '@/components/ArticleHTML';
import { ConfirmDialog } from '@/components/admin/AdminUI';
import { cx } from '@/lib/utils';

const EMPTY: PostTranslation = { title: '', excerpt: '', content: '' };
const LANGS: Array<{ code: Lang; label: string; short: string }> = [
  { code: 'yue', label: '粵語', short: '粵' },
  { code: 'zh', label: '简体中文', short: '简' },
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
    if (initialDraft.translations.zh?.title || initialDraft.translations.zh?.content) return 'zh';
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
  const [uploadKind, setUploadKind] = useState<AssetKind>('image');
  const [coverUploading, setCoverUploading] = useState(false);
  const [docxImporting, setDocxImporting] = useState(false);
  const [translating, setTranslating] = useState<Lang | null>(null);
  const [translateTarget, setTranslateTarget] = useState<Lang | null>(null);
  const [insertOpen, setInsertOpen] = useState(false);
  const [directEdit, setDirectEdit] = useState(false);
  const [showSlugHelp, setShowSlugHelp] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const docxInputRef = useRef<HTMLInputElement>(null);
  const editableRef = useRef<HTMLDivElement>(null);
  const uploadKindRef = useRef<AssetKind>('image');
  const insertRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef(draft);
  const saveRef = useRef(onSave);
  const changeRef = useRef(onDraftChange);
  const savedTimer = useRef<number>(0);

  saveRef.current = onSave;
  changeRef.current = onDraftChange;

  useEffect(() => {
    if (!insertOpen) return;
    const close = (event: PointerEvent) => {
      if (!insertRef.current?.contains(event.target as Node)) setInsertOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [insertOpen]);

  const translation = draft.translations[activeLang] ?? EMPTY;
  const otherLang: Lang = LANGS.map((lang) => lang.code).find((code) => code !== activeLang) ?? 'en';
  const activeLangLabel = LANGS.find((lang) => lang.code === activeLang)?.label ?? 'English';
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
    draftRef.current = next;
    setDraft(next);
    setDirectEdit(false);
    setErrors([]);
    if (markDirty) {
      setSavedState('unsaved');
      changeRef.current(next);
    }
  };

  const latestDraft = () => draftRef.current;

  const ensureDraft = (): PostTranslation => draft.translations[activeLang] ?? EMPTY;

  const updateField = (field: keyof PostTranslation, value: string) => {
    const base = latestDraft();
    const current = base.translations[activeLang] ?? EMPTY;
    let nextSlug = base.slug;
    let nextSlugTouched = slugTouched;
    if (field === 'title' && !slugTouched) {
      nextSlug = slugify(value);
      setSlugTouched(false);
      nextSlugTouched = false;
    }
    const next: DraftPost = {
      ...base,
      slug: nextSlug,
      translations: {
        ...base.translations,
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

  const setCover = (cover: string) => updateDraft({ ...latestDraft(), cover });

  const setFeatured = (featured: boolean) => updateDraft({ ...draft, featured });

  const toggleTranslation = (lang: Lang) => {
    if (directEdit) applyDirectEdit();
    const base = latestDraft();
    setActiveLang(lang);
    if (!base.translations[lang]) {
      const next: DraftPost = {
        ...base,
        translations: { ...base.translations, [lang]: { ...EMPTY } },
      };
      draftRef.current = next;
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

  const applyDirectEdit = (): DraftPost => {
    if (!directEdit) return latestDraft();
    const element = editableRef.current;
    if (!element) {
      setDirectEdit(false);
      return latestDraft();
    }
    const markdown = htmlToMarkdown(element.innerHTML);
    const base = latestDraft();
    const current = base.translations[activeLang] ?? EMPTY;
    if (markdown === current.content) {
      setDirectEdit(false);
      return base;
    }
    const next: DraftPost = {
      ...base,
      translations: {
        ...base.translations,
        [activeLang]: { ...current, content: markdown },
      },
    };
    updateDraft(next);
    notify('Preview edits converted back to Markdown.');
    return next;
  };

  const toggleDirectEdit = () => {
    if (directEdit) {
      applyDirectEdit();
      setDirectEdit(false);
      return;
    }
    setPreview(true);
    setMobilePane('preview');
    setDirectEdit(true);
  };

  const saveNow = (silent = false) => {
    const latest = directEdit ? applyDirectEdit() : latestDraft();
    window.clearTimeout(savedTimer.current);
    setSavedState('saving');
    saveRef.current(latest);
    window.setTimeout(() => setSavedState('saved'), 260);
    if (!silent) notify('Draft saved locally.');
  };

  const insertText = (before: string, after = '', placeholder = '') => {
    const base = directEdit ? applyDirectEdit() : latestDraft();
    const textarea = textareaRef.current;
    const baseTranslation = base.translations[activeLang] ?? EMPTY;
    const content = baseTranslation.content;
    const start = textarea?.selectionStart ?? content.length;
    const end = textarea?.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const nextContent = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    updateDraft({
      ...base,
      translations: {
        ...base.translations,
        [activeLang]: { ...baseTranslation, content: nextContent },
      },
    });
    requestAnimationFrame(() => {
      if (!textarea) return;
      textarea.focus();
      const position = start + before.length + selected.length;
      textarea.setSelectionRange(position, position);
    });
  };

  const prefixLine = (prefix: string) => {
    const base = directEdit ? applyDirectEdit() : latestDraft();
    const textarea = textareaRef.current;
    const baseTranslation = base.translations[activeLang] ?? EMPTY;
    const content = baseTranslation.content;
    const start = textarea?.selectionStart ?? content.length;
    const lineStart = content.lastIndexOf('\n', start - 1) + 1;
    const next = `${content.slice(0, lineStart)}${prefix}${content.slice(lineStart)}`;
    updateDraft({
      ...base,
      translations: {
        ...base.translations,
        [activeLang]: { ...baseTranslation, content: next },
      },
    });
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

  const chooseAsset = (kind: AssetKind) => {
    setUploadKind(kind);
    uploadKindRef.current = kind;
    setInsertOpen(false);
    requestAnimationFrame(() => assetInputRef.current?.click());
  };

  const upload = async (file: File, kind: AssetKind) => {
    if (!tokenReady) {
      notify(`Connect GitHub before uploading ${kind === 'image' ? 'images' : kind === 'video' ? 'videos' : 'files'}.`, 'error');
      onNeedToken();
      return;
    }
    setUploading(true);
    try {
      const base = directEdit ? applyDirectEdit() : latestDraft();
      const translationForSlug = base.translations[activeLang] ?? EMPTY;
      const result = await uploadAsset(
        file,
        base.slug || slugify(translationForSlug.title) || 'note-asset',
        kind,
      );
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      if (kind === 'image') {
        insertText(`![${cleanName}](${result.url})`);
        notify('Image inserted at the cursor.');
      } else if (kind === 'video') {
        insertText(`<video controls preload="metadata" src="${result.url}"></video>`);
        notify('Video inserted at the cursor.');
      } else {
        insertText(`[📎 ${file.name}](${result.url})`);
        notify('Attachment linked at the cursor.');
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const uploadCover = async (file: File) => {
    if (!tokenReady) {
      notify('Connect GitHub before uploading a cover image.', 'error');
      onNeedToken();
      return;
    }
    if (!file.type.startsWith('image/')) {
      notify('Choose an image file for the cover.', 'error');
      return;
    }
    setCoverUploading(true);
    try {
      const base = directEdit ? applyDirectEdit() : latestDraft();
      const current = base.translations[activeLang] ?? EMPTY;
      const result = await uploadAsset(
        file,
        base.slug || slugify(current.title) || 'note-cover',
        'image',
      );
      setCover(result.url);
      notify('Cover image uploaded and applied.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Cover upload failed.', 'error');
    } finally {
      setCoverUploading(false);
    }
  };

  const importDocx = async (file: File) => {
    if (!/\.docx$/i.test(file.name)) {
      notify('Drop a .docx Word document to import it.', 'error');
      return;
    }
    setDocxImporting(true);
    try {
      const converted = await docxToMarkdown(file);
      const parsed = parseButterflyMarkdown(file.name, converted.markdown, activeLang);
      const imported =
        parsed.post.translations[parsed.detectedLang] ??
        parsed.post.translations[activeLang];
      const base = directEdit ? applyDirectEdit() : latestDraft();
      const current = base.translations[activeLang] ?? EMPTY;
      const next: DraftPost = {
        ...base,
        translations: {
          ...base.translations,
          [activeLang]: {
            title: current.title.trim() ? current.title : imported?.title || converted.title,
            excerpt: current.excerpt.trim() ? current.excerpt : imported?.excerpt || '',
            content: imported?.content || converted.markdown,
          },
        },
      };
      updateDraft(next);
      notify(
        converted.warnings.length
          ? `Word document imported into ${activeLangLabel}. ${converted.warnings[0]}`
          : `Word document imported into ${activeLangLabel}.`,
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not import the Word document.', 'error');
    } finally {
      setDocxImporting(false);
    }
  };

  const doTranslate = async (target: Lang) => {
    const sourceLang = activeLang;
    const baseForSource = directEdit ? applyDirectEdit() : latestDraft();
    const source = baseForSource.translations[sourceLang] ?? EMPTY;
    if (!source.title.trim() && !source.content.trim()) {
      notify('Write a title or some content before translating.', 'error');
      return;
    }
    setTranslating(target);
    try {
      const [title, excerpt, content] = await Promise.all([
        source.title.trim() ? translateText(source.title, sourceLang, target) : Promise.resolve(''),
        source.excerpt.trim() ? translateText(source.excerpt, sourceLang, target) : Promise.resolve(''),
        source.content.trim() ? translateText(source.content, sourceLang, target) : Promise.resolve(''),
      ]);
      const base = latestDraft();
      const next: DraftPost = {
        ...base,
        translations: {
          ...base.translations,
          [target]: { title, excerpt, content },
        },
      };
      updateDraft(next);
      setActiveLang(target);
      const label = LANGS.find((item) => item.code === target)?.label ?? target;
      notify(`Translated into ${label}. Review it before publishing.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Translation failed.', 'error');
    } finally {
      setTranslating(null);
    }
  };

  const requestTranslate = (target: Lang) => {
    if (target === activeLang) return;
    const value = latestDraft().translations[target];
    if (value?.title.trim() || value?.content.trim()) {
      setTranslateTarget(target);
      return;
    }
    void doTranslate(target);
  };

  const publish = async () => {
    const latest = directEdit ? applyDirectEdit() : latestDraft();
    const validation = validateDraft(latest, existingPosts);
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
    setSavedState('saving');
    saveRef.current(latest);
    const result = await onPublish(latest);
    if (!result.ok && result.error) {
      setErrors([result.error]);
      notify(result.error, 'error');
    }
  };

  const goBack = () => {
    if (savedState !== 'saved') saveNow(true);
    onBack();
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
            <span className="editor-lang-tabs__hint mono">Write one or more. Publishing keeps every version.</span>
          </div>

          <div className="editor-translate">
            <span className="editor-translate__label mono">
              <Languages size={12} /> TRANSLATE FROM {activeLangLabel.toUpperCase()}
            </span>
            <div className="editor-translate__targets">
              {LANGS.filter((item) => item.code !== activeLang).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  className="editor-translate__btn"
                  onClick={() => requestTranslate(item.code)}
                  disabled={Boolean(translating) || (!translation.title.trim() && !translation.content.trim())}
                  title={item.code === 'yue' && !hasTranslateKey() ? 'Add an AI key in Settings for Cantonese' : undefined}
                >
                  {translating === item.code ? (
                    <LoaderCircle size={12} className="spin" />
                  ) : (
                    <ArrowRight size={12} />
                  )}
                  {item.label}
                </button>
              ))}
            </div>
            <span className="editor-translate__note">
              AI / machine translation · review before publishing
              {!hasTranslateKey() && ' · free EN ↔ 简中'}
            </span>
            {!hasTranslateKey() && (
              <button type="button" className="editor-translate__key" onClick={onNeedToken}>
                <KeyRound size={11} /> Add AI key
              </button>
            )}
          </div>

          <div className="editor-heading">
            <input
              className="editor-title-input"
              value={translation.title}
              onChange={(event) => updateField('title', event.target.value)}
              placeholder="A title worth clicking…"
              aria-label={`Title in ${activeLangLabel}`}
            />
            <textarea
              className="editor-excerpt-input"
              value={translation.excerpt}
              onChange={(event) => updateField('excerpt', event.target.value)}
              placeholder="One-sentence excerpt for cards, search and social previews…"
              rows={2}
              aria-label={`Excerpt in ${activeLangLabel}`}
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
                  <div className="md-insert-wrap" ref={insertRef}>
                    <button
                      type="button"
                      className={cx('md-insert-btn', insertOpen && 'is-open')}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setInsertOpen((value) => !value)}
                      aria-expanded={insertOpen}
                      aria-haspopup="menu"
                    >
                      {uploading ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />}
                      <span>Insert</span>
                    </button>
                    {insertOpen && (
                      <div className="md-insert-menu" role="menu">
                        <button type="button" onClick={() => chooseAsset('image')} role="menuitem">
                          <ImagePlus size={15} />
                          <span><strong>Image</strong><em>PNG, JPG, WebP, GIF</em></span>
                        </button>
                        <button type="button" onClick={() => chooseAsset('video')} role="menuitem">
                          <Video size={15} />
                          <span><strong>Video</strong><em>MP4 or WebM, up to 20 MB</em></span>
                        </button>
                        <button type="button" onClick={() => chooseAsset('attachment')} role="menuitem">
                          <Paperclip size={15} />
                          <span><strong>Attachment</strong><em>PDF, DOCX, ZIP, audio…</em></span>
                        </button>
                      </div>
                    )}
                    <input
                      ref={assetInputRef}
                      type="file"
                      accept={
                        uploadKind === 'image'
                          ? 'image/*'
                          : uploadKind === 'video'
                            ? 'video/*'
                            : '.pdf,.zip,.docx,.pptx,.xlsx,.txt,.md,.mp3,.m4a,.wav,.ogg'
                      }
                      hidden
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void upload(file, uploadKindRef.current);
                        event.target.value = '';
                      }}
                    />
                  </div>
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
                  if (file) {
                    event.preventDefault();
                    if (/\.docx$/i.test(file.name)) {
                      void importDocx(file);
                      return;
                    }
                    const kind: AssetKind = file.type.startsWith('image/')
                      ? 'image'
                      : file.type.startsWith('video/')
                        ? 'video'
                        : 'attachment';
                    void upload(file, kind);
                  }
                }}
                placeholder="Write in Markdown. Drop an image or .docx in. Type a half-finished thought…"
                spellCheck={false}
              />

              <div className="editor-stats mono">
                <span>{translation.content.trim().split(/\s+/).filter(Boolean).length} words</span>
                <span>{readingTime(translation.content)} min read</span>
                <span>{translation.content.length} characters</span>
                <span className="editor-stats__lang">{activeLangLabel.toUpperCase()}</span>
              </div>
            </div>

            {preview && (
              <aside className={cx('editor-preview', mobilePane !== 'preview' && 'is-hidden-mobile')}>
                <div className="editor-preview__head mono">
                  <span>PREVIEW / {activeLangLabel.toUpperCase()}</span>
                  <button
                    type="button"
                    className={cx('editor-direct-toggle', directEdit && 'is-active')}
                    onClick={toggleDirectEdit}
                    title={directEdit ? 'Convert edits back into Markdown' : 'Edit the rendered article directly'}
                  >
                    {directEdit ? <Check size={12} /> : <Pencil size={12} />}
                    {directEdit ? 'Apply & view' : 'Direct edit'}
                  </button>
                </div>
                <div className={cx('editor-preview__body', directEdit && 'is-direct')}>
                  {directEdit ? (
                    <div
                      ref={editableRef}
                      className="prose editor-preview__editable"
                      contentEditable
                      suppressContentEditableWarning
                      dangerouslySetInnerHTML={{ __html: rendered.html }}
                      onBlur={() => applyDirectEdit()}
                    />
                  ) : (
                    <ArticleHTML html={previewContent.html} />
                  )}
                </div>
                {directEdit && (
                  <p className="editor-direct-note mono">
                    EDITING THE RENDERED ARTICLE · CLICK OUTSIDE TO CONVERT BACK TO MARKDOWN
                    {/(\$\$|```mermaid)/.test(translation.content) && ' · MATH / MERMAID BLOCKS ARE SAFER IN MARKDOWN MODE'}
                  </p>
                )}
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
              <div className="cover-upload">
                <button
                  type="button"
                  className="admin-btn admin-btn--tiny admin-btn--ghost"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={coverUploading}
                >
                  {coverUploading ? <LoaderCircle size={12} className="spin" /> : <UploadCloud size={12} />}
                  {coverUploading ? 'Uploading…' : 'Upload local image'}
                </button>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadCover(file);
                    event.target.value = '';
                  }}
                />
                {isImageCover(draft.cover) && (
                  <span className="cover-upload__preview" style={{ backgroundImage: `url("${draft.cover}")` }} aria-hidden="true" />
                )}
              </div>
            </div>

            <label className="admin-toggle">
              <span>
                <strong>Pin to homepage carousel</strong>
                <span className="admin-hint">Pinned notes rotate in the large Notes card. You can pin more than one.</span>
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
                Remove {activeLangLabel} version
              </button>
            ) : null}
          </section>

          <section className="editor-side__card editor-side__card--actions">
            <span className="eyebrow eyebrow--small">EXCHANGE</span>
            <button
              type="button"
              className="editor-side-action"
              onClick={() => docxInputRef.current?.click()}
              disabled={docxImporting}
            >
              {docxImporting ? <LoaderCircle size={15} className="spin" /> : <FileUp size={15} />}
              <span>{docxImporting ? 'Importing Word…' : 'Import Word .docx'}</span>
              <ArrowUpRight size={13} />
            </button>
            <input
              ref={docxInputRef}
              type="file"
              accept=".docx"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importDocx(file);
                event.target.value = '';
              }}
            />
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

      <ConfirmDialog
        open={Boolean(translateTarget)}
        title={`Replace the ${LANGS.find((item) => item.code === translateTarget)?.label ?? ''} version?`}
        body="That language already has a title or body. Translating will replace it with a fresh machine translation."
        confirmLabel="Translate & replace"
        onConfirm={() => {
          const target = translateTarget;
          setTranslateTarget(null);
          if (target) void doTranslate(target);
        }}
        onCancel={() => setTranslateTarget(null)}
      />

      <div className="editor-saved-mark mono" aria-hidden="true">
        {savedState === 'saved' ? <><Check size={11} /> SAVED IN THIS BROWSER</> : savedState === 'saving' ? 'SAVING…' : 'LOCAL CHANGES'}
      </div>
    </div>
  );
}
