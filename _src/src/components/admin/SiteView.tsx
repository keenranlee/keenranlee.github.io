import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  LoaderCircle,
  Plus,
  QrCode,
  Radio,
  RefreshCw,
  Save,
  Trash2,
  Unplug,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import QRCode from 'qrcode';
import type { MusicPlaylistConfig, SiteConfig, SocialConfigItem } from '@/lib/site-config';
import { DEFAULT_SITE_CONFIG, normalizeSiteConfig, socialLinksFromConfig } from '@/lib/site-config';
import { SOCIAL_ICON_OPTIONS, type SocialId, type SocialLink } from '@/data/socials';
import { loadAdminSiteConfig, publishAdminSiteConfig } from '@/admin/site';
import {
  addAdminMusicPlaylist,
  createNeteaseQr,
  deleteAdminMusicPlaylist,
  getAdminMusicPlaylists,
  getNeteaseStatus,
  logoutNetease,
  pollNeteaseQr,
  setAdminMusicActivePlaylist,
  updateAdminMusicPlaylist,
  type AdminMusicPlaylist,
  type AdminMusicPlaylistsResult,
  type NeteaseStatus,
} from '@/admin/security';
import { downloadFile, utcDate } from '@/lib/utils';
import { AdminPageHead } from '@/components/admin/AdminUI';
import { ToyShelfEditor } from '@/components/admin/ToyShelfEditor';
import { SocialIcon, SocialIconLink } from '@/components/SocialIcons';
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

