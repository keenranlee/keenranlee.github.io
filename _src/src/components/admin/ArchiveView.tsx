import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Ban, Clock3, Image, LoaderCircle, RefreshCw, ShieldCheck, UserCheck, UserRound, X } from 'lucide-react';
import {
  archiveBlockProfile,
  archiveRejectProfile,
  archiveWhitelistProfile,
  getArchiveDetail,
  getArchiveList,
  type ArchivePhotoItem,
  type ArchiveProfileRow,
} from '@/admin/security';
import { AdminPageHead } from '@/components/admin/AdminUI';

function fmt(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('zh-CN', { hour12: false });
}

function shortId(value: string, size = 10) {
  if (!value) return '—';
  return value.length > size ? `${value.slice(0, size)}…` : value;
}

export function ArchiveView() {
  const [profiles, setProfiles] = useState<ArchiveProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    mode: 'usernames' | 'photos';
    profile: ArchiveProfileRow;
    loading: boolean;
    usernames: string[];
    photos: ArchivePhotoItem[];
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getArchiveList();
      setProfiles(Array.isArray(data.profiles) ? data.profiles : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : '用户档案加载失败。');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (profile: ArchiveProfileRow, mode: 'usernames' | 'photos') => {
    setDetail({ mode, profile, loading: true, usernames: [], photos: [] });
    try {
      const data = await getArchiveDetail(profile.ipFolder);
      setDetail({ mode, profile, loading: false, usernames: data.usernames || [], photos: data.photos || [] });
    } catch (err) {
      setError(err instanceof Error ? err.message : '档案详情加载失败。');
      setDetail(null);
    }
  };

  const block = async (profile: ArchiveProfileRow) => {
    setBusyAction(`block:${profile.ipFolder}`);
    setError(null);
    try {
      await archiveBlockProfile(profile.ipFolder);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '拉黑失败。');
    } finally {
      setBusyAction(null);
    }
  };

  const reject = async (profile: ArchiveProfileRow) => {
    setBusyAction(`reject:${profile.ipFolder}`);
    setError(null);
    try {
      await archiveRejectProfile(profile.ipFolder);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '拒绝失败。');
    } finally {
      setBusyAction(null);
    }
  };

  const whitelist = async (profile: ArchiveProfileRow) => {
    setBusyAction(`whitelist:${profile.ipFolder}`);
    setError(null);
    try {
      await archiveWhitelistProfile(profile.ipFolder);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '拉白失败。');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="admin-view archive-view">
      <AdminPageHead
        eyebrow="Archive / face review"
        title="User archive."
        subtitle="按 IP 建立访客档案：查看该 IP 输入过的用户名（去重）和拍到的全部照片，并可拉黑设备或拒绝待确认的访问申请。档案保存在私有 site-data/archive/ 下。"
        actions={
          <button type="button" className="admin-btn admin-btn--primary" onClick={() => void load()} disabled={loading}>
            {loading ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
            {loading ? '刷新中…' : '刷新档案'}
          </button>
        }
      />

      {error && (
        <div className="admin-banner admin-banner--error">
          <AlertTriangle size={14} /> {error}
        </div>
      )}

      {loading && profiles.length === 0 ? (
        <div className="admin-card security-empty"><LoaderCircle size={18} className="spin" /> 正在读取 site-data/archive/…</div>
      ) : profiles.length === 0 ? (
        <div className="admin-card security-empty">还没有用户档案。有人访问后台登录页后会自动创建。</div>
      ) : (
        <div className="admin-card archive-card">
          <div className="archive-table-wrap">
            <table className="archive-table">
              <thead>
                <tr>
                  <th>IP / 档案</th>
                  <th>设备 ID</th>
                  <th>首次 / 最近访问</th>
                  <th>用户名</th>
                  <th>照片</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((profile) => (
                  <tr key={profile.ipFolder} className={profile.blacklisted ? 'is-blocked' : ''}>
                    <td>
                      <strong className="mono">{profile.ip}</strong>
                      <span className="mono archive-sub">{profile.ipFolder}</span>
                    </td>
                    <td>
                      {profile.deviceIds.length === 0 ? '—' : profile.deviceIds.map((id) => (
                        <span className="mono archive-device" key={id} title={id}>{shortId(id, 14)}</span>
                      ))}
                    </td>
                    <td>
                      <span className="archive-time">{fmt(profile.firstSeen)}</span>
                      <span className="archive-time">{fmt(profile.lastSeen)}</span>
                    </td>
                    <td>{profile.usernameCount}</td>
                    <td>{profile.photoCount}</td>
                    <td>
                      <div className="archive-status">
                        {profile.blacklisted && <span className="security-pill is-denied">黑名单</span>}
                        {profile.whitelisted && <span className="security-pill is-approved">已授权</span>}
                        {!profile.whitelisted && profile.pending && <span className="security-pill is-pending">待确认</span>}
                        {!profile.blacklisted && !profile.whitelisted && !profile.pending && <span className="security-pill">未授权</span>}
                      </div>
                    </td>
                    <td>
                      <div className="archive-actions">
                        <button type="button" className="admin-btn admin-btn--tiny admin-btn--ghost" onClick={() => void openDetail(profile, 'usernames')}>
                          <UserRound size={12} /> 用户名
                        </button>
                        <button type="button" className="admin-btn admin-btn--tiny admin-btn--ghost" onClick={() => void openDetail(profile, 'photos')}>
                          <Image size={12} /> 照片
                        </button>
                        {!profile.whitelisted && (
                          <button
                            type="button"
                            className="admin-btn admin-btn--tiny archive-whitelist-btn"
                            onClick={() => void whitelist(profile)}
                            disabled={busyAction === `whitelist:${profile.ipFolder}`}
                            title="加入设备授权名单（同时解除拉黑）"
                          >
                            <UserCheck size={12} /> {busyAction === `whitelist:${profile.ipFolder}` ? '拉白中…' : '拉白'}
                          </button>
                        )}
                        {profile.canReject && (
                          <button
                            type="button"
                            className="admin-btn admin-btn--tiny admin-btn--ghost"
                            onClick={() => void reject(profile)}
                            disabled={busyAction === `reject:${profile.ipFolder}`}
                          >
                            <Clock3 size={12} /> {busyAction === `reject:${profile.ipFolder}` ? '拒绝中…' : '拒绝'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-btn admin-btn--tiny archive-block-btn"
                          onClick={() => void block(profile)}
                          disabled={busyAction === `block:${profile.ipFolder}`}
                        >
                          <Ban size={12} /> {busyAction === `block:${profile.ipFolder}` ? '拉黑中…' : '拉黑'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="security-footnote">
            拉黑会永久屏蔽该档案下所有设备 ID（不封 IP），之后访问后台静默跳回首页；“拒绝”只拒绝当前待确认的访问申请，不拉黑。
          </p>
        </div>
      )}

      {detail && (
        <div className="archive-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setDetail(null)}>
          <div className="archive-modal" onClick={(event) => event.stopPropagation()}>
            <div className="archive-modal__head">
              <div>
                <span className="eyebrow eyebrow--small">{detail.mode === 'usernames' ? 'USERNAMES / DEDUPED' : 'PHOTOS / FACE CAPTURE'}</span>
                <h2 className="mono">{detail.profile.ip}</h2>
              </div>
              <button type="button" className="admin-icon-btn" onClick={() => setDetail(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {detail.loading ? (
              <div className="security-empty"><LoaderCircle size={18} className="spin" /> 正在读取详细档案…</div>
            ) : detail.mode === 'usernames' ? (
              detail.usernames.length === 0 ? (
                <p className="security-muted">该 IP 还没有输入过用户名。</p>
              ) : (
                <ul className="archive-username-list">
                  {detail.usernames.map((name, index) => (
                    <li key={`${name}-${index}`}><span className="security-pill is-neutral">#{index + 1}</span> <span className="mono">{name}</span></li>
                  ))}
                </ul>
              )
            ) : detail.photos.length === 0 ? (
              <p className="security-muted">该 IP 还没有拍到照片。</p>
            ) : (
              <div className="archive-photo-grid">
                {detail.photos.map((photo) => (
                  <figure key={photo.name}>
                    <img src={photo.dataUrl} alt={photo.name} loading="lazy" />
                    <figcaption className="mono">{photo.name}</figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
