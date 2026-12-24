import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Disc3,
  LoaderCircle,
  MoveHorizontal,
  Music2,
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useSiteConfig } from '@/lib/site-config';
import { useToyStorage } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './ToyMusic.css';

const STORAGE_KEY = 'toy-music';

const TOY_MUSIC_TEXT = {
  en: {
    eyebrow: 'TOY MUSIC',
    emptyTitle: 'Music API not connected yet',
    emptyBody:
      'Add a Meting API URL in the site config to enable the private player. No iframe, no redirects — just audio.',
    playlists: 'Playlists',
    nowPlaying: 'Now playing',
    play: 'Play',
    pause: 'Pause',
    prev: 'Previous track',
    next: 'Next track',
    seek: 'Seek',
    volume: 'Volume',
    mute: 'Mute',
    unmute: 'Unmute',
    tapPlay: 'Tap play to start',
    audioError: 'Playback failed — try the next track or tap play again.',
    loadFailed: 'Could not load this playlist.',
    emptyTracks: 'No playable tracks in this playlist.',
    retry: 'Retry',
    unknownArtist: 'Unknown artist',
    track: 'Track',
    noPlaylist: 'No playlists configured.',
  },
  yue: {
    eyebrow: 'TOY MUSIC',
    emptyTitle: '音樂接口仲未接通',
    emptyBody:
      '喺站點設定入面填入 Meting API 地址，私人播放器就會喺度直接播放歌單，唔使用 iframe。',
    playlists: '歌單',
    nowPlaying: '播放緊',
    play: '播放',
    pause: '暫停',
    prev: '上一首',
    next: '下一首',
    seek: '播放進度',
    volume: '音量',
    mute: '靜音',
    unmute: '取消靜音',
    tapPlay: '撳播放掣開始',
    audioError: '播放失敗，試下下一首或者再撳播放。',
    loadFailed: '載入歌單失敗。',
    emptyTracks: '呢個歌單入面暫時冇播得嘅歌。',
    retry: '重試',
    unknownArtist: '未知歌手',
    track: '曲目',
    noPlaylist: '仲未配置歌單。',
  },
  zh: {
    eyebrow: 'TOY MUSIC',
    emptyTitle: '音乐接口尚未接通',
    emptyBody:
      '在站点配置里填入 Meting API 地址，私人播放器就会在这里直接播放歌单，不用 iframe。',
    playlists: '歌单',
    nowPlaying: '正在播放',
    play: '播放',
    pause: '暂停',
    prev: '上一首',
    next: '下一首',
    seek: '播放进度',
    volume: '音量',
    mute: '静音',
    unmute: '取消静音',
    tapPlay: '点按播放键开始',
    audioError: '播放失败，试试下一首或再点一次播放。',
    loadFailed: '歌单加载失败。',
    emptyTracks: '这个歌单里暂时没有可播放的歌曲。',
    retry: '重试',
    unknownArtist: '未知歌手',
    track: '曲目',
    noPlaylist: '还没有配置歌单。',
  },
} as const;

interface MusicPrefs {
  playlistId: string;
  trackIndex: number;
  volume: number;
}

const DEFAULT_PREFS: MusicPrefs = { playlistId: '', trackIndex: 0, volume: 0.7 };

interface MetingTrack {
  title: string;
  author: string;
  url: string;
  pic?: string;
  lrc?: string;
}

interface RawTrack {
  title?: unknown;
  name?: unknown;
  author?: unknown;
  artist?: unknown;
  url?: unknown;
  pic?: unknown;
  lrc?: unknown;
}

interface LoadError {
  kind: 'empty' | 'failed';
  detail: string;
}

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

