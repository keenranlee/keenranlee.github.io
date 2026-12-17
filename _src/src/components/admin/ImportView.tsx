import { AlertTriangle, Check, FileUp, Plus, Sparkles, Trash2, UploadCloud, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { DraftPost, Lang } from '@/types';
import { parseButterflyMarkdown, type ImportResult } from '@/admin/import';
import { docxToMarkdown } from '@/admin/convert';
import { newDraftKey } from '@/admin/drafts';
import { formatDateForAdmin, uniqueSlug } from '@/admin/utils';
import { AdminEmpty, AdminPageHead } from '@/components/admin/AdminUI';
import { cx } from '@/lib/utils';

interface ParsedFile {
  id: string;
  filename: string;
  raw: string;
  result: ImportResult;
}

interface ImportViewProps {
  existingSlugs: string[];
  onImport: (drafts: DraftPost[]) => void;
}

type LanguageChoice = 'auto' | Lang;

const LANGUAGES: Array<[LanguageChoice, string]> = [
  ['auto', 'Auto-detect'],
  ['zh', '简体中文'],
  ['yue', '粵語'],
  ['en', 'English'],
];

export function ImportView({ existingSlugs, onImport }: ImportViewProps) {
  const [files, setFiles] = useState<ParsedFile[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [language, setLanguage] = useState<LanguageChoice>('auto');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const parseText = (filename: string, raw: string, choice: LanguageChoice): ParsedFile | null => {
    try {
      const result = parseButterflyMarkdown(filename, raw, choice === 'auto' ? undefined : choice);
      return {
        id: `${filename}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        filename,
        raw,
        result,
      };
    } catch (error) {
      setErrors((current) => [
        ...current,
        `${filename}: ${error instanceof Error ? error.message : 'Could not parse file.'}`,
      ]);
      return null;
    }
  };

  useEffect(() => {
    if (!files.length) return;
    setFiles((current) =>
      current
        .map((file) => {
          try {
            const result = parseButterflyMarkdown(
              file.filename,
              file.raw,
              language === 'auto' ? undefined : language,
            );
            return { ...file, result };
          } catch {
            return file;
          }
        })
        .filter(Boolean),
    );
    // Only re-parse when the language choice changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  const addFiles = async (incoming: FileList | File[]) => {
    setErrors([]);
    setBusy(true);
    const accepted: ParsedFile[] = [];
    for (const file of Array.from(incoming)) {
      if (!/\.docx$/i.test(file.name)) {
        setErrors((current) => [...current, `${file.name}: only .docx Word documents are supported.`]);
        continue;
      }
      if (file.size > 15 * 1024 * 1024) {
        setErrors((current) => [...current, `${file.name}: Word documents must be under 15 MB.`]);
        continue;
      }
      try {
        const converted = await docxToMarkdown(file);
        const parsed = parseText(file.name, converted.markdown, language);
        if (parsed) {
          parsed.result.warnings = [...converted.warnings, ...parsed.result.warnings];
          accepted.push(parsed);
        }
      } catch (error) {
        setErrors((current) => [
          ...current,
          `${file.name}: ${error instanceof Error ? error.message : 'Could not convert the Word document.'}`,
        ]);
      }
    }
    if (accepted.length) setFiles((current) => [...current, ...accepted]);
    setBusy(false);
  };

  const importAll = () => {
    if (!files.length) return;
    const used = new Set(existingSlugs);
    const now = new Date().toISOString();
    const drafts: DraftPost[] = files.map((file) => {
      const slug = uniqueSlug(file.result.post.slug, used);
      used.add(slug);
      return {
        ...file.result.post,
        slug,
        localKey: newDraftKey(),
        savedAt: now,
        dirty: true,
      };
    });
    onImport(drafts);
  };

  const totalWarnings = files.reduce((sum, file) => sum + file.result.warnings.length, 0);

  return (
    <div className="admin-view import-view">
      <AdminPageHead
        eyebrow="Word import"
        title="Import .docx documents."
        subtitle="Drop a Word file, check the converted draft, then edit and publish it like any other note. Nothing gets published until you say so."
        actions={
          <button type="button" className="admin-btn admin-btn--primary" onClick={importAll} disabled={!files.length}>
            <Plus size={15} /> Add {files.length || ''} draft{files.length === 1 ? '' : 's'}
          </button>
        }
      />

      <div className="import-layout">
        <div className="import-left">
          <div
            className={cx('import-drop', dragActive && 'is-dragging')}
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              void addFiles(event.dataTransfer.files);
            }}
          >
            <div className="import-drop__icon"><UploadCloud size={28} /></div>
            <span className="eyebrow">DROP .DOCX FILES HERE</span>
            <h2>Word → Studio draft</h2>
            <p>Headings, lists, tables and links are converted to Markdown. Embedded Word images are flagged so you can upload them cleanly.</p>
            <button type="button" className="admin-btn admin-btn--ghost" onClick={() => inputRef.current?.click()} disabled={busy}>
              <FileUp size={14} /> {busy ? 'Converting…' : 'Choose .docx files'}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".docx"
              multiple
              hidden
              onChange={(event) => {
                if (event.target.files) void addFiles(event.target.files);
                event.target.value = '';
              }}
            />
            <span className="import-drop__hint mono">MULTIPLE FILES · DOCX 15 MB MAX</span>
          </div>

          <div className="admin-card import-language">
            <span className="eyebrow eyebrow--small">DOCUMENT LANGUAGE</span>
            <p>Pick the language of the document, or let the studio detect it from the text.</p>
            <div className="import-language__options">
              {LANGUAGES.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={cx('import-lang-btn', language === value && 'is-active')}
                  onClick={() => setLanguage(value)}
                >
                  {language === value && <Check size={12} />} {label}
                </button>
              ))}
            </div>
          </div>

          <div className="import-info">
            <Sparkles size={15} />
            <div>
              <strong>Word documents only</strong>
              <p>.docx files are converted to Markdown and become local drafts. Existing notes can be edited directly in Notes.</p>
            </div>
          </div>

          {errors.length > 0 && (
            <div className="import-errors">
              {errors.map((error) => (
                <p key={error}><AlertTriangle size={13} /> {error}</p>
              ))}
            </div>
          )}
        </div>

        <div className="import-queue">
          <div className="import-queue__head">
            <div>
              <span className="eyebrow eyebrow--small">IMPORT QUEUE</span>
              <h2>Ready to review.</h2>
            </div>
            {files.length > 0 && (
              <button type="button" className="admin-btn admin-btn--tiny admin-btn--ghost" onClick={() => setFiles([])}>
                <Trash2 size={12} /> Clear all
              </button>
            )}
          </div>

          {files.length === 0 ? (
            <AdminEmpty
              icon={<FileUp size={24} />}
              title="Queue is empty."
              body="Drop a .docx document on the left. Its title, date and tags will appear here before anything touches your drafts."
            />
          ) : (
            <div className="import-list">
              {files.map((file) => {
                const post = file.result.post;
                return (
                  <div className="import-item" key={file.id}>
                    <div className="import-item__top">
                      <span className={cx('admin-lang', `admin-lang--${file.result.detectedLang}`)}>
                        {file.result.detectedLang === 'yue' ? '粵' : file.result.detectedLang === 'zh' ? '简' : 'EN'}
                      </span>
                      <span className="mono import-item__file">{file.filename}</span>
                      <button
                        type="button"
                        className="admin-icon-btn"
                        onClick={() => setFiles((current) => current.filter((item) => item.id !== file.id))}
                        aria-label="Remove from queue"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <h3>{file.result.post.translations[file.result.detectedLang]?.title}</h3>
                    <span className="mono import-item__meta">
                      {formatDateForAdmin(post.date)} · /{post.slug}
                    </span>
                    <div className="import-item__tags">
                      {post.tags.slice(0, 5).map((tag) => (
                        <span className="tag tag--small" key={tag}>{tag}</span>
                      ))}
                    </div>
                    {file.result.warnings.length > 0 && (
                      <div className="import-item__warnings">
                        {file.result.warnings.map((warning) => (
                          <p key={warning}><AlertTriangle size={11} /> {warning}</p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {totalWarnings > 0 && (
            <p className="import-queue__warning mono">
              {totalWarnings} WARNING{totalWarnings === 1 ? '' : 'S'} / CHECK BEFORE PUBLISHING
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
