import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AudioLines, Download, LoaderCircle, RefreshCw, Volume2 } from 'lucide-react';
import { getEdgeTtsVoices, synthesizeEdgeTts, type EdgeTtsVoice } from '@/admin/security';
import { AdminPageHead } from '@/components/admin/AdminUI';

function signed(value: number, unit: string) {
  const n = Math.round(Number.isFinite(value) ? value : 0);
  return `${n >= 0 ? '+' : ''}${n}${unit}`;
}

export function TtsView() {
  const [voices, setVoices] = useState<EdgeTtsVoice[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(true);
  const [voicesError, setVoicesError] = useState('');
  const [voiceFilter, setVoiceFilter] = useState('');
  const [voice, setVoice] = useState('');
  const [text, setText] = useState('');
  const [rate, setRate] = useState(0);
  const [volume, setVolume] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [clip, setClip] = useState<{ url: string; filename: string; voice: string; text: string; bytes: number } | null>(null);
  const urlRef = useRef('');

  const loadVoices = async () => {
    setVoicesLoading(true);
    setVoicesError('');
    try {
      const res = await getEdgeTtsVoices();
      const list = Array.isArray(res.voices) ? res.voices : [];
      setVoices(list);
      setVoice((current) => {
        if (current && list.some((item) => item.ShortName === current)) return current;
        const preferred =
          list.find((item) => item.ShortName === 'zh-CN-XiaoxiaoNeural') ||
          list.find((item) => item.ShortName === 'zh-CN-YunxiNeural') ||
          list.find((item) => item.ShortName === 'en-US-EmmaMultilingualNeural') ||
          list[0];
        return preferred?.ShortName || '';
      });
    } catch (err) {
      setVoicesError(err instanceof Error ? err.message : 'Edge TTS 声音列表加载失败。');
    } finally {
      setVoicesLoading(false);
    }
  };

  useEffect(() => {
    void loadVoices();
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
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

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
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
      const blob = await synthesizeEdgeTts({
        text: clean,
        voice,
        rate: signed(rate, '%'),
        volume: signed(volume, '%'),
        pitch: signed(pitch, 'Hz'),
      });
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      setClip({
        url,
        filename: `edge-tts-${voice}-${stamp}.mp3`,
        voice,
        text: clean,
        bytes: blob.size,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edge TTS 语音合成失败。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-view tts-view">
      <AdminPageHead
        eyebrow="Voice / Edge TTS"
        title="Text to speech."
        subtitle="使用 Microsoft Edge TTS 在线神经语音合成，支持中文、英文、粤语等多种声音与语速/音调/音量调节。音频由后端生成后直接返回浏览器，可在线试听或下载 MP3。"
        actions={
          <button type="button" className="admin-btn admin-btn--ghost" onClick={() => void loadVoices()} disabled={voicesLoading}>
            {voicesLoading ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
            {voicesLoading ? '刷新中…' : '刷新声音列表'}
          </button>
        }
      />

      {voicesError && <div className="admin-banner admin-banner--error">{voicesError}</div>}
      {error && <div className="admin-banner admin-banner--error">{error}</div>}

      <form className="admin-card tts-form" onSubmit={submit}>
        <div className="admin-card__head">
          <div>
            <span className="eyebrow eyebrow--small">EDGE TTS / SYNTHESIZE</span>
            <h2>Say something.</h2>
          </div>
          <AudioLines size={18} color="var(--muted)" />
        </div>

        <label className="admin-field">
          <span className="admin-label">Text · {text.length}/6000</span>
          <textarea
            className="admin-input tts-text"
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, 6000))}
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
              onChange={(event) => setVoice(event.target.value)}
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
            {voice || 'no voice'} · rate {signed(rate, '%')} · pitch {signed(pitch, 'Hz')} · volume {signed(volume, '%')}
          </span>
          <button type="submit" className="admin-btn admin-btn--primary" disabled={busy || voicesLoading || !voice}>
            {busy ? <LoaderCircle size={14} className="spin" /> : <Volume2 size={14} />}
            {busy ? '正在合成…' : '合成语音'}
          </button>
        </div>
      </form>

      {clip && (
        <section className="admin-card tts-result">
          <div className="admin-card__head">
            <div>
              <span className="eyebrow eyebrow--small">RESULT / MP3</span>
              <h2>Generated audio</h2>
            </div>
            <a className="admin-btn admin-btn--ghost" href={clip.url} download={clip.filename}>
              <Download size={14} /> 下载 MP3
            </a>
          </div>
          <audio className="tts-audio" controls autoPlay src={clip.url} />
          <div className="tts-result__meta mono">
            <span>{clip.voice}</span>
            <span>·</span>
            <span>{Math.max(1, Math.round(clip.bytes / 1024))} KB</span>
            <span>·</span>
            <span>{clip.filename}</span>
          </div>
          <p className="tts-result__text">{clip.text}</p>
        </section>
      )}
    </div>
  );
}
