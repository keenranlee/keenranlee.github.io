import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AudioLines,
  Download,
  FolderOpen,
  LoaderCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  deleteTtsItem,
  emptyTtsTrash,
  fetchTtsAudio,
  getEdgeTtsVoices,
  getTtsLibrary,
  getTtsSettings,
  purgeTtsItem,
  restoreTtsItem,
  saveTtsVoice,
  synthesizeEdgeTts,
  type EdgeTtsVoice,
  type TtsItem,
} from '@/admin/security';
import { AdminPageHead } from '@/components/admin/AdminUI';

function signed(value: number, unit: string) {
  const n = Math.round(Number.isFinite(value) ? value : 0);
  return `${n >= 0 ? '+' : ''}${n}${unit}`;
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatTime(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('zh-CN', { hour12: false });
}

const VOICE_STORAGE_KEY = 'keenran-tts-voice-v1';
const VOICE_SHORTNAME_RE = /^[a-z]{2,3}-[A-Za-z]{2,8}(?:-[A-Za-z0-9]+)*Neural$/;

function readLocalVoice() {
  try {
    const value = localStorage.getItem(VOICE_STORAGE_KEY) || '';
    return VOICE_SHORTNAME_RE.test(value) ? value : '';
  } catch {
    return '';
  }
}

function writeLocalVoice(value: string) {
  try {
    if (value) localStorage.setItem(VOICE_STORAGE_KEY, value);
    else localStorage.removeItem(VOICE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function preferredVoice(list: EdgeTtsVoice[]) {
  const preferred =
    list.find((item) => item.ShortName === 'zh-CN-XiaoxiaoNeural') ||
    list.find((item) => item.ShortName === 'zh-CN-YunxiNeural') ||
    list.find((item) => item.ShortName === 'en-US-EmmaMultilingualNeural') ||
    list[0];
  return preferred?.ShortName || '';
}

export function TtsView() {
  const [voices, setVoices] = useState<EdgeTtsVoice[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(true);
  const [voicesError, setVoicesError] = useState('');
  const [voiceFilter, setVoiceFilter] = useState('');
  const [voice, setVoice] = useState(() => readLocalVoice());
  const [savedVoice, setSavedVoice] = useState(() => readLocalVoice());
  const [voiceSaving, setVoiceSaving] = useState<'idle' | 'saving' | 'error'>('idle');
  const [text, setText] = useState('');
  const [rate, setRate] = useState(0);
  const [volume, setVolume] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [items, setItems] = useState<TtsItem[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [tab, setTab] = useState<'library' | 'trash'>('library');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clip, setClip] = useState<{ item: TtsItem; url: string } | null>(null);
  const urlRef = useRef('');
  const mountedRef = useRef(true);
  const savedVoiceRef = useRef(readLocalVoice());
  const syncedVoiceRef = useRef('');
  const syncingVoiceRef = useRef('');
  const userChangedVoiceRef = useRef(false);

  const persistVoice = async (next: string) => {
    const clean = next.trim();
    if (!clean || !VOICE_SHORTNAME_RE.test(clean)) return;
    savedVoiceRef.current = clean;
    writeLocalVoice(clean);
    if (syncedVoiceRef.current === clean) {
      setSavedVoice(clean);
      setVoiceSaving('idle');
      return;
    }
    if (syncingVoiceRef.current === clean) return;
    syncingVoiceRef.current = clean;
    if (mountedRef.current) setVoiceSaving('saving');
    try {
      const res = await saveTtsVoice(clean);
      const stored = res.settings?.voice || clean;
      syncedVoiceRef.current = stored;
      savedVoiceRef.current = stored;
      writeLocalVoice(stored);
      if (!mountedRef.current) return;
      setSavedVoice(stored);
      setVoiceSaving('idle');
      setVoice((current) => (current === clean ? stored : current));
    } catch {
      if (!mountedRef.current) return;
      setVoiceSaving('error');
    } finally {
      if (syncingVoiceRef.current === clean) syncingVoiceRef.current = '';
    }
  };

  const loadVoices = async (options: { syncSettings?: boolean } = {}) => {
    setVoicesLoading(true);
    setVoicesError('');
    try {
      const [res, pref] = await Promise.all([
        getEdgeTtsVoices(),
        options.syncSettings ? getTtsSettings().catch(() => null) : Promise.resolve(null),
      ]);
      const list = Array.isArray(res.voices) ? res.voices : [];
      if (options.syncSettings && pref?.settings && !userChangedVoiceRef.current) {
        const serverVoice = typeof pref.settings.voice === 'string' ? pref.settings.voice.trim() : '';
        if (serverVoice && VOICE_SHORTNAME_RE.test(serverVoice)) {
          syncedVoiceRef.current = serverVoice;
          savedVoiceRef.current = serverVoice;
          writeLocalVoice(serverVoice);
          if (mountedRef.current) setSavedVoice(serverVoice);
        } else {
          syncedVoiceRef.current = '';
          const localVoice = savedVoiceRef.current || readLocalVoice();
          if (localVoice && VOICE_SHORTNAME_RE.test(localVoice)) {
            savedVoiceRef.current = localVoice;
            // No default saved in the backend yet: promote this computer's remembered voice.
            void persistVoice(localVoice);
          }
        }
      }
      if (!mountedRef.current) return;
      const serverVoice = options.syncSettings && !userChangedVoiceRef.current && pref?.settings && typeof pref.settings.voice === 'string'
        ? pref.settings.voice.trim()
        : '';
      setVoices(list);
      setVoice((current) => {
        if (serverVoice && VOICE_SHORTNAME_RE.test(serverVoice) && list.some((item) => item.ShortName === serverVoice)) {
          return serverVoice;
        }
        if (current && list.some((item) => item.ShortName === current)) return current;
        const saved = savedVoiceRef.current;
        if (saved && list.some((item) => item.ShortName === saved)) return saved;
        return preferredVoice(list);
      });
    } catch (err) {
      if (mountedRef.current) setVoicesError(err instanceof Error ? err.message : 'Edge TTS 声音列表加载失败。');
    } finally {
      if (mountedRef.current) setVoicesLoading(false);
    }
  };

  const changeVoice = (next: string) => {
    userChangedVoiceRef.current = true;
    setVoice(next);
    void persistVoice(next);
  };

  const loadLibrary = async () => {
    setLibraryLoading(true);
    try {
      const res = await getTtsLibrary();
      setItems(Array.isArray(res.items) ? res.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'TTS 音频库加载失败。');
    } finally {
      setLibraryLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    void loadVoices({ syncSettings: true });
    void loadLibrary();
    return () => {
      mountedRef.current = false;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredVoices = useMemo(() => {
    const q = voiceFilter.trim().toLowerCase();
    const list = q
      ? voices.filter(
          (item) =>
            item.ShortName.toLowerCase().includes(q) ||
            item.FriendlyName.toLowerCase().includes(q) ||
            item.Locale.toLowerCase().includes(q) ||
            item.Gender.toLowerCase().includes(q),
        )
      : voices;
    if (voice && !list.some((item) => item.ShortName === voice)) {
      const selected = voices.find((item) => item.ShortName === voice);
      if (selected) return [selected, ...list];
    }
    return list;
  }, [voices, voiceFilter, voice]);

  const activeItems = useMemo(() => items.filter((item) => !item.deletedAt), [items]);
  const trashedItems = useMemo(() => items.filter((item) => Boolean(item.deletedAt)), [items]);

  const playItem = async (item: TtsItem) => {
    if (busyId) return;
    setError('');
    setBusyId(item.id);
    try {
      const blob = await fetchTtsAudio(item.id);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setClip({ item, url });
    } catch (err) {
      setError(err instanceof Error ? err.message : '音频加载失败。');
    } finally {
      setBusyId(null);
    }
  };

  const downloadItem = async (item: TtsItem) => {
    try {
      let url = clip?.item.id === item.id ? clip.url : '';
      let temporary = false;
      if (!url) {
        const blob = await fetchTtsAudio(item.id);
        url = URL.createObjectURL(blob);
        temporary = true;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = `edge-tts-${item.voice}-${item.id}.mp3`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (temporary) window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : '下载失败。');
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    const clean = text.trim();
    if (!clean) {
      setError('请输入要合成的文本。');
      return;
    }
    if (!voice) {
      setError('请选择声音。');
      return;
    }
    setBusy(true);
    try {
      const res = await synthesizeEdgeTts({
        text: clean,
        voice,
        rate: signed(rate, '%'),
        volume: signed(volume, '%'),
        pitch: signed(pitch, 'Hz'),
      });
      const item = res.item;
      if (item.voice && item.voice !== syncedVoiceRef.current) void persistVoice(item.voice);
      setItems((prev) => [item, ...prev.filter((entry) => entry.id !== item.id)]);
      setNotice('已合成并保存到私有数据仓库的 TTS 音频库。');
      await playItem(item);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edge TTS 语音合成失败。');
    } finally {
      setBusy(false);
    }
  };

  const moveToTrash = async (item: TtsItem) => {
    setBusyId(item.id);
    setError('');
    setNotice('');
    try {
      const res = await deleteTtsItem(item.id);
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? res.item : entry)));
      setNotice('已移到回收站，可随时恢复或清空回收站。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '移到回收站失败。');
    } finally {
      setBusyId(null);
    }
  };

  const restoreItem = async (item: TtsItem) => {
    setBusyId(item.id);
    setError('');
    setNotice('');
    try {
      const res = await restoreTtsItem(item.id);
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? res.item : entry)));
      setNotice('已从回收站恢复。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '恢复失败。');
    } finally {
      setBusyId(null);
    }
  };

  const purgeItem = async (item: TtsItem) => {
    if (!window.confirm('彻底删除后将无法恢复，确定删除这条 TTS 音频吗？')) return;
    setBusyId(item.id);
    setError('');
    setNotice('');
    try {
      await purgeTtsItem(item.id);
      setItems((prev) => prev.filter((entry) => entry.id !== item.id));
      if (clip?.item.id === item.id) setClip(null);
      setNotice('已永久删除。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '永久删除失败。');
    } finally {
      setBusyId(null);
    }
  };

  const emptyTrash = async () => {
    if (!trashedItems.length) return;
    if (!window.confirm(`确定清空回收站中的 ${trashedItems.length} 条音频吗？此操作无法恢复。`)) return;
    setBusyId('empty');
    setError('');
    setNotice('');
    try {
      const res = await emptyTtsTrash();
      setItems((prev) => prev.filter((entry) => !entry.deletedAt));
      if (clip && clip.item.deletedAt) setClip(null);
      setNotice(`回收站已清空（${res.deleted} 条）。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '清空回收站失败。');
    } finally {
      setBusyId(null);
    }
  };

  const shownItems = tab === 'library' ? activeItems : trashedItems;
  const voiceStatusText =
    voiceSaving === 'saving'
      ? '正在把该声音设为默认…'
      : voiceSaving === 'error'
        ? '默认声音同步失败，仅本机记住'
        : voice && savedVoice === voice
          ? '默认声音 · 已同步到后台，换电脑登录也会默认选中'
          : voice
            ? '切换声音后会自动记住为默认声音'
            : '';

  return (
    <div className="admin-view tts-view">
      <AdminPageHead
        eyebrow="Voice / Edge TTS"
        title="Text to speech."
        subtitle="使用 Microsoft Edge TTS 在线神经语音合成。生成的 MP3 自动保存到私有数据仓库，数量不限；删除会先进入回收站，可恢复或清空回收站。选择的声音会自动保存为后台默认值，换电脑登录也会默认选中。"
        actions={
          <button type="button" className="admin-btn admin-btn--ghost" onClick={() => void loadVoices()} disabled={voicesLoading}>
            {voicesLoading ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
            {voicesLoading ? '刷新中…' : '刷新声音列表'}
          </button>
        }
      />

      {voicesError && <div className="admin-banner admin-banner--error">{voicesError}</div>}
      {error && <div className="admin-banner admin-banner--error">{error}</div>}
      {notice && <div className="admin-banner mail-success">{notice}</div>}

      <form className="admin-card tts-form" onSubmit={submit}>
        <div className="admin-card__head">
          <div>
            <span className="eyebrow eyebrow--small">EDGE TTS / SYNTHESIZE</span>
            <h2>Say something.</h2>
          </div>
          <AudioLines size={18} color="var(--muted)" />
        </div>

        <label className="admin-field">
          <span className="admin-label">Text · {text.length} characters</span>
          <textarea
            className="admin-input tts-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="输入要转换成语音的文字…"
            rows={8}
          />
        </label>

        <div className="tts-voice-row">
          <label className="admin-field tts-voice-filter">
            <span className="admin-label">Search voices</span>
            <input
              className="admin-input"
              value={voiceFilter}
              onChange={(event) => setVoiceFilter(event.target.value)}
              placeholder="zh-CN / Xiaoxiao / Female…"
              spellCheck={false}
            />
          </label>
          <label className="admin-field tts-voice-select">
            <span className="admin-label">Voice ({voices.length} available)</span>
            <select
              className="admin-input"
              value={voice}
              onChange={(event) => changeVoice(event.target.value)}
              disabled={voicesLoading || voices.length === 0}
            >
              {voicesLoading && <option value="">正在加载声音列表…</option>}
              {!voicesLoading && filteredVoices.length === 0 && <option value="">没有匹配的声音</option>}
              {filteredVoices.map((item) => (
                <option key={item.ShortName} value={item.ShortName}>
                  {item.ShortName} · {item.Gender} · {item.Locale}
                </option>
              ))}
            </select>
            {voiceStatusText && (
              <span className={`tts-voice-status mono${voiceSaving === 'error' ? ' is-error' : ''}`}>{voiceStatusText}</span>
            )}
          </label>
        </div>

        <div className="tts-prosody-grid">
          <label className="admin-field">
            <span className="admin-label">Rate · {signed(rate, '%')}</span>
            <input
              className="admin-input"
              type="number"
              min={-90}
              max={200}
              step={5}
              value={rate}
              onChange={(event) => setRate(Math.max(-90, Math.min(200, Number(event.target.value) || 0)))}
            />
          </label>
          <label className="admin-field">
            <span className="admin-label">Pitch · {signed(pitch, 'Hz')}</span>
            <input
              className="admin-input"
              type="number"
              min={-100}
              max={100}
              step={5}
              value={pitch}
              onChange={(event) => setPitch(Math.max(-100, Math.min(100, Number(event.target.value) || 0)))}
            />
          </label>
          <label className="admin-field">
            <span className="admin-label">Volume · {signed(volume, '%')}</span>
            <input
              className="admin-input"
              type="number"
              min={-100}
              max={100}
              step={5}
              value={volume}
              onChange={(event) => setVolume(Math.max(-100, Math.min(100, Number(event.target.value) || 0)))}
            />
          </label>
        </div>

        <div className="tts-actions">
          <span className="mono tts-preview-line">
            {voice || 'no voice'} · rate {signed(rate, '%')} · pitch {signed(pitch, 'Hz')} · volume {signed(volume, '%')} · 文本长度不限
          </span>
          <button type="submit" className="admin-btn admin-btn--primary" disabled={busy || voicesLoading || !voice}>
            {busy ? <LoaderCircle size={14} className="spin" /> : <Volume2 size={14} />}
            {busy ? '正在合成并保存…' : '合成语音'}
          </button>
        </div>
      </form>

      {clip && (
        <section className="admin-card tts-result">
          <div className="admin-card__head">
            <div>
              <span className="eyebrow eyebrow--small">NOW PLAYING / MP3</span>
              <h2>{clip.item.voice}</h2>
            </div>
            <button type="button" className="admin-btn admin-btn--ghost" onClick={() => void downloadItem(clip.item)}>
              <Download size={14} /> 下载 MP3
            </button>
          </div>
          <audio key={`${clip.item.id}-${clip.url}`} className="tts-audio" controls autoPlay src={clip.url} />
          <div className="tts-result__meta mono">
            <span>{formatTime(clip.item.createdAt)}</span>
            <span>·</span>
            <span>{formatBytes(clip.item.bytes)}</span>
            <span>·</span>
            <span>{clip.item.rate} / {clip.item.pitch} / {clip.item.volume}</span>
            {clip.item.deletedAt && <span className="tts-trashed-tag">回收站</span>}
          </div>
          <p className="tts-result__text">{clip.item.text}</p>
        </section>
      )}

      <section className="admin-card tts-library">
        <div className="admin-card__head">
          <div>
            <span className="eyebrow eyebrow--small">TTS LIBRARY / PRIVATE DATA REPO</span>
            <h2>Saved audio</h2>
          </div>
          <div className="tts-library__tools">
            <button
              type="button"
              className={`admin-btn admin-btn--tiny ${tab === 'library' ? 'admin-btn--primary' : 'admin-btn--ghost'}`}
              onClick={() => setTab('library')}
            >
              <FolderOpen size={12} /> 已保存 {activeItems.length}
            </button>
            <button
              type="button"
              className={`admin-btn admin-btn--tiny ${tab === 'trash' ? 'admin-btn--primary' : 'admin-btn--ghost'}`}
              onClick={() => setTab('trash')}
            >
              <Trash2 size={12} /> 回收站 {trashedItems.length}
            </button>
            {tab === 'trash' && trashedItems.length > 0 && (
              <button
                type="button"
                className="admin-btn admin-btn--tiny admin-btn--ghost tts-empty-trash"
                onClick={() => void emptyTrash()}
                disabled={busyId === 'empty'}
              >
                {busyId === 'empty' ? <LoaderCircle size={12} className="spin" /> : <Trash2 size={12} />} 清空回收站
              </button>
            )}
            <button type="button" className="admin-icon-btn" onClick={() => void loadLibrary()} aria-label="Refresh TTS library" title="刷新">
              {libraryLoading ? <LoaderCircle size={13} className="spin" /> : <RefreshCw size={13} />}
            </button>
          </div>
        </div>

        {shownItems.length === 0 ? (
          <p className="tts-library__empty">
            {tab === 'trash' ? '回收站是空的。' : '还没有保存的音频。合成后会保存在这里的私有数据仓库中。'}
          </p>
        ) : (
          <div className="tts-library__list">
            {shownItems.map((item) => (
              <article className={`tts-library__item${clip?.item.id === item.id ? ' is-playing' : ''}`} key={item.id}>
                <div className="tts-library__head">
                  <div className="tts-library__meta mono">
                    <span>{formatTime(item.createdAt)}</span>
                    <span>·</span>
                    <span>{item.voice}</span>
                    <span>·</span>
                    <span>{item.text.length} 字</span>
                    <span>·</span>
                    <span>{formatBytes(item.bytes)}</span>
                    {item.deletedAt && <span className="tts-trashed-tag">回收站 · {formatTime(item.deletedAt)}</span>}
                  </div>
                  <div className="tts-library__actions">
                    <button
                      type="button"
                      className="admin-btn admin-btn--tiny admin-btn--ghost"
                      onClick={() => void playItem(item)}
                      disabled={busyId === item.id}
                    >
                      {busyId === item.id ? <LoaderCircle size={12} className="spin" /> : <Play size={12} />} 播放
                    </button>
                    <button
                      type="button"
                      className="admin-btn admin-btn--tiny admin-btn--ghost"
                      onClick={() => void downloadItem(item)}
                    >
                      <Download size={12} /> 下载
                    </button>
                    {item.deletedAt ? (
                      <>
                        <button
                          type="button"
                          className="admin-btn admin-btn--tiny admin-btn--ghost"
                          onClick={() => void restoreItem(item)}
                          disabled={busyId === item.id}
                        >
                          <RotateCcw size={12} /> 恢复
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn--tiny archive-block-btn"
                          onClick={() => void purgeItem(item)}
                          disabled={busyId === item.id}
                        >
                          <Trash2 size={12} /> 彻底删除
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="admin-btn admin-btn--tiny admin-btn--ghost"
                        onClick={() => void moveToTrash(item)}
                        disabled={busyId === item.id}
                      >
                        <Trash2 size={12} /> 移到回收站
                      </button>
                    )}
                  </div>
                </div>
                <p className="tts-library__text">{item.text}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
