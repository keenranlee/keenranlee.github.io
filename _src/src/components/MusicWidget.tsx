import { Disc3, ExternalLink, Headphones, Play, Radio, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/i18n';
import { useSiteConfig } from '@/lib/site-config';
import { cx } from '@/lib/utils';

export function MusicWidget() {
  const { t } = useI18n();
  const { config } = useSiteConfig();
  const playlists = config.music.playlists;
  const [selectedId, setSelectedId] = useState(config.music.activePlaylistId || playlists[0]?.id || '');
  const [loaded, setLoaded] = useState(false);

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

  const playerSrc = active
    ? `https://music.163.com/outchain/player?type=0&id=${encodeURIComponent(active.id)}&auto=0&height=430`
    : '';
  const playlistUrl = active ? `https://music.163.com/playlist?id=${encodeURIComponent(active.id)}` : '';
  const accountUrl = config.music.accountUrl;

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
            <span className="vinyl__label">K<span>.</span></span>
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
      )}

      <div className="music-widget__foot mono">
        <span><Sparkles size={11} aria-hidden="true" /> {t.toys.music.note}</span>
        {config.music.accountName && accountUrl && <span>@{config.music.accountName} / NETEASE</span>}
      </div>
    </article>
  );
}
