import { Disc3, ExternalLink, Headphones, Play, Radio, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/i18n';
import { useSiteConfig } from '@/lib/site-config';
import { BrandMark } from '@/components/BrandMark';
import { cx } from '@/lib/utils';

interface MetingTrack {
  name?: string;
  title?: string;
  artist?: string;
  author?: string;
  url?: string;
  duration?: number;
}

async function metingAuth(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function MusicWidget() {
  const { t } = useI18n();
  const { config } = useSiteConfig();
  const playlists = useMemo(
    () => config.music.playlists.filter((playlist) => playlist.visible !== false),
    [config.music.playlists],
  );
  const [selectedId, setSelectedId] = useState(config.music.activePlaylistId || playlists[0]?.id || '');
  const [loaded, setLoaded] = useState(false);
  const [tracks, setTracks] = useState<MetingTrack[]>([]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (!playlists.some((playlist) => playlist.id === selectedId)) {
      setSelectedId(playlists[0]?.id ?? '');
      setLoaded(false);
    }
  }, [playlists, selectedId]);

  const active = useMemo(
    () => playlists.find((playlist) => playlist.id === selectedId) ?? playlists[0],
    [playlists, selectedId],
  );

  const apiUrl = config.music.apiUrl;
  const apiToken = config.music.apiToken;
  const playerSrc = active
    ? `https://music.163.com/outchain/player?type=0&id=${encodeURIComponent(active.id)}&auto=1&height=430`
    : '';
  const playlistUrl = active ? `https://music.163.com/playlist?id=${encodeURIComponent(active.id)}` : '';
  const accountUrl = config.music.accountUrl;
  const currentTrack = tracks[trackIndex];

  useEffect(() => {
    setTracks([]);
    setTrackIndex(0);
    setLoaded(false);
    setApiError('');
  }, [active?.id, apiUrl]);

  useEffect(() => {
    if (!apiUrl || !loaded || !active) return;
    let cancelled = false;
    setApiLoading(true);
    setApiError('');
    void (async () => {
      try {
        const params = new URLSearchParams({ server: 'netease', type: 'playlist', id: active.id });
        if (apiToken) params.set('auth', await metingAuth(apiToken, `neteaseplaylist${active.id}`));
        const response = await fetch(`${apiUrl}?${params.toString()}`);
        if (!response.ok) throw new Error(`Meting API returned ${response.status}.`);
        const data = await response.json();
        if (cancelled) return;
        const list = Array.isArray(data) ? (data as MetingTrack[]).filter((track) => track.url) : [];
        setTracks(list);
        if (!list.length) setApiError('No playable tracks returned. Check the playlist and cookie.');
      } catch (error) {
        if (!cancelled) {
          setApiError(error instanceof Error ? error.message : 'Could not load the private player.');
        }
      } finally {
        if (!cancelled) setApiLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiUrl, apiToken, loaded, active]);

  const playTrack = (index: number) => {
    setTrackIndex(index);
    window.setTimeout(() => {
      void audioRef.current?.play().catch(() => {
        // The native controls remain available if autoplay is blocked.
      });
    }, 40);
  };

  return (
    <article className="toy-card music-widget">
      <div className="toy-card__head mono">
        <span className="toy-card__tag">
          <span className="status-dot" /> {t.toys.music.eyebrow}
        </span>
        <span>WIDGET / 01</span>
      </div>

      <div className="music-widget__top">
        <div className="music-widget__visual" aria-hidden="true">
          <div className={cx('vinyl', loaded && 'is-playing')}>
            <span className="vinyl__groove vinyl__groove--one" />
            <span className="vinyl__groove vinyl__groove--two" />
            <span className="vinyl__groove vinyl__groove--three" />
            <span className="vinyl__label"><BrandMark /></span>
            <span className="vinyl__hole" />
          </div>
          <div className="music-widget__needle" />
          <div className="music-widget__eq">
            <span /><span /><span /><span /><span />
          </div>
          <span className="music-widget__headphones">
            <Headphones size={16} strokeWidth={1.5} />
          </span>
        </div>

        <div className="music-widget__copy">
          <span className="eyebrow eyebrow--small">{t.toys.music.choose}</span>
          <h3>{active?.name ?? t.toys.music.title}</h3>
          <p>{active?.note || t.toys.music.intro}</p>

          <div className="music-widget__channels">
            {playlists.map((playlist) => (
              <button
                type="button"
                key={playlist.id}
                className={cx('music-channel', playlist.id === active?.id && 'is-active')}
                onClick={() => setSelectedId(playlist.id)}
                aria-pressed={playlist.id === active?.id}
              >
                {playlist.name}
              </button>
            ))}
          </div>

          <div className="music-widget__actions">
            {!loaded ? (
              <button type="button" className="btn btn--solid btn--small" onClick={() => setLoaded(true)} disabled={!active}>
                <Play size={13} fill="currentColor" aria-hidden="true" />
                {t.toys.music.play}
              </button>
            ) : (
              <span className="music-widget__ready mono">
                <span className="status-dot" /> {t.toys.music.ready}
              </span>
            )}
            {accountUrl && (
              <a className="music-widget__account mono" href={accountUrl} target="_blank" rel="noreferrer">
                <Disc3 size={13} aria-hidden="true" />
                {config.music.accountName || t.toys.music.account}
                <ExternalLink size={11} aria-hidden="true" />
              </a>
            )}
            {playlistUrl && (
              <a className="music-widget__account mono" href={playlistUrl} target="_blank" rel="noreferrer">
                <Radio size={13} aria-hidden="true" />
                {t.toys.music.open}
                <ExternalLink size={11} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </div>

      {!active && <p className="music-widget__empty">{t.toys.music.empty}</p>}

      {loaded && active && (
        apiUrl ? (
          <div className="music-widget__api">
            {apiLoading && <p className="music-widget__api-state mono">LOADING TRACKS…</p>}
            {apiError && (
              <p className="music-widget__api-state is-error">
                {apiError}{' '}
                {playlistUrl && (
                  <a href={playlistUrl} target="_blank" rel="noreferrer">Open playlist <ExternalLink size={10} /></a>
                )}
              </p>
            )}
            {tracks.length > 0 && (
              <>
                <audio
                  ref={audioRef}
                  className="music-widget__audio"
                  controls
                  preload="metadata"
                  src={currentTrack?.url}
                  onEnded={() => {
                    if (trackIndex + 1 < tracks.length) playTrack(trackIndex + 1);
                  }}
                />
                <div className="music-widget__tracklist">
                  {tracks.map((track, index) => (
                    <button
                      key={`${track.url}-${index}`}
                      type="button"
                      className={cx('music-widget__track', index === trackIndex && 'is-active')}
                      onClick={() => playTrack(index)}
                    >
                      <span>{track.title || track.name || `Track ${index + 1}`}</span>
                      <em>{track.artist || track.author || ''}</em>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="music-widget__frame">
            <iframe
              key={active.id}
              src={playerSrc}
              height={430}
              title={`${active.name} — NetEase Cloud Music`}
              loading="lazy"
              allow="autoplay; encrypted-media"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        )
      )}

      <div className="music-widget__foot mono">
        <span><Sparkles size={11} aria-hidden="true" /> {t.toys.music.note}</span>
        {config.music.accountName && accountUrl && <span>@{config.music.accountName} / NETEASE</span>}
      </div>
    </article>
  );
}
