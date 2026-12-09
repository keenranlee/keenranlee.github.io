import {
  ArrowUpRight,
  Check,
  Download,
  ExternalLink,
  Link2,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChannelKey, MusicPlaylistConfig, SiteConfig } from '@/lib/site-config';
import {
  DEFAULT_SITE_CONFIG,
  emailLinkFromConfig,
  normalizeSiteConfig,
  socialLinksFromConfig,
} from '@/lib/site-config';
import { loadAdminSiteConfig, publishAdminSiteConfig } from '@/admin/site';
import { downloadFile, utcDate } from '@/lib/utils';
import { AdminPageHead } from '@/components/admin/AdminUI';
import { SocialIconLink } from '@/components/SocialIcons';
import { cx } from '@/lib/utils';

const CHANNELS: Array<{ key: ChannelKey; label: string }> = [
  { key: 'github', label: 'GitHub' },
  { key: 'x', label: 'X / Twitter' },
  { key: 'bilibili', label: 'Bilibili' },
  { key: 'tiktok', label: 'TikTok' },
];

interface SiteViewProps {
  tokenReady: boolean;
  onOpenSettings: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function SiteView({ tokenReady, onOpenSettings, notify }: SiteViewProps) {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const loaded = await loadAdminSiteConfig();
      setConfig(loaded);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load site settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSocial = (key: ChannelKey, field: 'url' | 'handle', value: string) => {
    setConfig((current) => ({
      ...current,
      socials: {
        ...current.socials,
        [key]: { ...current.socials[key], [field]: value },
      },
    }));
  };

  const updateEmail = (value: string) => {
    setConfig((current) => ({ ...current, socials: { ...current.socials, email: value } }));
  };

  const updateMusic = (field: 'accountName' | 'accountUrl', value: string) => {
    setConfig((current) => ({ ...current, music: { ...current.music, [field]: value } }));
  };

  const updatePlaylist = (index: number, field: keyof MusicPlaylistConfig, value: string) => {
    setConfig((current) => ({
      ...current,
      music: {
        ...current.music,
        playlists: current.music.playlists.map((playlist, itemIndex) =>
          itemIndex === index ? { ...playlist, [field]: value } : playlist,
        ),
      },
    }));
  };

  const addPlaylist = () => {
    setConfig((current) => ({
      ...current,
      music: {
        ...current.music,
        playlists: [
          ...current.music.playlists,
          { id: '', name: 'New channel', note: '' },
        ],
      },
    }));
  };

  const removePlaylist = (index: number) => {
    setConfig((current) => {
      const playlists = current.music.playlists.filter((_playlist, itemIndex) => itemIndex !== index);
      return {
        ...current,
        music: {
          ...current.music,
          playlists,
          activePlaylistId:
            playlists.some((playlist) => playlist.id === current.music.activePlaylistId)
              ? current.music.activePlaylistId
              : playlists[0]?.id ?? '',
        },
      };
    });
  };

  const setActivePlaylist = (playlist: MusicPlaylistConfig) => {
    setConfig((current) => ({
      ...current,
      music: { ...current.music, activePlaylistId: playlist.id },
    }));
  };

  const save = async () => {
    const sanitized = normalizeSiteConfig(config);
    if (!sanitized.music.playlists.length) {
      notify('Add at least one NetEase playlist before saving.', 'error');
      return;
    }
    if (!sanitized.socials.email.includes('@')) {
      notify('Add a valid contact email.', 'error');
      return;
    }
    if (!tokenReady) {
      notify('Connect GitHub to publish site settings.', 'error');
      onOpenSettings();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await publishAdminSiteConfig(sanitized);
      setConfig(updated);
      notify('Site settings published. Refresh the site to see the new widgets.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not publish site settings.');
    } finally {
      setSaving(false);
    }
  };

  const previewLinks = socialLinksFromConfig(config);
  const previewEmail = emailLinkFromConfig(config);

  if (loading) {
    return (
      <div className="admin-view site-view">
        <div className="studio-loading"><span className="studio-spinner" /><p className="mono">LOADING SITE SETTINGS…</p></div>
      </div>
    );
  }

  return (
    <div className="admin-view site-view">
      <AdminPageHead
        eyebrow="Site / channels, music & widgets"
        title="The little things."
        subtitle="Live controls for the parts of the site that should change without touching code."
        actions={
          <>
            <button
              type="button"
              className="admin-btn admin-btn--ghost"
              onClick={() => {
                downloadFile(
                  `keenran-site-${utcDate()}.json`,
                  `${JSON.stringify(config, null, 2)}\n`,
                  'application/json',
                );
                notify('site.json downloaded.');
              }}
            >
              <Download size={14} /> Download
            </button>
            <button type="button" className="admin-btn admin-btn--primary" onClick={save} disabled={saving}>
              {saving ? <RefreshCw size={14} className="spin" /> : <Save size={14} />}
              {saving ? 'Publishing…' : 'Publish settings'}
            </button>
          </>
        }
      />

      {!tokenReady && (
        <div className="editor-token-banner">
          <span className="editor-token-banner__dot" />
          <span>Site settings are read-only until a GitHub token is connected.</span>
          <button type="button" onClick={onOpenSettings}>Open settings <ArrowUpRight size={12} /></button>
        </div>
      )}

      {error && <div className="admin-banner admin-banner--error">{error}</div>}

      <div className="site-grid">
        <section className="admin-card site-social">
          <div className="admin-card__head">
            <div>
              <span className="eyebrow eyebrow--small">CHANNELS / SOCIAL</span>
              <h2>Where to find me.</h2>
            </div>
            <Link2 size={18} color="var(--muted)" />
          </div>

          <div className="site-social__rows">
            {CHANNELS.map((channel) => (
              <div className="site-social__row" key={channel.key}>
                <div className="site-social__identity">
                  <SocialIconLink
                    link={{
                      id: channel.key,
                      label: channel.label,
                      handle: config.socials[channel.key].handle,
                      href: config.socials[channel.key].url,
                      color:
                        channel.key === 'bilibili' ? '#FB7299' : channel.key === 'tiktok' ? '#25F4EE' : '#f4f1e7',
                    }}
                    size={16}
                  />
                  <strong>{channel.label}</strong>
                </div>
                <div className="site-social__inputs">
                  <label className="admin-field">
                    <span className="admin-label">URL</span>
                    <input
                      className="admin-input"
                      value={config.socials[channel.key].url}
                      onChange={(event) => updateSocial(channel.key, 'url', event.target.value)}
                      placeholder="https://…"
                      spellCheck={false}
                    />
                  </label>
                  <label className="admin-field">
                    <span className="admin-label">Handle</span>
                    <input
                      className="admin-input"
                      value={config.socials[channel.key].handle}
                      onChange={(event) => updateSocial(channel.key, 'handle', event.target.value)}
                      placeholder="@handle"
                      spellCheck={false}
                    />
                  </label>
                </div>
              </div>
            ))}

            <div className="site-social__row site-social__row--email">
              <div className="site-social__identity">
                <SocialIconLink
                  link={previewEmail}
                  size={16}
                />
                <strong>Email</strong>
              </div>
              <label className="admin-field">
                <span className="admin-label">Public email</span>
                <input
                  className="admin-input"
                  value={config.socials.email}
                  onChange={(event) => updateEmail(event.target.value)}
                  placeholder="you@example.com"
                  spellCheck={false}
                />
              </label>
            </div>
          </div>

          <div className="site-preview">
            <span className="eyebrow eyebrow--small">LIVE PREVIEW</span>
            <div className="site-preview__row">
              <div className="site-preview__links">
                {previewLinks.map((link) => <SocialIconLink key={link.id} link={link} size={16} />)}
                <SocialIconLink link={previewEmail} size={16} />
              </div>
              <span className="mono">UNDER THE NAME / HERO + CONTACT + FOOTER</span>
            </div>
          </div>
        </section>

        <section className="admin-card site-music">
          <div className="admin-card__head">
            <div>
              <span className="eyebrow eyebrow--small">WIDGET / NETEASE CLOUD MUSIC</span>
              <h2>Radio & playlists.</h2>
            </div>
            <Radio size={18} color="var(--muted)" />
          </div>

          <div className="site-music__account">
            <label className="admin-field">
              <span className="admin-label">NetEase account name</span>
              <input
                className="admin-input"
                value={config.music.accountName}
                onChange={(event) => updateMusic('accountName', event.target.value)}
                placeholder="Keenran"
              />
            </label>
            <label className="admin-field">
              <span className="admin-label">Account URL</span>
              <input
                className="admin-input"
                value={config.music.accountUrl}
                onChange={(event) => updateMusic('accountUrl', event.target.value)}
                placeholder="https://music.163.com/#/user/home?id=…"
                spellCheck={false}
              />
            </label>
          </div>

          <div className="site-playlists">
            <div className="site-playlists__head">
              <span className="admin-label">Playlists / channels</span>
              <button type="button" className="admin-btn admin-btn--tiny admin-btn--ghost" onClick={addPlaylist}>
                <Plus size={12} /> Add channel
              </button>
            </div>

            <div className="site-playlist-list">
              {config.music.playlists.map((playlist, index) => (
                <div className={cx('site-playlist', playlist.id === config.music.activePlaylistId && 'is-active')} key={`${playlist.id}-${index}`}>
                  <button
                    type="button"
                    className="site-playlist__active"
                    onClick={() => setActivePlaylist(playlist)}
                    aria-label={`Use ${playlist.name} as the default channel`}
                    title="Use as default channel"
                  >
                    {playlist.id === config.music.activePlaylistId ? <Check size={13} /> : <Radio size={13} />}
                  </button>
                  <div className="site-playlist__fields">
                    <input
                      className="admin-input admin-input--sm"
                      value={playlist.name}
                      onChange={(event) => updatePlaylist(index, 'name', event.target.value)}
                      placeholder="Channel name"
                    />
                    <input
                      className="admin-input admin-input--sm"
                      value={playlist.id}
                      onChange={(event) => updatePlaylist(index, 'id', event.target.value)}
                      placeholder="NetEase playlist ID"
                      spellCheck={false}
                    />
                    <input
                      className="admin-input admin-input--sm"
                      value={playlist.note}
                      onChange={(event) => updatePlaylist(index, 'note', event.target.value)}
                      placeholder="Short description / mood"
                    />
                  </div>
                  <button
                    type="button"
                    className="admin-icon-btn admin-icon-btn--danger"
                    onClick={() => removePlaylist(index)}
                    aria-label="Remove playlist"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            <div className="site-music__help">
              <span className="mono">HOW TO FIND A PLAYLIST ID</span>
              <p>
                Open a playlist on NetEase Cloud Music and copy the number after <code>playlist?id=</code>.
                The website embeds the official NetEase player, so full playback depends on the service.
              </p>
              <a href="https://music.163.com/" target="_blank" rel="noreferrer">
                Open music.163.com <ExternalLink size={12} />
              </a>
            </div>
          </div>

          <div className="site-preview site-preview--music">
            <span className="eyebrow eyebrow--small">FRONT-END PREVIEW</span>
            <div className="site-preview__channels">
              {config.music.playlists.map((playlist) => (
                <span key={playlist.id} className={cx('music-channel', playlist.id === config.music.activePlaylistId && 'is-active')}>
                  {playlist.name}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="admin-card site-publish">
          <span className="eyebrow eyebrow--small">PUBLISH TARGET</span>
          <div className="site-publish__target">
            <code>site.json</code>
            <span className="mono">BRANCH / main</span>
            <span className="mono">LAST LOCAL EDIT / {new Date(config.updatedAt).toLocaleDateString('en-GB')}</span>
          </div>
          <p>
            Publishing updates the public site without rebuilding it. GitHub Pages may take a few minutes
            to show the change everywhere.
          </p>
          <div className="site-publish__actions">
            <button type="button" className="admin-btn admin-btn--primary" onClick={save} disabled={saving}>
              <Save size={14} /> {saving ? 'Publishing…' : 'Publish settings'}
            </button>
            <button type="button" className="admin-btn admin-btn--ghost" onClick={load}>
              <RefreshCw size={14} /> Reload
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
