import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Link2,
  LogIn,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MusicPlaylistConfig, SiteConfig, SocialConfigItem } from '@/lib/site-config';
import {
  DEFAULT_SITE_CONFIG,
  normalizeSiteConfig,
  socialLinksFromConfig,
} from '@/lib/site-config';
import { SOCIAL_ICON_OPTIONS, type SocialId, type SocialLink } from '@/data/socials';
import { loadAdminSiteConfig, publishAdminSiteConfig } from '@/admin/site';
import { getToken } from '@/admin/github';
import { loadStudioPrivateData, saveStudioPrivateData } from '@/admin/private-data';
import { downloadFile, utcDate } from '@/lib/utils';
import { AdminPageHead } from '@/components/admin/AdminUI';
import { SocialIconLink } from '@/components/SocialIcons';
import { cx } from '@/lib/utils';

function iconColor(icon: SocialId) {
  return SOCIAL_ICON_OPTIONS.find((option) => option.id === icon)?.color ?? '#b8c7e6';
}

function previewLink(item: SocialConfigItem): SocialLink {
  return {
    key: item.key,
    id: item.icon,
    label: item.label || 'Untitled',
    handle: item.handle,
    href: item.url,
    color: item.color || iconColor(item.icon),
  };
}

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
  const [neteaseCookie, setNeteaseCookie] = useState('');
  const [neteasePrivateSaved, setNeteasePrivateSaved] = useState(false);
  const [neteasePrivateBusy, setNeteasePrivateBusy] = useState(false);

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

  useEffect(() => {
    if (!tokenReady) return;
    let cancelled = false;
    void loadStudioPrivateData()
      .then((data) => {
        if (cancelled) return;
        if (data?.netease?.cookie) {
          setNeteaseCookie(data.netease.cookie);
          setNeteasePrivateSaved(true);
        }
      })
      .catch(() => {
        // Private session storage is optional.
      });
    return () => {
      cancelled = true;
    };
  }, [tokenReady]);

  const updateContact = (index: number, field: 'label' | 'url' | 'handle', value: string) => {
    setConfig((current) => ({
      ...current,
      socials: {
        links: current.socials.links.map((item, itemIndex) =>
          itemIndex === index ? { ...item, [field]: value } : item,
        ),
      },
    }));
  };

  const updateContactIcon = (index: number, icon: SocialId) => {
    setConfig((current) => ({
      ...current,
      socials: {
        links: current.socials.links.map((item, itemIndex) =>
          itemIndex === index
            ? { ...item, icon, color: iconColor(icon) }
            : item,
        ),
      },
    }));
  };

  const addContact = () => {
    setConfig((current) => ({
      ...current,
      socials: {
        links: [
          ...current.socials.links,
          {
            key: `contact-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            icon: 'link',
            label: 'Website',
            url: '',
            handle: '',
            color: iconColor('link'),
          },
        ],
      },
    }));
  };

  const removeContact = (index: number) => {
    setConfig((current) => ({
      ...current,
      socials: {
        links: current.socials.links.filter((_item, itemIndex) => itemIndex !== index),
      },
    }));
  };

  const moveContact = (index: number, direction: -1 | 1) => {
    setConfig((current) => {
      const links = [...current.socials.links];
      const target = index + direction;
      if (target < 0 || target >= links.length) return current;
      [links[index], links[target]] = [links[target], links[index]];
      return { ...current, socials: { links } };
    });
  };

  const updateMusic = (field: 'accountName' | 'accountUrl' | 'apiUrl' | 'apiToken', value: string) => {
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
    const brokenEmail = sanitized.socials.links.some(
      (link) => link.icon === 'email' && !link.url && !link.handle,
    );
    if (brokenEmail) {
      notify('Add an address for every Email contact, or remove it.', 'error');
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

  const saveNeteasePrivate = async () => {
    const token = getToken();
    if (!token) {
      notify('Connect GitHub before saving the private NetEase session.', 'error');
      onOpenSettings();
      return;
    }
    setNeteasePrivateBusy(true);
    try {
      const existing = (await loadStudioPrivateData(token)) ?? {};
      await saveStudioPrivateData(
        {
          ...existing,
          netease: {
            ...(existing.netease ?? {}),
            accountName: config.music.accountName,
            accountUrl: config.music.accountUrl,
            cookie: neteaseCookie.trim(),
            updatedAt: new Date().toISOString(),
          },
        },
        token,
      );
      setNeteasePrivateSaved(Boolean(neteaseCookie.trim()));
      notify('NetEase session saved to keenranlee/studio-private.');
    } catch (privateError) {
      notify(
        privateError instanceof Error ? privateError.message : 'Could not save the private session.',
        'error',
      );
    } finally {
      setNeteasePrivateBusy(false);
    }
  };

  const previewLinks = socialLinksFromConfig(config);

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
            {config.socials.links.map((link, index) => (
              <div className="site-contact" key={link.key}>
                <div className="site-contact__head">
                  <SocialIconLink link={previewLink(link)} size={16} />
                  <label className="admin-field site-contact__label">
                    <span className="admin-label">Label</span>
                    <input
                      className="admin-input"
                      value={link.label}
                      onChange={(event) => updateContact(index, 'label', event.target.value)}
                      placeholder="GitHub"
                    />
                  </label>
                  <label className="admin-field site-contact__icon">
                    <span className="admin-label">Icon</span>
                    <select
                      className="admin-input"
                      value={link.icon}
                      onChange={(event) => updateContactIcon(index, event.target.value as SocialId)}
                    >
                      {SOCIAL_ICON_OPTIONS.map((option) => (
                        <option key={option.id} value={option.id}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <div className="site-contact__actions">
                    <button
                      type="button"
                      className="admin-icon-btn"
                      onClick={() => moveContact(index, -1)}
                      disabled={index === 0}
                      aria-label="Move contact up"
                      title="Move up"
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="admin-icon-btn"
                      onClick={() => moveContact(index, 1)}
                      disabled={index === config.socials.links.length - 1}
                      aria-label="Move contact down"
                      title="Move down"
                    >
                      <ChevronDown size={14} />
                    </button>
                    <button
                      type="button"
                      className="admin-icon-btn admin-icon-btn--danger"
                      onClick={() => removeContact(index)}
                      aria-label="Remove contact"
                      title="Remove"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="site-contact__fields">
                  <label className="admin-field">
                    <span className="admin-label">URL / email</span>
                    <input
                      className="admin-input"
                      value={link.url}
                      onChange={(event) => updateContact(index, 'url', event.target.value)}
                      placeholder={link.icon === 'email' ? 'you@example.com' : 'https://…'}
                      spellCheck={false}
                    />
                  </label>
                  <label className="admin-field">
                    <span className="admin-label">Handle</span>
                    <input
                      className="admin-input"
                      value={link.handle}
                      onChange={(event) => updateContact(index, 'handle', event.target.value)}
                      placeholder={link.icon === 'email' ? 'you@example.com' : '@handle'}
                      spellCheck={false}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="site-social__add">
            <button type="button" className="admin-btn admin-btn--ghost" onClick={addContact}>
              <Plus size={13} /> Add contact
            </button>
            <span className="admin-hint">
              Top to bottom is the order on the site. The first Email contact powers the big contact button.
            </span>
          </div>

          <div className="site-preview">
            <span className="eyebrow eyebrow--small">LIVE PREVIEW</span>
            <div className="site-preview__row">
              <div className="site-preview__links">
                {previewLinks.map((link) => <SocialIconLink key={link.key} link={link} size={16} />)}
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

          <div className="site-music__login">
            <div className="site-music__login-copy">
              <span className="eyebrow eyebrow--small">NETEASE / ACCOUNT</span>
              <p>
                Log in on NetEase, then paste a public playlist ID below. This studio never stores your
                NetEase password or cookies.
              </p>
            </div>
            <a
              className="admin-btn admin-btn--ghost"
              href="https://music.163.com/#/login"
              target="_blank"
              rel="noreferrer"
            >
              <LogIn size={14} /> Log in / open NetEase <ExternalLink size={12} />
            </a>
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
            <label className="admin-field site-music__api">
              <span className="admin-label">Meting / NetEase API URL (optional)</span>
              <input
                className="admin-input"
                value={config.music.apiUrl}
                onChange={(event) => updateMusic('apiUrl', event.target.value)}
                placeholder="https://your-meting.workers.dev/api"
                spellCheck={false}
              />
              <span className="admin-hint">
                Point this at a deployed Meting-API-Serverless Worker with your NetEase cookie to
                let visitors play through your account. <a href="https://github.com/Warma10032/Meting-API-Serverless" target="_blank" rel="noreferrer">Deploy guide ↗</a>
              </span>
            </label>
            <label className="admin-field site-music__api">
              <span className="admin-label">Meting API auth token (optional)</span>
              <input
                className="admin-input"
                value={config.music.apiToken}
                onChange={(event) => updateMusic('apiToken', event.target.value)}
                placeholder="METING_TOKEN value, if you set one"
                spellCheck={false}
              />
              <span className="admin-hint">
                Used to sign playlist requests with HMAC-SHA1. It is public in site.json; the real
                protection is the Worker's referrer allow-list.
              </span>
            </label>
          </div>

          <div className="site-music__private">
            <span className="eyebrow eyebrow--small">PRIVATE / NETEASE SESSION</span>
            <p>
              The public player uses public playlists, so visitors can listen without an account.
              This cookie is stored only in <code>keenranlee/studio-private</code> for a future
              backend proxy; the static player does not read it yet.
            </p>
            <label className="admin-field">
              <span className="admin-label">Session cookie (optional)</span>
              <textarea
                className="admin-textarea"
                value={neteaseCookie}
                onChange={(event) => setNeteaseCookie(event.target.value)}
                placeholder="MUSIC_U=…; __csrf=…"
                rows={3}
                spellCheck={false}
              />
            </label>
            <div className="site-music__private-actions">
              <button
                type="button"
                className="admin-btn admin-btn--tiny admin-btn--ghost"
                onClick={saveNeteasePrivate}
                disabled={neteasePrivateBusy}
              >
                {neteasePrivateBusy ? <RefreshCw size={12} className="spin" /> : <Save size={12} />}
                {neteasePrivateBusy ? 'Saving…' : 'Save private session'}
              </button>
              <span className="admin-hint">
                {neteasePrivateSaved ? 'Stored privately' : 'Not stored yet'}
              </span>
            </div>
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