async function metingAuth(secret: string, message: string) {
  if (!secret) return '';
  try {
    if (!globalThis.crypto?.subtle) return '';
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-1' },
      false,
      ['sign'],
    );
    const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
    return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

function parseTracks(data: unknown): MetingTrack[] {
  let raw: unknown[] = [];
  if (Array.isArray(data)) raw = data;
  else if (data && typeof data === 'object' && Array.isArray((data as { data?: unknown }).data)) {
    raw = (data as { data: unknown[] }).data;
  }

  const tracks: MetingTrack[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as RawTrack;
    if (typeof r.url !== 'string' || !r.url.trim()) continue;
    const title =
      typeof r.title === 'string' && r.title.trim()
        ? r.title.trim()
        : typeof r.name === 'string' && r.name.trim()
          ? r.name.trim()
          : '';
    const author =
      typeof r.author === 'string' && r.author.trim()
        ? r.author.trim()
        : typeof r.artist === 'string' && r.artist.trim()
          ? r.artist.trim()
          : '';
    tracks.push({
      title,
      author,
      url: r.url.trim(),
      pic: typeof r.pic === 'string' && r.pic.trim() ? r.pic.trim() : undefined,
      lrc: typeof r.lrc === 'string' && r.lrc ? r.lrc : undefined,
    });
  }
  return tracks;
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

function Disc({ pic, playing }: { pic?: string; playing: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [pic]);
  const showPic = Boolean(pic) && !failed;

  return (
    <div
      className={`toy-music__disc${showPic ? ' has-pic' : ''}${playing ? ' is-playing' : ''}`}
      aria-hidden="true"
    >
      <div className="toy-music__disc-spin">
        {showPic ? (
          <img src={pic} alt="" draggable={false} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
        ) : (
          <>
            <span className="toy-music__label">
              <Music2 size={14} strokeWidth={1.8} />
            </span>
            <span className="toy-music__hole" />
          </>
        )}
      </div>
    </div>
  );
}

export function ToyMusic({ active }: ToyProps) {
  const { lang, s } = useToyText();
  const L = TOY_MUSIC_TEXT[lang];
  const { config, loading: configLoading } = useSiteConfig();

  const [storedPrefs, setPrefs] = useToyStorage<MusicPrefs>(STORAGE_KEY, DEFAULT_PREFS);
  const prefs: Partial<MusicPrefs> = storedPrefs && typeof storedPrefs === 'object' ? storedPrefs : {};
  const volume =
    typeof prefs.volume === 'number' && Number.isFinite(prefs.volume)
      ? clamp(prefs.volume, 0, 1)
      : DEFAULT_PREFS.volume;
  const storedIndex =
    typeof prefs.trackIndex === 'number' && Number.isFinite(prefs.trackIndex)
      ? Math.max(0, Math.floor(prefs.trackIndex))
      : 0;
  const storedPlaylistId = typeof prefs.playlistId === 'string' ? prefs.playlistId : '';

  const playlists = useMemo(
    () => config.music.playlists.filter((playlist) => playlist.visible !== false),
    [config.music.playlists],
  );
  const apiUrl = config.music.apiUrl;
  const apiToken = config.music.apiToken;

  const activePlaylist = useMemo(
    () =>
      playlists.find((playlist) => playlist.id === storedPlaylistId) ??
      playlists.find((playlist) => playlist.id === config.music.activePlaylistId) ??
      playlists[0] ??
      null,
    [playlists, storedPlaylistId, config.music.activePlaylistId],
  );
  const selectedId = activePlaylist?.id ?? '';

  const [tracks, setTracks] = useState<MetingTrack[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [retry, setRetry] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [tapToPlay, setTapToPlay] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const loadedKeyRef = useRef('');
  const pendingPlayRef = useRef(false);
  const lastVolumeRef = useRef(volume > 0 ? volume : DEFAULT_PREFS.volume);

  const updatePrefs = (patch: Partial<MusicPrefs>) => {
    setPrefs((prev) => ({
      ...DEFAULT_PREFS,
      ...(prev && typeof prev === 'object' ? prev : {}),
      ...patch,
    }));
  };

  // Load the selected playlist only while the card is active.
  useEffect(() => {
    if (!active || !apiUrl || !selectedId) return;
    const key = `${apiUrl}\n${selectedId}`;
    if (loadedKeyRef.current === key) return;
    loadedKeyRef.current = key;

    let finished = false;
    let cancelled = false;
    const controller = new AbortController();

    setTracks([]);
    setStatus('loading');
    setLoadError(null);
    setCurrentTime(0);
    setDuration(0);
    setTapToPlay(false);
    setAudioFailed(false);

    void (async () => {
      try {
        const params = new URLSearchParams({ server: 'netease', type: 'playlist', id: selectedId });
        if (apiToken) {
          const auth = await metingAuth(apiToken, `neteaseplaylist${selectedId}`);
          if (auth) params.set('auth', auth);
        }
        const response = await fetch(`${apiUrl}?${params.toString()}`, { signal: controller.signal });
        if (!response.ok) throw new Error(`API ${response.status}`);
        const data = (await response.json()) as unknown;
        if (cancelled) return;
        const list = parseTracks(data);
        finished = true;
        if (!list.length) {
          setTracks([]);
          setStatus('error');
          setLoadError({ kind: 'empty', detail: '' });
          return;
        }
        setTracks(list);
        setStatus('ready');
        setLoadError(null);
        setPrefs((prev) => {
          const base = prev && typeof prev === 'object' ? prev : DEFAULT_PREFS;
          const index =
            typeof base.trackIndex === 'number' && Number.isFinite(base.trackIndex)
              ? base.trackIndex
              : 0;
          return index >= list.length || index < 0
            ? { ...DEFAULT_PREFS, ...base, trackIndex: 0 }
            : base;
        });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        finished = true;
        setTracks([]);
        setStatus('error');
        setLoadError({
          kind: 'failed',
          detail: err instanceof Error ? err.message : '',
        });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (!finished && loadedKeyRef.current === key) loadedKeyRef.current = '';
    };
  }, [active, apiUrl, apiToken, selectedId, retry, setPrefs]);

  const trackIndex = tracks.length
    ? storedIndex >= 0 && storedIndex < tracks.length
      ? storedIndex
      : 0
    : 0;
  const currentTrack = tracks[trackIndex];
  const currentUrl = currentTrack?.url ?? '';

  const startPlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !active || !currentTrack) return;
    setTapToPlay(false);
    try {
      await audio.play();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setIsPlaying(false);
      setTapToPlay(true);
    }
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !active || !currentTrack) return;
    if (audio.paused) void startPlayback();
    else audio.pause();
  };

  const selectTrack = (index: number) => {
    if (!active || !tracks.length) return;
    const next = ((index % tracks.length) + tracks.length) % tracks.length;
    if (next === trackIndex) {
      void startPlayback();
      return;
    }
    pendingPlayRef.current = true;
    updatePrefs({ trackIndex: next });
  };

  const prevTrack = () => selectTrack(trackIndex - 1);
  const nextTrack = () => selectTrack(trackIndex + 1);

  const selectPlaylist = (id: string) => {
    if (!active || id === selectedId) return;
    const audio = audioRef.current;
    if (audio) audio.pause();
    pendingPlayRef.current = false;
    setIsPlaying(false);
    setTapToPlay(false);
    setAudioFailed(false);
    setCurrentTime(0);
    setDuration(0);
    setTracks([]);
    setStatus('loading');
    setLoadError(null);
    updatePrefs({ playlistId: id, trackIndex: 0 });
  };

  const retryLoad = () => {
    if (!active) return;
    loadedKeyRef.current = '';
    setRetry((count) => count + 1);
  };

  const handleEnded = () => {
    if (!active || !tracks.length) return;
    if (tracks.length === 1) {
      const audio = audioRef.current;
      if (audio) {
        audio.currentTime = 0;
        void startPlayback();
      }
      return;
    }
    selectTrack(trackIndex + 1);
  };

  const seekPercent = duration > 0 ? clamp((currentTime / duration) * 100, 0, 100) : 0;
  const onSeek = (value: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(value)) return;
    const max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    const next = clamp(value, 0, max > 0 ? max : 0);
    try {
      audio.currentTime = next;
    } catch {
      // seeking can fail before metadata is ready
    }
    setCurrentTime(next);
  };

  const changeVolume = (next: number) => {
    const value = clamp(next, 0, 1);
    if (value > 0) lastVolumeRef.current = value;
    updatePrefs({ volume: value });
  };

  const toggleMute = () => {
    if (volume > 0) {
      lastVolumeRef.current = volume;
      changeVolume(0);
    } else {
      changeVolume(lastVolumeRef.current || DEFAULT_PREFS.volume);
    }
  };

  // apply stored volume to the audio element
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = volume;
  }, [volume]);

  // a freshly selected track starts playing once its source is attached
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setAudioFailed(false);
    if (pendingPlayRef.current) {
      pendingPlayRef.current = false;
      if (active && currentUrl) void startPlayback();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUrl, trackIndex]);

  // leaving the card pauses playback; coming back never auto-resumes
  useEffect(() => {
    if (active) return;
    const audio = audioRef.current;
    pendingPlayRef.current = false;
    setTapToPlay(false);
    if (audio && !audio.paused) audio.pause();
    setIsPlaying(false);
  }, [active]);

  const ready = status === 'ready' && tracks.length > 0 && Boolean(currentTrack);
  const trackTitle = currentTrack?.title || `${L.track} ${trackIndex + 1}`;
  const trackAuthor = currentTrack?.author || L.unknownArtist;
  const showError = status === 'error' || (status === 'ready' && !ready);

  return (
    <div className="toy-game toy-music">
      <audio
        ref={audioRef}
        className="toy-music__audio"
        src={currentUrl || undefined}
        preload="metadata"
        onPlay={() => {
          setIsPlaying(true);
          setTapToPlay(false);
        }}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime || 0)}
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          setDuration(Number.isFinite(value) ? value : 0);
          setCurrentTime(event.currentTarget.currentTime || 0);
        }}
        onDurationChange={(event) => {
          const value = event.currentTarget.duration;
          setDuration(Number.isFinite(value) ? value : 0);
        }}
        onEnded={handleEnded}
        onError={() => {
          if (!currentUrl) return;
          setAudioFailed(true);
          setIsPlaying(false);
        }}
      />

      {configLoading ? (
        <div className="toy-music__state toy-music__state--full">
          <LoaderCircle size={18} className="toy-music__spin" aria-hidden="true" />
          <span>{s.loading}</span>
        </div>
      ) : !apiUrl ? (
        <div className="toy-music__empty">
          <div className="toy-music__empty-art" aria-hidden="true">
            <Disc3 size={30} strokeWidth={1.4} />
          </div>
          <span className="toy-music__eyebrow">{L.eyebrow}</span>
          <h3 className="toy-music__empty-title">{L.emptyTitle}</h3>
          <p className="toy-music__empty-body">{L.emptyBody}</p>
          {playlists.length > 0 && (
            <div className="toy-music__chips" aria-label={L.playlists}>
              {playlists.map((playlist) => (
                <span className="toy-music__chip" key={playlist.id}>
                  {playlist.name}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : !activePlaylist ? (
        <div className="toy-music__state toy-music__state--full">
          <Music2 size={18} aria-hidden="true" />
          <span>{L.noPlaylist}</span>
        </div>
      ) : (
        <>
          <header className="toy-music__head">
            <div className="toy-music__head-copy">
              <span className="toy-music__eyebrow">{L.eyebrow}</span>
              <h3 className="toy-music__playlist-name">{activePlaylist.name}</h3>
            </div>
            <span className="toy-music__badge">
              {ready ? `${trackIndex + 1} / ${tracks.length}` : '···'}
            </span>
          </header>

          <div className="toy-music__tabs" role="tablist" aria-label={L.playlists}>
            {playlists.map((playlist) => {
              const selected = playlist.id === activePlaylist.id;
              return (
                <button
                  key={playlist.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`toy-music__tab${selected ? ' is-active' : ''}`}
                  onClick={() => selectPlaylist(playlist.id)}
                  disabled={!active}
                >
                  {playlist.name}
                </button>
              );
            })}
          </div>

          {status === 'idle' || status === 'loading' ? (
            <div className="toy-music__state">
              <LoaderCircle size={18} className="toy-music__spin" aria-hidden="true" />
              <span>{s.loading}</span>
            </div>
          ) : showError || !ready ? (
            <div className="toy-music__state">
              <Music2 size={18} aria-hidden="true" />
              <strong className="toy-music__state-title">
                {loadError?.kind === 'empty' ? L.emptyTracks : L.loadFailed}
              </strong>
              {loadError?.detail && <span className="toy-music__state-detail">{loadError.detail}</span>}
              <button
                type="button"
                className="toy-music__retry"
                onClick={retryLoad}
                disabled={!active}
              >
                <RefreshCw size={12} aria-hidden="true" />
                {L.retry}
              </button>
            </div>
          ) : (
            <>
              <div className="toy-music__hero">
                <Disc pic={currentTrack?.pic} playing={isPlaying} />
                <div className="toy-music__info">
                  <span className="toy-music__now">{L.nowPlaying}</span>
                  <p className="toy-music__track-title" title={trackTitle}>
                    {trackTitle}
                  </p>
                  <p className="toy-music__track-artist" title={trackAuthor}>
                    {trackAuthor}
                  </p>
                  {audioFailed ? (
                    <p className="toy-music__hint is-error" role="status">
                      {L.audioError}
                    </p>
                  ) : tapToPlay ? (
                    <p className="toy-music__hint" role="status">
                      {L.tapPlay}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="toy-music__seek">
                <span className="toy-music__time">{formatTime(currentTime)}</span>
                <input
                  className="toy-music__range toy-music__range--seek"
                  type="range"
                  min={0}
                  max={duration > 0 ? duration : 1}
                  step={0.1}
                  value={duration > 0 ? Math.min(currentTime, duration) : 0}
                  disabled={!active || duration <= 0}
                  aria-label={L.seek}
                  onChange={(event) => onSeek(Number(event.target.value))}
                  style={{ '--fill': `${seekPercent}%` } as CSSProperties}
                />
                <span className="toy-music__time">{formatTime(duration)}</span>
              </div>

              <div className="toy-music__controls">
                <div className="toy-music__transport">
                  <button
                    type="button"
                    className="toy-music__btn toy-music__btn--side"
                    onClick={prevTrack}
                    disabled={!active}
                    aria-label={L.prev}
                    title={L.prev}
                  >
                    <SkipBack size={17} fill="currentColor" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="toy-music__btn toy-music__btn--play"
                    onClick={togglePlay}
                    disabled={!active}
                    aria-label={isPlaying ? L.pause : L.play}
                    title={isPlaying ? L.pause : L.play}
                  >
                    {isPlaying ? (
                      <Pause size={18} fill="currentColor" aria-hidden="true" />
                    ) : (
                      <Play size={18} fill="currentColor" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    className="toy-music__btn toy-music__btn--side"
                    onClick={nextTrack}
                    disabled={!active}
                    aria-label={L.next}
                    title={L.next}
                  >
                    <SkipForward size={17} fill="currentColor" aria-hidden="true" />
                  </button>
                </div>

                <div className="toy-music__volume">
                  <button
                    type="button"
                    className="toy-music__mute"
                    onClick={toggleMute}
                    disabled={!active}
                    aria-label={volume > 0 ? L.mute : L.unmute}
                    title={volume > 0 ? L.mute : L.unmute}
                  >
                    {volume > 0 ? (
                      <Volume2 size={15} aria-hidden="true" />
                    ) : (
                      <VolumeX size={15} aria-hidden="true" />
                    )}
                  </button>
                  <input
                    className="toy-music__range toy-music__range--volume"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volume}
                    disabled={!active}
                    aria-label={L.volume}
                    onChange={(event) => changeVolume(Number(event.target.value))}
                    style={{ '--fill': `${volume * 100}%` } as CSSProperties}
                  />
                </div>
              </div>
            </>
          )}
        </>
      )}

      {!active && (
        <div className="toy-music__slide" role="status">
          <span className="toy-music__slide-pill">
            <MoveHorizontal size={14} aria-hidden="true" />
            {s.slide}
          </span>
        </div>
      )}
    </div>
  );
}
