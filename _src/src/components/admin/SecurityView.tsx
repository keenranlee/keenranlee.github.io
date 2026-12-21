import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Camera, Clock3, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { getSecurityOverview, type SecurityOverview } from '@/admin/security';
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

  const pendingApprovals = data?.approvals.filter((item) => item.status === 'pending') ?? [];

  return (
    <div className="admin-view security-view">
      <AdminPageHead
        eyebrow="Security / safe demo archive"
        title="Who came in, and how."
        subtitle="白名单审批、登录尝试、设备/IP 哈希档案、授权摄像头记录与恢复入口日志。只保存元数据与哈希，不保存明文密码；诱饵页不收集真实资料。"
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
            <div className="security-stat"><span>白名单设备/IP</span><strong>{data.whitelist.length}</strong></div>
            <div className="security-stat"><span>待审批</span><strong>{pendingApprovals.length}</strong></div>
            <div className="security-stat"><span>设备</span><strong>{data.devices.length}</strong></div>
            <div className="security-stat"><span>归并档案</span><strong>{data.profiles.length}</strong></div>
            <div className="security-stat"><span>登录尝试</span><strong>{data.attempts.length}</strong></div>
            <div className="security-stat"><span>授权照片</span><strong>{data.photos.length}</strong></div>
          </div>

          <div className="security-grid">
            <section className="admin-card security-card">
              <div className="admin-card__head">
                <div><span className="eyebrow eyebrow--small">WHITELIST / APPROVALS</span><h2>白名单与审批</h2></div>
                <ShieldCheck size={17} color="var(--muted)" />
              </div>
              <div className="security-list">
                {data.approvals.length === 0 && <p className="security-muted">还没有审批请求。</p>}
                {[...data.approvals].reverse().slice(0, 12).map((item) => (
                  <div className="security-row" key={item.id}>
                    <span className={`security-pill is-${item.status}`}>{STATUS_LABEL[item.status] || item.status}</span>
                    <div className="security-row__main">
                      <strong>{item.purpose === 'recovery' ? '恢复入口' : '后台访问'} · {item.deviceId}</strong>
                      <span className="mono">IP {shortHash(item.ipHash, 16)} · {fmt(item.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="security-subhead">已批准组合</div>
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
                仅在用户点击“允许并拍照”并通过浏览器摄像头权限后采集；拒绝授权只记录拒绝事件。照片只存放在私有 site-data，仅管理员和老师查看。
              </p>
              <div className="security-photos">
                {data.photos.length === 0 && <p className="security-muted">还没有授权拍照记录。</p>}
                {[...data.photos].reverse().map((photo) => (
                  <div className="security-photo" key={photo.id}>
                    <img src={photo.image} alt={`授权拍照 ${photo.id}`} loading="lazy" />
                    <div className="mono">
                      <span>{fmt(photo.at)}</span>
                      <span>{photo.deviceId} · {shortHash(photo.ipHash, 10)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="admin-card security-card">
              <div className="admin-card__head">
                <div><span className="eyebrow eyebrow--small">RECOVERY / AUDIT</span><h2>恢复入口记录</h2></div>
                <span className="mono security-count">{data.recovery.length} ATTEMPTS</span>
              </div>
              <div className="security-list">
                {data.recovery.length === 0 && <p className="security-muted">还没有恢复入口尝试。</p>}
                {[...data.recovery].reverse().slice(0, 20).map((item) => (
                  <div className="security-row" key={item.id}>
                    <span className={`security-pill ${item.success ? 'is-approved' : 'is-denied'}`}>{item.success ? '成功' : '失败'}</span>
                    <div className="security-row__main">
                      <strong>{item.deviceId}</strong>
                      <span className="mono">{fmt(item.at)} · IP {shortHash(item.ipHash, 12)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="security-footnote">
                当前活跃会话：{data.sessions.length} 个 · 档案生成于 {fmt(data.generatedAt)}
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
