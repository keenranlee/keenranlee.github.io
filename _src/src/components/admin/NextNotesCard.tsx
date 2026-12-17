import { useEffect, useState } from 'react';
import { Check, LoaderCircle, RefreshCw, Save } from 'lucide-react';
import { loadRemoteTextFile, publishTextFile } from '@/admin/github';

interface NextNotesCardProps {
  tokenReady: boolean;
}

const FILE = 'notes.json';

export function NextNotesCard({ tokenReady }: NextNotesCardProps) {
  const [text, setText] = useState('');
  const [savedText, setSavedText] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!tokenReady) return;
    setLoading(true);
    setError(null);
    setStatus(null);
    try {
      const remote = await loadRemoteTextFile(FILE);
      let next = '';
      if (remote.text.trim()) {
        try {
          const parsed = JSON.parse(remote.text) as { next?: unknown };
          if (typeof parsed.next === 'string') next = parsed.next;
          else if (Array.isArray(parsed.next)) next = parsed.next.filter((x) => typeof x === 'string').join('\n');
        } catch {
          throw new Error('site-data/notes.json is not valid JSON.');
        }
      }
      setText(next);
      setSavedText(next);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load notes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenReady]);

  const save = async () => {
    if (!tokenReady) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const payload = {
        version: 1,
        updatedAt: new Date().toISOString(),
        next: text,
      };
      await publishTextFile(FILE, `${JSON.stringify(payload, null, 2)}\n`, 'chore(notes): update next notes');
      setSavedText(text);
      setStatus('Saved to site-data/notes.json');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save notes.');
    } finally {
      setSaving(false);
    }
  };

  const dirty = text !== savedText;

  return (
    <section className="admin-card next-card">
      <div className="next-card__head">
        <span className="eyebrow eyebrow--small">NEXT / NOTES TO SELF</span>
        <div className="next-card__tools">
          <button
            type="button"
            className="admin-icon-btn"
            onClick={() => void load()}
            disabled={!tokenReady || loading}
            aria-label="Reload notes"
            title="Reload from site-data"
          >
            <RefreshCw size={13} className={loading ? 'spin' : undefined} />
          </button>
          <button
            type="button"
            className="admin-btn admin-btn--tiny admin-btn--primary"
            onClick={() => void save()}
            disabled={!tokenReady || saving || !dirty}
          >
            {saving ? <LoaderCircle size={12} className="spin" /> : dirty ? <Save size={12} /> : <Check size={12} />}
            {saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}
          </button>
        </div>
      </div>
      <p className="next-card__hint">
        One thing per line. Stored in <code>site-data/notes.json</code> so it follows you across devices.
      </p>
      {!tokenReady ? (
        <p className="next-card__empty">Connect GitHub in Settings to read and edit these notes.</p>
      ) : (
        <textarea
          className="next-card__input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={'What to do next…\nOne line per item.'}
          rows={6}
          spellCheck={false}
        />
      )}
      {status && <p className="next-card__status mono">{status}</p>}
      {error && <p className="next-card__error">{error}</p>}
    </section>
  );
}
