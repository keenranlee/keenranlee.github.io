import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Camera, Clock3, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { getSecurityOverview, unblockSecurityDevice, whitelistSecurityDevice, type SecurityOverview } from '@/admin/security';
import { AdminPageHead } from '@/components/admin/AdminUI';

function fmt(iso?: string | number) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('zh-CN', { hour12: false });
}

function shortHash(value: string, size = 12) {
  if (!value) return '—';
  return value.length > size ? `${value.slice(0, size)}…` : value;
}

const STATUS_LABEL: Record<string, string> = {
  pending: '待审批',
  approved: '已批准',
  expired: '已过期',
  denied: '已拒绝',
};

export function SecurityView() {
  const [data, setData] = useState<SecurityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unblocking, setUnblocking] = useState<string | null>(null);
  const [whitelisting, setWhitelisting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await getSecurityOverview());
    } catch (err) {
      setError(err instanceof Error ? err.message : '安全档案加载失败。');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const unblock = async (deviceId: string) => {
    setUnblocking(deviceId);
    setError(null);
    try {
      await unblockSecurityDevice(deviceId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '解除拉黑失败。');
    } finally {
      setUnblocking(null);
    }
  };

  const whitelist = async (deviceId: string) => {
    setWhitelisting(deviceId);
    setError(null);
    try {
      await whitelistSecurityDevice(deviceId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '拉白失败。');
    } finally {
      setWhitelisting(null);
    }
  };

  const pendingApprovals = data?.approvals.filter((item) => item.status === 'pending') ?? [];
  const blacklist = data?.blacklist ?? [];

  return (
    <div className="admin-view security-view">
      <AdminPageHead
        eyebrow="Security / safe demo archive"
        title="Who came in, and how."
        subtitle="新设备首次访问邮件确认（同意一次后免再次确认）、拒绝即拉黑、设备/IP 哈希档案与授权摄像头记录。只保存元数据与哈希，不保存明文密码；诱饵页不收集真实资料。"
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

      {!data && loading && (
        <div className="admin-card security-empty"><LoaderCircle size={18} className="spin" /> 正在读取 site-data/security.json…</div>
      )}

      {data && (
        <>
          <div className="security-stats">
            <div className="security-stat"><span>已授权</span><strong>{data.whitelist.length}</strong></div>
            <div className="security-stat"><span>黑名单</span><strong>{blacklist.length}</strong></div>
            <div className="security-stat"><span>待审批</span><strong>{pendingApprovals.length}</strong></div>
            <div className="security-stat"><span>设备</span><strong>{data.devices.length}</strong></div>
            <div className="security-stat"><span>归并档案</span><strong>{data.profiles.length}</strong></div>
            <div className="security-stat"><span>登录尝试</span><strong>{data.attempts.length}</strong></div>
            <div className="security-stat"><span>授权照片</span><strong>{data.photos.length}</strong></div>
          </div>

          <div className="security-grid">
            <section className="admin-card security-card">
              <div className="admin-card__head">
                <div><span className="eyebrow eyebrow--small">APPROVALS / ACCESS LISTS</span><h2>邮件审批与黑名单</h2></div>
                <ShieldCheck size={17} color="var(--muted)" />
              </div>
              <p className="security-footnote">
                后台访问结合设备校验与账号密码。连续三次输错密码、哈希与 IP 不匹配、或点击 Deny &amp; block device 都会永久拉黑该设备 ID（不封 IP），之后访问后台静默跳回首页；在下方黑名单列表点“恢复”可单独解除，恢复后需重新验证。
              </p>
              <div className="security-subhead">黑名单（拒绝即拉黑）</div>
              <div className="security-list">
                {blacklist.length === 0 && <p className="security-muted">当前没有被拉黑的设备/IP。</p>}
                {[...blacklist].reverse().map((item, index) => (
                  <div className="security-row" key={`${item.deviceId}-${item.blockedAt}-${index}`}>
                    <span className="security-pill is-denied">BLOCKED</span>
                    <div className="security-row__main">
                      <strong>{item.deviceId}</strong>
                      <span className="mono">IP {shortHash(item.ipHash, 16)} · {fmt(item.blockedAt)}{item.reason ? ` · ${item.reason}` : ''}</span>
                    </div>
                    <button
                      type="button"
                      className="admin-btn admin-btn--tiny admin-btn--ghost security-unblock"
                      onClick={() => void unblock(item.deviceId)}
                      disabled={unblocking === item.deviceId}
                    >
                      {unblocking === item.deviceId ? '恢复中…' : '恢复'}
                    </button>
                    <button
                      type="button"
                      className="admin-btn admin-btn--tiny archive-whitelist-btn"
                      onClick={() => void whitelist(item.deviceId)}
                      disabled={whitelisting === item.deviceId}
                      title="解除拉黑并加入设备授权名单"
                    >
                      {whitelisting === item.deviceId ? '拉白中…' : '拉白'}
                    </button>
                  </div>
                ))}
              </div>
              <div className="security-subhead">审批记录</div>
              <div className="security-list security-list--scroll">
                {data.approvals.length === 0 && <p className="security-muted">还没有审批请求。</p>}
                {[...data.approvals].reverse().slice(0, 12).map((item) => (
                  <div className="security-row" key={item.id}>
                    <span className={`security-pill is-${item.status}`}>{STATUS_LABEL[item.status] || item.status}</span>
                    <div className="security-row__main">
                      <strong>后台访问 · {item.deviceId}</strong>
                      <span className="mono">IP {shortHash(item.ipHash, 16)} · {fmt(item.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="security-subhead">已授权设备（同意一次，永久免再次确认）</div>
              <div className="security-list">
                {data.whitelist.length === 0 && <p className="security-muted">暂无。</p>}
                {[...data.whitelist].reverse().map((item, index) => (
                  <div className="security-row" key={`${item.deviceId}-${item.ipHash}-${index}`}>
                    <span className="security-pill is-approved">ALLOW</span>
                    <div className="security-row__main">
                      <strong>{item.deviceId}</strong>
                      <span className="mono">IP {shortHash(item.ipHash, 18)} · {fmt(item.approvedAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="admin-card security-card">
              <div className="admin-card__head">
                <div><span className="eyebrow eyebrow--small">PROFILES / LINKING</span><h2>跨设备 / IP 归并档案</h2></div>
                <span className="mono security-count">{data.profiles.length} PROFILES</span>
              </div>
              <div className="security-list">
                {data.profiles.length === 0 && <p className="security-muted">暂无档案。</p>}
                {[...data.profiles].reverse().slice(0, 8).map((profile) => {
                  const devices = data.devices.filter((device) => device.profileId === profile.id);
                  return (
                    <div className="security-profile" key={profile.id}>
                      <div className="security-profile__head">
                        <strong className="mono">{profile.id}</strong>
                        <span className="mono">{profile.deviceIds.length} 设备 · {profile.ipHashes.length} IP · {profile.uaHashes.length} UA</span>
                      </div>
                      <div className="security-chips">
                        {devices.map((device) => <span className="security-chip mono" key={device.id}>{device.id}</span>)}
                      </div>
                      <div className="security-profile__meta mono">
                        {profile.signals?.lang || '—'} · {profile.signals?.timezone || '—'} · {profile.signals?.screen || '—'} · {profile.signals?.platform || '—'}
                      </div>
                      <div className="security-profile__meta mono">
                        IP {profile.ipHashes.slice(-3).map((h) => shortHash(h, 10)).join(' / ') || '—'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="admin-card security-card">
              <div className="admin-card__head">
                <div><span className="eyebrow eyebrow--small">LOGIN / ATTEMPTS</span><h2>登录尝试</h2></div>
                <Clock3 size={17} color="var(--muted)" />
              </div>
              <div className="security-list security-list--scroll">
                {data.attempts.length === 0 && <p className="security-muted">还没有登录记录。</p>}
                {[...data.attempts].reverse().slice(0, 30).map((item) => (
                  <div className="security-row" key={item.id}>
                    <span className={`security-pill ${item.success ? 'is-approved' : 'is-denied'}`}>{item.success ? '成功' : item.reason || '失败'}</span>
                    <div className="security-row__main">
                      <strong>{item.username || '(空)'} · {item.deviceId}</strong>
                      <span className="mono">{fmt(item.at)} · IP {shortHash(item.ipHash, 12)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="security-footnote">明文密码从不记录；诱饵页提交只记录事件元数据。</p>
            </section>

            <section className="admin-card security-card">
              <div className="admin-card__head">
                <div><span className="eyebrow eyebrow--small">EVENTS / AUDIT</span><h2>安全事件</h2></div>
                <span className="mono security-count">{data.events.length} EVENTS</span>
              </div>
              <div className="security-list security-list--scroll">
                {data.events.length === 0 && <p className="security-muted">暂无事件。</p>}
                {[...data.events].reverse().slice(0, 40).map((item) => (
                  <div className="security-row" key={item.id}>
                    <span className="security-pill is-neutral">{item.type}</span>
                    <div className="security-row__main">
                      <strong>{item.deviceId || '—'}</strong>
                      <span className="mono">{fmt(item.at)} · IP {shortHash(item.ipHash, 12)}{item.detail ? ` · ${item.detail}` : ''}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="admin-card security-card">
              <div className="admin-card__head">
                <div><span className="eyebrow eyebrow--small">CAMERA / CONSENT ARCHIVE</span><h2>授权摄像头记录</h2></div>
                <Camera size={17} color="var(--muted)" />
              </div>
              <p className="security-footnote">
                仅在用户点击“允许并拍照”并通过浏览器摄像头权限后采集，用于人脸识别与安全验证；拒绝授权只记录拒绝事件。照片及后端人脸框/分数元数据保存在私有 site-data/security.json，供人脸审核。
              </p>
              <div className="security-photos">
                {data.photos.length === 0 && <p className="security-muted">还没有授权拍照记录。</p>}
                {[...data.photos].reverse().map((photo) => (
                  <div className="security-photo" key={photo.id}>
                    <img src={photo.image} alt={`授权拍照 ${photo.id}`} loading="lazy" />
                    <div className="mono">
                      <span>{fmt(photo.at)} · {photo.faceDetected ? `人脸通过 (${Math.round((photo.faceScore || 0) * 100)}%)` : '未检测到人脸'}</span>
                      <span>{photo.deviceId} · {shortHash(photo.ipHash, 10)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="admin-card security-card">
              <div className="admin-card__head">
                <div><span className="eyebrow eyebrow--small">SESSION / ACCESS</span><h2>当前会话</h2></div>
                <span className="mono security-count">{data.sessions.length} SESSIONS</span>
              </div>
              <div className="security-list">
                {data.sessions.length === 0 && <p className="security-muted">当前没有活跃会话。</p>}
                {[...data.sessions].reverse().map((item, index) => (
                  <div className="security-row" key={`${item.deviceId}-${item.createdAt}-${index}`}>
                    <span className="security-pill is-approved">ONLINE</span>
                    <div className="security-row__main">
                      <strong>{item.deviceId}</strong>
                      <span className="mono">到期：{fmt(item.expiresAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="security-footnote">
                档案生成于 {fmt(data.generatedAt)}
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
