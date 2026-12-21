import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { beginSession } from '@/admin/auth';
import { saveToken, verifyToken } from '@/admin/github';
import {
  bootstrapSecurity,
  checkRecoveryApproval,
  checkSecuritySession,
  getDeviceId,
  getSecuritySession,
  loginSecurity,
  requestRecoveryApproval,
  securityEvent,
  submitRecovery as submitRecoveryCode,
} from '@/admin/security';
import { GithubIcon } from '@/components/icons';
import { BrandMark } from '@/components/BrandMark';
import { ThemeToggle } from '@/components/ThemeToggle';

type Stage =
  | 'checking'
  | 'pending'
  | 'camera'
  | 'login'
  | 'decoy'
  | 'legacy'
  | 'error'
  | 'recovery-pending'
  | 'recovery-camera'
  | 'recovery-code';

interface PendingInfo {
  requestId?: string;
  emailSent?: boolean;
  emailError?: string;
  deviceId: string;
}

export function Login({ onSuccess }: { onSuccess: () => void }) {
  const recoveryMode = new URLSearchParams(window.location.search).get('recovery') === '1';
  const saveSecuritySessionEmpty = () => {
    try {
      sessionStorage.removeItem('keenran-security-session-v1');
    } catch {
      // ignore
    }
  };
  const [stage, setStage] = useState<Stage>('checking');
  const [pending, setPending] = useState<PendingInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);

  const [username, setUsername] = useState('keenranlee');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [decoy, setDecoy] = useState({ username: '', password: '', phone: '', email: '' });
  const [decoyDone, setDecoyDone] = useState(false);

  const [recoveryCode, setRecoveryCode] = useState('');
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);

  const [legacyToken, setLegacyToken] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const finish = () => {
    if (!beginSession()) {
      setError('浏览器阻止了 sessionStorage，请允许后重试。');
      return;
    }
    setSuccess(true);
    window.setTimeout(onSuccess, 300);
  };

  const goAfterCamera = (target: 'login' | 'recovery-code') => {
    setStage(target === 'login' ? 'login' : 'recovery-code');
    setError(null);
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  useEffect(() => () => stopCamera(), []);

  const bootstrapAdmin = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const data = await bootstrapSecurity('admin');
      if (data.status === 'approved') {
        setPending(null);
        setStage('camera');
      } else {
        setPending({ requestId: data.requestId, emailSent: data.emailSent, emailError: data.emailError, deviceId: data.deviceId });
        setStage('pending');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : '安全后端检查失败。';
      const status = (err as { status?: number }).status;
      if (status === 0 || status === 503) {
        setNotice(message);
        setStage('legacy');
      } else {
        setError(message);
        setStage('error');
      }
    } finally {
      setBusy(false);
    }
  };

  const checkRecovery = async (requestIfNeeded: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const status = await checkRecoveryApproval();
      if (status.approved) {
        setPending(null);
        setStage('recovery-camera');
        return;
      }
      if (requestIfNeeded) {
        const data = await requestRecoveryApproval();
        setPending({ requestId: data.requestId, emailSent: data.emailSent, emailError: data.emailError, deviceId: data.deviceId });
        setStage('recovery-pending');
      } else {
        setStage('recovery-pending');
        setPending({ deviceId: getDeviceId() });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '恢复入口检查失败。');
      setStage('error');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    // If a valid security session exists in this tab, verify it (including IP binding).
    const startFresh = () => {
      if (recoveryMode) void checkRecovery(true);
      else void bootstrapAdmin();
    };
    const stored = getSecuritySession();
    if (stored) {
      void checkSecuritySession()
        .then((data) => {
          if (data.ok) finish();
          else {
            saveSecuritySessionEmpty();
            startFresh();
          }
        })
        .catch(() => {
          saveSecuritySessionEmpty();
          startFresh();
        });
      return;
    }
    startFresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const retryBootstrap = () => {
    if (recoveryMode) void checkRecovery(false);
    else void bootstrapAdmin();
  };

  const captureAndContinue = async (target: 'login' | 'recovery-code') => {
    setBusy(true);
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        await securityEvent('camera_unavailable', { note: 'getUserMedia unavailable' }).catch(() => undefined);
        goAfterCamera(target);
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error('Video preview unavailable.');
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL('image/jpeg', 0.72);
      await securityEvent('camera_captured', { image });
      stopCamera();
      goAfterCamera(target);
    } catch (err) {
      stopCamera();
      const name = (err as { name?: string })?.name || '';
      const denied = name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
      await securityEvent(denied ? 'camera_denied' : 'camera_unavailable', {
        note: err instanceof Error ? `${name || 'Error'}: ${err.message}`.slice(0, 140) : 'camera failed',
      }).catch(() => undefined);
      if (denied) {
        setNotice('你未授权摄像头。已记录拒绝事件；可继续进入登录页（演示不采集照片）。');
      } else {
        setNotice('摄像头不可用，已记录原因；可继续进入登录页。');
      }
      goAfterCamera(target);
    } finally {
      setBusy(false);
    }
  };

  const declineCamera = (target: 'login' | 'recovery-code') => {
    void securityEvent('camera_denied', { note: 'user declined consent button' }).catch(() => undefined);
    setNotice('已记录拒绝摄像头授权；演示不采集照片，继续进入。');
    goAfterCamera(target);
  };

  const submitLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await loginSecurity(username.trim(), password);
      if (result.ok) {
        setPassword('');
        finish();
        return;
      }
      if (result.status === 'decoy') {
        setPassword('');
        setDecoy({ username: '', password: '', phone: '', email: '' });
        setDecoyDone(false);
        setStage('decoy');
        void securityEvent('decoy_visit').catch(() => undefined);
        return;
      }
      if (result.status === 'pending') {
        setPassword('');
        setPending({ deviceId: getDeviceId() });
        setStage('pending');
        await bootstrapAdmin();
        return;
      }
      setPassword('');
      setAttemptsLeft(result.attemptsLeft ?? null);
      setError(result.error || `账号或密码错误。还剩 ${result.attemptsLeft ?? 0} 次机会。`);
    } catch (err) {
      const message = err instanceof Error ? err.message : '登录失败。';
      const status = (err as { status?: number }).status;
      if (status === 403) {
        setPassword('');
        setPending({ deviceId: getDeviceId() });
        setStage('pending');
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  };

  const submitDecoy = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      // Safety: never send username/password/phone/email values anywhere.
      await securityEvent('decoy_submit', { note: `filled_username=${Boolean(decoy.username)} filled_password=${Boolean(decoy.password)} filled_phone=${Boolean(decoy.phone)} filled_email=${Boolean(decoy.email)}` });
      setDecoyDone(true);
      setDecoy({ username: '', password: '', phone: '', email: '' });
    } catch {
      setDecoyDone(true);
    } finally {
      setBusy(false);
    }
  };

  const submitRecovery = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await submitRecoveryCode(recoveryCode);
      setRecoveryCode('');
      if (result.ok) {
        finish();
        return;
      }
      setError(result.error || '恢复码不正确，可继续尝试。每次尝试都已记录并发送通知。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '恢复登录失败。');
    } finally {
      setBusy(false);
    }
  };

  const legacyLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const token = legacyToken.trim();
      const info = await verifyToken(token);
      if (info.login !== 'keenranlee') throw new Error(`Token 属于 ${info.login}，不是 @keenranlee。`);
      saveToken(token, true);
      setLegacyToken('');
      finish();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Token 校验失败。');
    } finally {
      setBusy(false);
    }
  };

  const continueRecovery = () => {
    void checkRecovery(false);
    if (pending) setNotice('正在检查恢复入口审批状态…');
  };

  const renderCamera = (target: 'login' | 'recovery-code') => (
    <div className="sec-panel">
      <span className="eyebrow eyebrow--small">安全演示 / 摄像头授权</span>
      <h2>先确认摄像头权限。</h2>
      <p className="login-panel__intro">
        进入登录前，本演示会先明确请求摄像头权限；只有你点击允许并在浏览器中同意后，才会拍摄一张
        320×240 小图用于后台安全审计（仅你和老师查看）。拒绝授权不会采集照片，只会记录拒绝事件后继续。
      </p>
      <video ref={videoRef} className="sec-video" muted playsInline aria-hidden="true" />
      <div className="sec-actions">
        <button
          type="button"
          className="admin-submit login-oauth__btn"
          onClick={() => void captureAndContinue(target)}
          disabled={busy || success}
        >
          {busy ? <LoaderCircle size={15} className="spin" /> : <Camera size={16} />}
          {busy ? '正在请求权限/拍照…' : '允许并拍照，继续'}
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--ghost"
          onClick={() => declineCamera(target)}
          disabled={busy || success}
        >
          不授权，直接继续
        </button>
      </div>
      {notice && <p className="sec-note">{notice}</p>}
      {error && (
        <p className="admin-error" role="alert">
          <AlertTriangle size={14} aria-hidden="true" /> {error}
        </p>
      )}
    </div>
  );

  const renderPanel = () => {
    if (success) {
      return (
        <div className="sec-panel sec-panel--center">
          <div className="sec-success"><Check size={26} /></div>
          <h2>已解锁。</h2>
          <p className="login-panel__intro">正在进入安全演示后台…</p>
        </div>
      );
    }

    if (stage === 'checking') {
      return (
        <div className="sec-panel sec-panel--center">
          <LoaderCircle size={24} className="spin" />
          <h2>正在检查白名单…</h2>
          <p className="login-panel__intro">首次访问或新 IP 会发送邮件审批请求。</p>
        </div>
      );
    }

    if (stage === 'pending' || stage === 'recovery-pending') {
      const isRecovery = stage === 'recovery-pending';
      return (
        <div className="sec-panel">
          <span className="eyebrow eyebrow--small">{isRecovery ? '恢复入口 / 审批' : '新设备 / 邮件审批'}</span>
          <h2>等待你在邮件里点击“同意”。</h2>
          <p className="login-panel__intro">
            {isRecovery
              ? '已向你的邮箱发送恢复入口审批邮件（30 分钟内有效，仅一次）。点击邮件里的同意链接后，再点下面的按钮。'
              : '这个设备或 IP 不在白名单内。已向你的邮箱发送审批邮件（30 分钟内有效，仅一次）。点击邮件里的同意链接后，再点下面的按钮。'}
          </p>
          <div className="sec-facts">
            <span><MailCheck size={14} aria-hidden="true" /> 收件邮箱：keenranlee@yeah.net、keenranlee@gmail.com</span>
            {pending?.deviceId && <span className="mono">设备：{pending.deviceId}</span>}
            {pending?.requestId && <span className="mono">请求：{pending.requestId}</span>}
            {pending?.emailSent === false && (
              <span className="sec-warn">
                邮件发送失败：{pending.emailError || '未知原因'}。请检查后端 Resend 配置。
              </span>
            )}
          </div>
          <div className="sec-actions">
            <button type="button" className="admin-submit login-oauth__btn" onClick={retryBootstrap} disabled={busy}>
              {busy ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />}
              {busy ? '检查中…' : '我已完成邮件审批，重新检查'}
            </button>
            <button type="button" className="admin-btn admin-btn--ghost" onClick={() => { window.location.href = '/'; }}>
              返回首页
            </button>
          </div>
          {isRecovery && (
            <button type="button" className="login-setup-link" onClick={continueRecovery} disabled={busy}>
              已审批？只检查恢复入口状态
            </button>
          )}
          {error && (
            <p className="admin-error" role="alert">
              <AlertTriangle size={14} aria-hidden="true" /> {error}
            </p>
          )}
        </div>
      );
    }

    if (stage === 'camera') return renderCamera('login');
    if (stage === 'recovery-camera') return renderCamera('recovery-code');

    if (stage === 'login') {
      return (
        <div className="sec-panel">
          <span className="eyebrow eyebrow--small">安全演示 / 账号密码</span>
          <h2>输入账号和密码。</h2>
          <p className="login-panel__intro">
            连续输错 3 次会进入锁定/诱饵注册演示页。密码不会以明文保存或发送。
          </p>
          <form className="login-form sec-form" onSubmit={submitLogin}>
            <label className="admin-field">
              <span className="admin-label">Username</span>
              <span className="sec-input-wrap">
                <UserRound size={15} aria-hidden="true" />
                <input
                  className="admin-input"
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </span>
            </label>
            <label className="admin-field">
              <span className="admin-label">Password</span>
              <span className="password-field sec-input-wrap">
                <LockKeyhole size={15} aria-hidden="true" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                  autoFocus
                />
                <button
                  type="button"
                  className="password-field__toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                </button>
              </span>
            </label>
            {error && (
              <p className="admin-error" role="alert">
                <AlertTriangle size={14} aria-hidden="true" /> {error}
                {attemptsLeft !== null && <span>（还剩 {attemptsLeft} 次）</span>}
              </p>
            )}
            {notice && <p className="sec-note">{notice}</p>}
            <button type="submit" className="admin-submit" disabled={busy || success}>
              <KeyRound size={15} aria-hidden="true" />
              {busy ? '验证中…' : '登录后台'}
            </button>
          </form>
          <p className="login-owner-note">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>受批准设备每次登录前都会请求摄像头授权，并发送登录成功/失败通知邮件。</span>
          </p>
        </div>
      );
    }

    if (stage === 'recovery-code') {
      return (
        <div className="sec-panel">
          <span className="eyebrow eyebrow--small">恢复入口 / 受控通道</span>
          <h2>输入恢复码。</h2>
          <p className="login-panel__intro">
            恢复入口已通过邮件审批。这里不限制三次，但每次尝试（无论对错）都会记录并发送邮件通知。
          </p>
          <form className="login-form sec-form" onSubmit={submitRecovery}>
            <label className="admin-field">
              <span className="admin-label">Recovery code</span>
              <span className="sec-input-wrap">
                <KeyRound size={15} aria-hidden="true" />
                <input
                  className="admin-input"
                  type="password"
                  value={recoveryCode}
                  onChange={(event) => setRecoveryCode(event.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="KR-RECOVERY-…"
                  required
                  autoFocus
                />
              </span>
            </label>
            {error && (
              <p className="admin-error" role="alert">
                <AlertTriangle size={14} aria-hidden="true" /> {error}
              </p>
            )}
            {notice && <p className="sec-note">{notice}</p>}
            <button type="submit" className="admin-submit" disabled={busy}>
              <KeyRound size={15} aria-hidden="true" />
              {busy ? '记录并验证中…' : '验证恢复码'}
            </button>
          </form>
          <p className="login-owner-note">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>这是公开文档化的受控恢复通道，不是隐藏万能后门；每次访问都需要邮件审批。</span>
          </p>
        </div>
      );
    }

    if (stage === 'decoy') {
      return (
        <div className="sec-panel">
          <span className="eyebrow eyebrow--small">演示模式 / 诱饵注册页</span>
          <h2>注册新账号。</h2>
          <p className="login-panel__intro">
            安全演示：本页面仅用于展示“输错 3 次后跳转到假注册页”的流程，<strong>不会上传或保存</strong>
            你填写的用户名、密码、手机号、邮箱；后端只记录“打开过/提交过”的元数据。
          </p>
          {decoyDone ? (
            <div className="sec-success-box">
              <Check size={16} aria-hidden="true" /> 演示提交已记录（没有收集任何真实注册信息）。
            </div>
          ) : (
            <form className="login-form sec-form sec-form--decoy" onSubmit={submitDecoy}>
              <label className="admin-field">
                <span className="admin-label">Username</span>
                <input className="admin-input" value={decoy.username} onChange={(e) => setDecoy({ ...decoy, username: e.target.value })} autoComplete="off" />
              </label>
              <label className="admin-field">
                <span className="admin-label">Password</span>
                <input className="admin-input" type="password" value={decoy.password} onChange={(e) => setDecoy({ ...decoy, password: e.target.value })} autoComplete="off" />
              </label>
              <label className="admin-field">
                <span className="admin-label">Phone</span>
                <input className="admin-input" value={decoy.phone} onChange={(e) => setDecoy({ ...decoy, phone: e.target.value })} autoComplete="off" />
              </label>
              <label className="admin-field">
                <span className="admin-label">Email</span>
                <input className="admin-input" type="email" value={decoy.email} onChange={(e) => setDecoy({ ...decoy, email: e.target.value })} autoComplete="off" />
              </label>
              <button type="submit" className="admin-submit" disabled={busy}>
                <UserRound size={15} aria-hidden="true" /> {busy ? '演示记录中…' : '注册（演示）'}
              </button>
            </form>
          )}
          <button
            type="button"
            className="login-setup-link"
            onClick={() => {
              setError(null);
              setNotice(null);
              setDecoyDone(false);
              setStage('login');
            }}
          >
            返回登录
          </button>
        </div>
      );
    }

    if (stage === 'legacy') {
      return (
        <div className="sec-panel">
          <span className="eyebrow eyebrow--small">备用入口 / Worker 未配置</span>
          <h2>安全后端尚未接通。</h2>
          <p className="login-panel__intro">
            {notice || '安全后端 Worker 尚未配置。'} 你仍然可以用已保存的 GitHub Token 登录并管理内容；部署
            Worker 后再启用邮件白名单、摄像头授权演示和诱饵流程。
          </p>
          <form className="login-form sec-form" onSubmit={legacyLogin}>
            <label className="admin-field">
              <span className="admin-label">GitHub token（仅保存在本浏览器）</span>
              <span className="sec-input-wrap">
                <GithubIcon size={15} />
                <input
                  className="admin-input"
                  type="password"
                  value={legacyToken}
                  onChange={(event) => setLegacyToken(event.target.value)}
                  placeholder="github_pat_…"
                  autoComplete="off"
                  spellCheck={false}
                  required
                />
              </span>
            </label>
            {error && (
              <p className="admin-error" role="alert">
                <AlertTriangle size={14} aria-hidden="true" /> {error}
              </p>
            )}
            <button type="submit" className="admin-submit" disabled={busy || success}>
              <GithubIcon size={15} /> {busy ? '校验中…' : '使用 Token 进入后台'}
            </button>
          </form>
          <button type="button" className="login-setup-link" onClick={() => void bootstrapAdmin()} disabled={busy}>
            重新检查安全后端
          </button>
        </div>
      );
    }

    if (stage === 'error') {
      return (
        <div className="sec-panel">
          <span className="eyebrow eyebrow--small">安全演示 / 连接失败</span>
          <h2>安全后端没有响应。</h2>
          <p className="login-panel__intro">{error || '请稍后重试。'}</p>
          <div className="sec-actions">
            <button type="button" className="admin-submit login-oauth__btn" onClick={() => void bootstrapAdmin()} disabled={busy}>
              <RefreshCw size={15} /> 重试
            </button>
            <button type="button" className="admin-btn admin-btn--ghost" onClick={() => setStage('legacy')}>
              使用备用 GitHub Token
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="admin-login">
      <div className="admin-login__visual">
        <div className="login-visual__grid" aria-hidden="true" />
        <div className="login-visual__glow" aria-hidden="true" />
        <div className="login-visual__top">
          <span className="mono">KEENRAN STUDIO / PRIVATE</span>
          <span className="mono">SAFE SECURITY DEMO</span>
        </div>
        <div className="login-visual__center">
          <div className="login-orbit" aria-hidden="true">
            <span className="login-orbit__ring login-orbit__ring--one" />
            <span className="login-orbit__ring login-orbit__ring--two" />
            <span className="login-orbit__dot" />
            <BrandMark className="login-orbit__mark" />
          </div>
          <h1>
            Safe
            <br />
            entry<span>.</span>
          </h1>
          <p>
            白名单邮件审批、明确授权的摄像头拍照演示、登录失败告警、诱饵注册演示和受控恢复通道。
          </p>
        </div>
        <div className="login-visual__bottom">
          <span className="mono">CONSENT FIRST / AUDITED &amp; FAIR</span>
          <span className="login-visual__spark">
            <Sparkles size={16} aria-hidden="true" />
            <span className="mono">SECURITY / 02</span>
          </span>
        </div>
      </div>

      <div className="admin-login__panel">
        <div className="login-panel__top">
          <a href="/" className="login-back">
            <ArrowLeft size={14} aria-hidden="true" /> Back to the site
          </a>
          <ThemeToggle />
        </div>
        <div className="login-panel__body">{renderPanel()}</div>
        <div className="login-panel__footer mono">
          <span>KEENRAN.OS / STUDIO</span>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </div>
    </div>
  );
}