function playlistFromAdmin(item: AdminMusicPlaylist): MusicPlaylistConfig {
  const playlist: MusicPlaylistConfig = {
    id: item.id,
    url: item.url,
    name: item.name,
    note: item.note || '',
    visible: item.visible !== false,
  };
  if (item.cover) playlist.cover = item.cover;
  if (typeof item.trackCount === 'number' && item.trackCount > 0) playlist.trackCount = item.trackCount;
  if (item.creator) playlist.creator = item.creator;
  return playlist;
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
  const [netease, setNetease] = useState<NeteaseStatus | null>(null);
  const [qrState, setQrState] = useState<'idle' | 'loading' | 'waiting' | 'scanned' | 'expired' | 'error'>('idle');
  const [qrImage, setQrImage] = useState('');
  const [qrError, setQrError] = useState('');
  const [newPlaylistUrl, setNewPlaylistUrl] = useState('');
  const [playlistBusy, setPlaylistBusy] = useState<string | null>(null);
  const qrKeyRef = useRef('');
  const qrPollRef = useRef<number | null>(null);
  const previewLinksRef = useRef<HTMLDivElement>(null);
  const previewDragRef = useRef<{
    key: string;
    pointerId: number;
    overKey: string | null;
    drop: 'before' | 'after';
  } | null>(null);
  const [previewDrag, setPreviewDrag] = useState<{
    key: string;
    overKey: string | null;
    drop: 'before' | 'after';
  } | null>(null);

  const stopQrPoll = () => {
    if (qrPollRef.current !== null) {
      window.clearInterval(qrPollRef.current);
      qrPollRef.current = null;
    }
  };

  useEffect(() => () => stopQrPoll(), []);

  useEffect(() => {
    if (!tokenReady) return;
    let cancelled = false;
    getNeteaseStatus()
      .then((res) => {
        if (!cancelled) setNetease(res);
      })
      .catch(() => {
        // The QR button will show the error if the Worker session is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, [tokenReady]);

  const pollQr = async (key: string) => {
    if (qrKeyRef.current !== key) return;
    try {
      const result = await pollNeteaseQr(key);
      if (qrKeyRef.current !== key) return;
      if (result.status === 'waiting') {
        setQrState('waiting');
        return;
      }
      if (result.status === 'scanned') {
        setQrState('scanned');
        return;
      }
      if (result.status === 'expired') {
        stopQrPoll();
        setQrState('expired');
        return;
      }
      if (result.status === 'error') {
        stopQrPoll();
        setQrState('error');
        setQrError(result.error || '网易云扫码登录失败。');
        return;
      }
      if (result.status === 'success') {
        stopQrPoll();
        qrKeyRef.current = '';
        setQrImage('');
        setQrState('idle');
        setNetease({ ok: true, loggedIn: true, account: result.account, updatedAt: result.updatedAt });
        if (result.account?.nickname || result.account?.userId) {
          setConfig((current) => ({
            ...current,
            music: {
              ...current.music,
              accountName: current.music.accountName || result.account?.nickname || '',
              accountUrl:
                current.music.accountUrl ||
                (result.account?.userId ? `https://music.163.com/#/user/home?id=${result.account.userId}` : ''),
            },
          }));
        }
        notify('网易云扫码登录成功，Cookie 已保存到私有配置。', 'success');
      }
    } catch (err) {
      if (qrKeyRef.current !== key) return;
      stopQrPoll();
      setQrState('error');
      setQrError(err instanceof Error ? err.message : '网易云登录状态检查失败。');
    }
  };

  const startQrLogin = async () => {
    stopQrPoll();
    qrKeyRef.current = '';
    setQrError('');
    setQrImage('');
    setQrState('loading');
    try {
      const res = await createNeteaseQr();
      if (!res.ok || !res.key || !res.url) throw new Error(res.error || '网易云二维码生成失败。');
      const image = await QRCode.toDataURL(res.url, {
        width: 240,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#0b0d14', light: '#f4f1e7' },
      });
      qrKeyRef.current = res.key;
      setQrImage(image);
      setQrState('waiting');
      const key = res.key;
      qrPollRef.current = window.setInterval(() => void pollQr(key), 2000);
      void pollQr(key);
    } catch (err) {
      setQrState('error');
      setQrError(err instanceof Error ? err.message : '网易云二维码生成失败。');
    }
  };

  const cancelQr = () => {
    stopQrPoll();
    qrKeyRef.current = '';
    setQrImage('');
    setQrError('');
    setQrState('idle');
  };

  const handleNeteaseLogout = async () => {
    stopQrPoll();
    qrKeyRef.current = '';
    setQrImage('');
    setQrState('loading');
    setQrError('');
    try {
      await logoutNetease();
      setNetease({ ok: true, loggedIn: false });
      notify('已清除网易云登录 Cookie。', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '清除网易云登录失败。', 'error');
    } finally {
      setQrState('idle');
    }
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const loaded = await loadAdminSiteConfig();
      try {
        const music = await getAdminMusicPlaylists();
        loaded.music = {
          ...loaded.music,
          playlists: music.playlists.map(playlistFromAdmin),
          activePlaylistId: music.activePlaylistId,
        };
        if (typeof music.version === 'number') loaded.version = music.version;
        if (music.updatedAt) loaded.updatedAt = music.updatedAt;
      } catch {
        // Keep the site.json copy if the backend list is temporarily unavailable.
      }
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

  const startPreviewDrag = (event: ReactPointerEvent<HTMLDivElement>, key: string) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (previewDragRef.current) return;
    event.preventDefault();
    const next = { key, pointerId: event.pointerId, overKey: null, drop: 'before' as const };
    previewDragRef.current = next;
    setPreviewDrag(next);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.focus({ preventScroll: true });
    } catch {
      // pointer capture can be unavailable in some embedded webviews
    }
  };

  const onPreviewPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = previewDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const list = previewLinksRef.current;
    if (!list) return;
    const nodes = Array.from(list.querySelectorAll<HTMLElement>('[data-preview-key]'));
    let best: { key: string; drop: 'before' | 'after'; distance: number } | null = null;
    for (const node of nodes) {
      const key = node.dataset.previewKey || '';
      if (!key || key === drag.key) continue;
      const rect = node.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left - 10 &&
        event.clientX <= rect.right + 10 &&
        event.clientY >= rect.top - 10 &&
        event.clientY <= rect.bottom + 10;
      if (!inside) continue;
      const sameRow = event.clientY >= rect.top && event.clientY <= rect.bottom;
      const drop: 'before' | 'after' = sameRow
        ? event.clientX < rect.left + rect.width / 2
          ? 'before'
          : 'after'
        : event.clientY < rect.top + rect.height / 2
          ? 'before'
          : 'after';
      const distance = Math.hypot(
        event.clientX - (rect.left + rect.width / 2),
        event.clientY - (rect.top + rect.height / 2),
      );
      if (!best || distance < best.distance) best = { key, drop, distance };
    }
    if (!best) {
      if (drag.overKey !== null) {
        drag.overKey = null;
        drag.drop = 'before';
        setPreviewDrag({ key: drag.key, overKey: null, drop: 'before' });
      }
      return;
    }
    if (drag.overKey !== best.key || drag.drop !== best.drop) {
      drag.overKey = best.key;
      drag.drop = best.drop;
      setPreviewDrag({ key: drag.key, overKey: best.key, drop: best.drop });
    }
  };

  const endPreviewDrag = (event: ReactPointerEvent<HTMLDivElement>, cancel = false) => {
    const drag = previewDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    previewDragRef.current = null;
    setPreviewDrag(null);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore
    }
    if (cancel || !drag.overKey || drag.overKey === drag.key) return;
    const fromKey = drag.key;
    const toKey = drag.overKey;
    const drop = drag.drop;
    setConfig((current) => {
      const links = [...current.socials.links];
      const fromIndex = links.findIndex((item) => item.key === fromKey);
      if (fromIndex < 0) return current;
      const [moved] = links.splice(fromIndex, 1);
      let targetIndex = links.findIndex((item) => item.key === toKey);
      if (targetIndex < 0) return current;
      if (drop === 'after') targetIndex += 1;
      links.splice(targetIndex, 0, moved);
      return { ...current, socials: { links } };
    });
  };

  const onPreviewLostCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = previewDragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      previewDragRef.current = null;
      setPreviewDrag(null);
    }
  };

  const onPreviewKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>, index: number) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveContact(index, -1);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      moveContact(index, 1);
    }
  };

  const updateMusic = (field: 'accountName' | 'accountUrl' | 'apiUrl' | 'apiToken', value: string) => {
    setConfig((current) => ({ ...current, music: { ...current.music, [field]: value } }));
  };

  const applyMusicResult = (result: AdminMusicPlaylistsResult) => {
    setConfig((current) => ({
      ...current,
      version: typeof result.version === 'number' ? result.version : current.version,
      updatedAt: result.updatedAt || current.updatedAt,
      music: {
        ...current.music,
        playlists: result.playlists.map(playlistFromAdmin),
        activePlaylistId: result.activePlaylistId,
      },
    }));
  };

  const editPlaylistField = (index: number, field: 'name' | 'note', value: string) => {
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

  const persistPlaylistField = async (playlist: MusicPlaylistConfig, field: 'name' | 'note', value: string) => {
    const clean = value.trim();
    const current = field === 'name' ? playlist.name.trim() : playlist.note.trim();
    if (clean === current) return;
    setPlaylistBusy(`meta:${playlist.id}:${field}`);
    try {
      const res = await updateAdminMusicPlaylist(playlist.id, { [field]: clean });
      applyMusicResult(res);
      notify(field === 'name' ? '歌单标题已保存。' : '歌单备注已保存。');
    } catch (err) {
      notify(err instanceof Error ? err.message : '歌单保存失败。', 'error');
      await load();
    } finally {
      setPlaylistBusy(null);
    }
  };

  const addPlaylistByUrl = async () => {
    const url = newPlaylistUrl.trim();
    if (!url) {
      notify('请先粘贴网易云歌单链接。', 'error');
      return;
    }
    setPlaylistBusy('add');
    try {
      const res = await addAdminMusicPlaylist({ url });
      applyMusicResult(res);
      setNewPlaylistUrl('');
      notify('歌单已通过链接添加到后端配置。');
    } catch (err) {
      notify(err instanceof Error ? err.message : '歌单添加失败。', 'error');
    } finally {
      setPlaylistBusy(null);
    }
  };

  const togglePlaylistVisibility = async (playlist: MusicPlaylistConfig) => {
    setPlaylistBusy(`visible:${playlist.id}`);
    try {
      const res = await updateAdminMusicPlaylist(playlist.id, { visible: playlist.visible === false });
      applyMusicResult(res);
      notify(playlist.visible === false ? '歌单已设为显示。' : '歌单已设为隐藏，公开页面不再展示。');
    } catch (err) {
      notify(err instanceof Error ? err.message : '可见性更新失败。', 'error');
    } finally {
      setPlaylistBusy(null);
    }
  };

  const removePlaylist = async (playlist: MusicPlaylistConfig) => {
    setPlaylistBusy(`delete:${playlist.id}`);
    try {
      const res = await deleteAdminMusicPlaylist(playlist.id);
      applyMusicResult(res);
      notify('歌单已从配置中删除。');
    } catch (err) {
      notify(err instanceof Error ? err.message : '歌单删除失败。', 'error');
    } finally {
      setPlaylistBusy(null);
    }
  };

  const setActivePlaylist = async (playlist: MusicPlaylistConfig) => {
    setPlaylistBusy(`active:${playlist.id}`);
    try {
      const res = await setAdminMusicActivePlaylist(playlist.id);
      applyMusicResult(res);
      notify('默认歌单已更新。');
    } catch (err) {
      notify(err instanceof Error ? err.message : '默认歌单更新失败。', 'error');
    } finally {
      setPlaylistBusy(null);
    }
  };

  const save = async () => {
    const sanitized = normalizeSiteConfig(config);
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
                notify('site-data site.json downloaded.');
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
              <div className="site-preview__links" ref={previewLinksRef}>
                {previewLinks.map((link, index) => {
                  const dragging = previewDrag?.key === link.key;
                  const drop = previewDrag && previewDrag.overKey === link.key ? previewDrag.drop : null;
                  return (
                    <div
                      key={link.key}
                      className={cx('site-preview__item', dragging && 'is-dragging', drop && 'is-drop-target')}
                      data-preview-key={link.key}
                      data-drop={drop ?? undefined}
                      role="button"
                      tabIndex={0}
                      title={`${link.label} · 拖动调整顺序（或方向键）`}
                      aria-label={`${link.label}，拖动或使用方向键调整顺序`}
                      onPointerDown={(event) => startPreviewDrag(event, link.key)}
                      onPointerMove={onPreviewPointerMove}
                      onPointerUp={(event) => endPreviewDrag(event)}
                      onPointerCancel={(event) => endPreviewDrag(event, true)}
                      onLostPointerCapture={onPreviewLostCapture}
                      onKeyDown={(event) => onPreviewKeyDown(event, index)}
                      onContextMenu={(event) => event.preventDefault()}
                    >
                      <span
                        className={cx('social-icon-btn', !link.href && 'is-unlinked')}
                        style={{ '--social-color': link.color } as CSSProperties}
                        data-social={link.id}
                      >
                        <SocialIcon id={link.id} size={16} />
                      </span>
                    </div>
                  );
                })}
              </div>
              <span className="mono">拖动图标调整顺序 · HERO + CONTACT + FOOTER</span>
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
              <span className="eyebrow eyebrow--small">NETEASE / QR LOGIN</span>
              <p>
                后台通过网易云音乐 App 扫码登录。登录 Cookie 只保存在私有
                <code> site-data/secrets.json</code>，供 Meting Worker 播放 VIP 歌曲，不会写入公开仓库或显示在网页里。
              </p>
            </div>
            {netease?.loggedIn ? (
              <div className="site-music__qr-account">
                {netease.account?.avatarUrl && <img src={netease.account.avatarUrl} alt="" referrerPolicy="no-referrer" />}
                <div>
                  <strong>{netease.account?.nickname || '已登录网易云'}</strong>
                  <span className="mono">
                    COOKIE 已保存{netease.updatedAt ? ` · ${new Date(netease.updatedAt).toLocaleString('zh-CN', { hour12: false })}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className="admin-btn admin-btn--ghost"
                  onClick={() => void handleNeteaseLogout()}
                  disabled={qrState === 'loading'}
                >
                  <Unplug size={14} /> 退出登录
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="admin-btn admin-btn--ghost"
                onClick={() => void startQrLogin()}
                disabled={qrState === 'loading'}
              >
                {qrState === 'loading' ? <RefreshCw size={14} className="spin" /> : <QrCode size={14} />}
                {qrState === 'loading' ? '生成二维码…' : '扫码登录网易云'}
              </button>
            )}
          </div>

          {qrState !== 'idle' && (
            <div className="site-music__qr">
              <div className="site-music__qr-box">
                {qrImage ? (
                  <img src={qrImage} alt="网易云音乐登录二维码" />
                ) : (
                  <div className="site-music__qr-placeholder">
                    <RefreshCw size={18} className="spin" />
                  </div>
                )}
              </div>
              <div className="site-music__qr-copy">
                <strong>
                  {qrState === 'waiting' && '请用网易云音乐 App 扫一扫'}
                  {qrState === 'scanned' && '已扫码，请在手机上确认登录'}
                  {qrState === 'expired' && '二维码已过期'}
                  {qrState === 'error' && '扫码登录失败'}
                  {qrState === 'loading' && '正在生成二维码…'}
                </strong>
                <p>
                  {qrState === 'error'
                    ? qrError
                    : '打开网易云音乐 App → 右上角扫一扫。确认登录后 Cookie 会自动保存到私有配置。'}
                </p>
                <div className="site-music__qr-actions">
                  {(qrState === 'expired' || qrState === 'error') && (
                    <button type="button" className="admin-btn admin-btn--primary" onClick={() => void startQrLogin()}>
                      <RefreshCw size={14} /> 重新生成二维码
                    </button>
                  )}
                  <button type="button" className="admin-btn admin-btn--ghost" onClick={cancelQr}>
                    收起
                  </button>
                </div>
              </div>
            </div>
          )}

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
                指向已部署的 Meting Worker；扫码登录后 Cookie 已保存到私有配置，访客即可通过你的账号播放。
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

          <div className="site-playlists">
            <div className="site-playlists__head">
              <span className="admin-label">Playlists / channels</span>
              <span className="mono site-playlists__count">
                {config.music.playlists.filter((playlist) => playlist.visible !== false).length} visible / {config.music.playlists.length} total
              </span>
            </div>

            <div className="site-playlist-add">
              <input
                className="admin-input"
                value={newPlaylistUrl}
                onChange={(event) => setNewPlaylistUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void addPlaylistByUrl();
                  }
                }}
                placeholder="粘贴网易云歌单 URL，例如 https://music.163.com/playlist?id=..."
                spellCheck={false}
              />
              <button
                type="button"
                className="admin-btn admin-btn--primary"
                onClick={() => void addPlaylistByUrl()}
                disabled={playlistBusy === 'add'}
              >
                {playlistBusy === 'add' ? <LoaderCircle size={13} className="spin" /> : <Plus size={13} />}
                {playlistBusy === 'add' ? '解析中…' : '通过 URL 添加'}
              </button>
            </div>

            <div className="site-playlist-list">
              {config.music.playlists.length === 0 && (
                <p className="site-playlists__empty">还没有歌单。在上方粘贴网易云歌单链接即可添加，标题会自动读取。</p>
              )}
              {config.music.playlists.map((playlist, index) => {
                const hidden = playlist.visible === false;
                return (
                  <div className={cx('site-playlist', playlist.id === config.music.activePlaylistId && 'is-active', hidden && 'is-hidden')} key={playlist.id}>
                    <button
                      type="button"
                      className="site-playlist__active"
                      onClick={() => void setActivePlaylist(playlist)}
                      disabled={playlistBusy === `active:${playlist.id}`}
                      aria-label={`Use ${playlist.name} as the default channel`}
                      title="Use as default channel"
                    >
                      {playlist.id === config.music.activePlaylistId ? <Check size={13} /> : <Radio size={13} />}
                    </button>
                    {playlist.cover ? (
                      <img className="site-playlist__cover" src={playlist.cover} alt="" referrerPolicy="no-referrer" loading="lazy" />
                    ) : (
                      <span className="site-playlist__cover site-playlist__cover--placeholder" aria-hidden="true"><Radio size={14} /></span>
                    )}
                    <div className="site-playlist__fields">
                      <input
                        className="admin-input admin-input--sm"
                        value={playlist.name}
                        onChange={(event) => editPlaylistField(index, 'name', event.target.value)}
                        onBlur={(event) => void persistPlaylistField(playlist, 'name', event.target.value)}
                        placeholder="Channel name"
                        disabled={playlistBusy === `meta:${playlist.id}:name`}
                      />
                      <span className="site-playlist__meta mono">
                        ID {playlist.id}
                        {playlist.creator ? ` · ${playlist.creator}` : ''}
                        {playlist.trackCount ? ` · ${playlist.trackCount} 首` : ''}
                      </span>
                      <input
                        className="admin-input admin-input--sm"
                        value={playlist.note}
                        onChange={(event) => editPlaylistField(index, 'note', event.target.value)}
                        onBlur={(event) => void persistPlaylistField(playlist, 'note', event.target.value)}
                        placeholder="Short description / mood"
                        disabled={playlistBusy === `meta:${playlist.id}:note`}
                      />
                    </div>
                    <button
                      type="button"
                      className={cx('site-playlist__visibility', hidden && 'is-off')}
                      onClick={() => void togglePlaylistVisibility(playlist)}
                      disabled={playlistBusy === `visible:${playlist.id}`}
                      aria-label={hidden ? 'Show playlist on public site' : 'Hide playlist from public site'}
                      title={hidden ? '已隐藏：公开页面不显示，点击恢复显示' : '公开页面显示中，点击隐藏'}
                    >
                      {playlistBusy === `visible:${playlist.id}` ? (
                        <LoaderCircle size={13} className="spin" />
                      ) : hidden ? (
                        <EyeOff size={13} />
                      ) : (
                        <Eye size={13} />
                      )}
                      <span>{hidden ? '隐藏' : '显示'}</span>
                    </button>
                    <button
                      type="button"
                      className="admin-icon-btn admin-icon-btn--danger"
                      onClick={() => void removePlaylist(playlist)}
                      disabled={playlistBusy === `delete:${playlist.id}`}
                      aria-label="Remove playlist"
                    >
                      {playlistBusy === `delete:${playlist.id}` ? <LoaderCircle size={14} className="spin" /> : <Trash2 size={14} />}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="site-music__help">
              <span className="mono">PLAYLIST URL → BACKEND</span>
              <p>
                在网易云音乐打开歌单，复制地址栏或分享链接粘贴到上方即可添加。后端会解析歌单 ID、读取标题/封面/歌曲数并写入私有数据仓库；右侧眼睛按钮控制该歌单是否在公开页面显示。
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
                <span
                  key={playlist.id}
                  className={cx(
                    'music-channel',
                    playlist.id === config.music.activePlaylistId && 'is-active',
                    playlist.visible === false && 'is-hidden',
                  )}
                >
                  {playlist.name}
                  {playlist.visible === false ? ' · 隐藏' : ''}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="admin-card site-toys">
          <div className="admin-card__head">
            <div>
              <span className="eyebrow eyebrow--small">TOYBOX / LAYOUT</span>
              <h2>What is on the shelf.</h2>
            </div>
            <Radio size={18} color="var(--muted)" />
          </div>
          <p className="site-toys__intro">
            A live miniature of the public bento shelf. Drag tiles to rearrange them like a phone
            home screen — everything reflows to the next free slot. Drag a tile out to the tray to
            hide it from the public drawer.
          </p>
          <ToyShelfEditor
            order={config.toys.order}
            visible={config.toys.visible}
            onChange={(order, visible) =>
              setConfig((current) => ({
                ...current,
                toys: { order, visible },
              }))
            }
          />
        </section>

        <section className="admin-card site-publish">
          <span className="eyebrow eyebrow--small">PUBLISH TARGET</span>
          <div className="site-publish__target">
            <code>site-data/site.json</code>
            <span className="mono">BRANCH / main</span>
            <span className="mono">LAST LOCAL EDIT / {new Date(config.updatedAt).toLocaleDateString('en-GB')}</span>
          </div>
          <p>
            Publishing writes the private data repo; the public site reads it through the Cloudflare
            Worker. Toy visibility and order update without rebuilding the site.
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
