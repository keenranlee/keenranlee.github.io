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
import { clearToken } from '@/admin/github';
import {
  bootstrapSecurity,
  checkSecuritySession,
  getDeviceId,
  getSecuritySession,
  loginSecurity,
  securityEvent,
  verifyFace,
  type FaceBox,
} from '@/admin/security';
import { BrandMark } from '@/components/BrandMark';
import { ThemeToggle } from '@/components/ThemeToggle';

type Stage = 'checking' | 'pending' | 'camera' | 'login' | 'decoy' | 'error';

interface CaptureResult {
  image: string;
  checking: boolean;
  detected: boolean;
  stored: boolean;
  box?: FaceBox;
  score?: number;
}

interface PendingInfo {
  requestId?: string;
  emailSent?: boolean;
  emailError?: string;
  deviceId: string;
}

function redirectHome() {
  window.location.replace('/');
}

export function Login({ onSuccess }: { onSuccess: () => void }) {
  const params = new URLSearchParams(window.location.search);
  const backupMode = params.get('backup') === '1' || params.get('recovery') === '1';
  const decoyMode = params.get('decoy') === '1';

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
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [capture, setCapture] = useState<CaptureResult | null>(null);
  const [faceToken, setFaceToken] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const startedRef = useRef(false);

  const finish = () => {
    clearToken();
    if (!beginSession()) {
      setError('浏览器阻止了 sessionStorage，请允许后重试。');
      return;
    }
    setSuccess(true);
    window.setTimeout(onSuccess, 300);
  };

  const enterDecoy = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('decoy');
      window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    } catch {
      // ignore
    }
    setPending(null);
    setDecoy({ username: '', password: '', phone: '', email: '' });
    setDecoyDone(false);
    setStage('decoy');
    void securityEvent('decoy_visit').catch(() => undefined);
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
      const data = await bootstrapSecurity('admin', backupMode);
      if (data.status === 'approved') {
        setPending(null);
        setStage(backupMode ? 'login' : 'camera');
      } else if (data.status === 'mismatch') {
        enterDecoy();
      } else if (data.status === 'blocked') {
        redirectHome();
      } else {
        setPending({ requestId: data.requestId, emailSent: data.emailSent, emailError: data.emailError, deviceId: data.deviceId });
        setStage('pending');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : '安全后端检查失败。';
      setError(message);
      setStage('error');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (decoyMode) {
      enterDecoy();
      return;
    }
    const stored = getSecuritySession();
    if (stored) {
      void checkSecuritySession()
        .then((data) => {
          if (data.ok) {
            finish();
            return;
          }
          try {
            sessionStorage.removeItem('keenran-security-session-v1');
          } catch {
            // ignore
          }
          if (data.reason === 'mismatch') {
            window.location.replace(`/admin.html?decoy=1${backupMode ? '&backup=1' : ''}`);
            return;
          }
          if (data.reason === 'blocked') {
            redirectHome();
            return;
          }
          void bootstrapAdmin();
        })
        .catch(() => {
          void bootstrapAdmin();
        });
      return;
    }
    void bootstrapAdmin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const retryBootstrap = () => {
    void bootstrapAdmin();
  };

  const retakePhoto = () => {
    setCapture(null);
    setFaceToken('');
    setError(null);
    setNotice(null);
  };

  const continueAfterFace = () => {
    if (!capture?.detected || !capture.stored || !faceToken) return;
    setStage('login');
    setError(null);
    setNotice(null);
    setCapture(null);
  };

  const captureAndContinue = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    setCapture(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        await securityEvent('camera_unavailable', { note: 'getUserMedia unavailable' }).catch(() => undefined);
        setError('当前浏览器不支持摄像头，无法进行人脸识别。请更换浏览器或开启摄像头权限后重试。');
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
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL('image/jpeg', 0.72);
      stopCamera();
      setCapture({ image, checking: true, detected: false, stored: false });
      const sample = document.createElement('canvas');
      sample.width = 160;
      sample.height = 120;
      const sampleCtx = sample.getContext('2d');
      if (!sampleCtx) throw new Error('Canvas unavailable.');
      sampleCtx.drawImage(canvas, 0, 0, sample.width, sample.height);
      const raw = sampleCtx.getImageData(0, 0, sample.width, sample.height).data;
      let binary = '';
      for (let offset = 0; offset < raw.length; offset += 0x4000) {
        binary += String.fromCharCode(...raw.subarray(offset, offset + 0x4000));
      }
      const pixels = btoa(binary);
      let result;
      try {
        result = await verifyFace({ image, pixels, pixelWidth: sample.width, pixelHeight: sample.height });
      } catch (verifyError) {
        setCapture({ image, checking: false, detected: false, stored: false });
        setError(verifyError instanceof Error ? verifyError.message : '后端人脸识别请求失败，请重新拍照。');
        return;
      }
      if (result.status === 'blocked') {
        setCapture(null);
        redirectHome();
        return;
      }
      if (result.status === 'mismatch') {
        setCapture(null);
        enterDecoy();
        return;
      }
      if (!result.ok) {
        setCapture({ image, checking: false, detected: false, stored: false });
        setError(result.error || '后端人脸识别验证失败，请重新拍照。');
        return;
      }
      const detected = Boolean(result.detected && result.faceToken);
      setFaceToken(detected ? result.faceToken || '' : '');
      setCapture({
        image,
        checking: false,
        detected,
        stored: true,
        box: result.box || undefined,
        score: result.score,
      });
      if (!detected) {
        setError('后端未检测到人脸，请正对摄像头后重新拍照。');
      }
    } catch (err) {
      stopCamera();
      const name = (err as { name?: string })?.name || '';
      const denied = name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
      await securityEvent(denied ? 'camera_denied' : 'camera_unavailable', {
        note: err instanceof Error ? `${name || 'Error'}: ${err.message}`.slice(0, 140) : 'camera failed',
      }).catch(() => undefined);
      setCapture(null);
      if (denied) {
        setError('你拒绝了摄像头授权，无法完成人脸识别。请在浏览器地址栏允许摄像头权限后点击“允许并拍照，进行人脸识别”重试。');
      } else {
        setError('摄像头不可用或拍照失败，无法进行人脸识别。请检查摄像头设备后重试。');
      }
    } finally {
      setBusy(false);
    }
  };

  const submitLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await loginSecurity(username.trim(), password, backupMode, faceToken);
      if (result.ok) {
        setPassword('');
        setFaceToken('');
        finish();
        return;
      }
      if (result.status === 'face_required') {
        setPassword('');
        setFaceToken('');
        setCapture(null);
        setError(result.error || '人脸识别验证缺失或已过期，请重新拍照进行人脸识别。');
        setStage('camera');
        return;
      }
      if (result.status === 'decoy') {
        setPassword('');
        enterDecoy();
        return;
      }
      if (result.status === 'mismatch') {
        setPassword('');
        enterDecoy();
        return;
      }
      if (result.status === 'blocked') {
        setPassword('');
        redirectHome();
        return;
      }
      if (result.status === 'approval_required') {
        setPassword('');
        setNotice('此设备/IP 还未通过白名单审批，正在重新检查审批邮件…');
        await bootstrapAdmin();
        return;
      }
      setPassword('');
      setAttemptsLeft(result.attemptsLeft ?? null);
      setError(result.error || (result.attemptsLeft != null ? `账号或密码错误。还剩 ${result.attemptsLeft} 次机会。` : '账号或密码错误。'));
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败。');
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

  const renderCamera = () => {
    const faceBoxStyle = capture?.box
      ? {
          left: `${(capture.box.x / 320) * 100}%`,
          top: `${(capture.box.y / 240) * 100}%`,
          width: `${(capture.box.width / 320) * 100}%`,
          height: `${(capture.box.height / 240) * 100}%`,
        }
      : undefined;
    return (
      <div className="sec-panel">
        <span className="eyebrow eyebrow--small">人脸识别 / FACE RECOGNITION</span>
        <h2>请允许摄像头并完成人脸识别。</h2>
        <p className="login-panel__intro">
          本页面摄像头用于人脸识别与安全验证。点击下方按钮并允许摄像头后，会拍摄一张
          320×240 照片并发送到后端检测是否出现人脸；照片会保存到私有数据仓库供人工审核（仅管理员查看）。
          拒绝授权、摄像头不可用或后端未检测到人脸都无法进入后台。
        </p>
        {!capture && (
          <>
            <video ref={videoRef} className="sec-video" muted playsInline aria-hidden="true" />
            <div className="sec-actions">
              <button
                type="button"
                className="admin-submit login-oauth__btn"
                onClick={() => void captureAndContinue()}
                disabled={busy || success}
              >
                {busy ? <LoaderCircle size={15} className="spin" /> : <Camera size={16} />}
                {busy ? '正在请求权限/检测人脸…' : '允许并拍照，进行人脸识别'}
              </button>
            </div>
          </>
        )}
        {capture && (
          <div className="sec-face-review">
            <div className="sec-face-frame">
              <img src={capture.image} alt="人脸识别拍摄照片" />
              {capture.detected && capture.box && (
                <div className="sec-face-box" style={faceBoxStyle}>
                  <span>FACE</span>
                </div>
              )}
              {capture.checking && (
                <div className="sec-face-checking">
                  <LoaderCircle size={18} className="spin" />
                  <span>后端正在检测人脸…</span>
                </div>
              )}
            </div>
            {!capture.checking && capture.detected && capture.stored && (
              <div className="sec-actions">
                <button type="button" className="admin-submit login-oauth__btn" onClick={continueAfterFace}>
                  <Check size={15} aria-hidden="true" /> 人脸识别通过，继续登录
                </button>
                <button type="button" className="admin-btn admin-btn--ghost" onClick={retakePhoto}>
                  重新拍照
                </button>
              </div>
            )}
            {!capture.checking && (!capture.detected || !capture.stored) && (
              <div className="sec-actions">
                <button type="button" className="admin-btn admin-btn--ghost" onClick={retakePhoto}>
                  <RefreshCw size={14} aria-hidden="true" /> 重新拍照
                </button>
              </div>
            )}
          </div>
        )}
        {notice && <p className="sec-note">{notice}</p>}
        {error && (
          <p className="admin-error" role="alert">
            <AlertTriangle size={14} aria-hidden="true" /> {error}
          </p>
        )}
      </div>
    );
  };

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
          <h2>{backupMode ? '正在检查白名单…' : '正在检查设备状态…'}</h2>
          <p className="login-panel__intro">
            {backupMode
              ? '备用入口首次访问需要邮件审批一次；已加入白名单的设备/IP 会直接进入登录。'
              : '正常入口使用人脸识别与账号密码，无需邮箱白名单。'}
          </p>
        </div>
      );
    }

    if (stage === 'pending') {
      return (
        <div className="sec-panel">
          <span className="eyebrow eyebrow--small">备用入口 / 白名单审批</span>
          <h2>等待你在邮件里点击“Approve access”。</h2>
          <p className="login-panel__intro">
            备用入口使用邮箱白名单验证，不需要摄像头。这个设备/IP 还没有加入白名单：已向你的邮箱发送审批邮件（30 分钟内有效，仅一次）。点击 Approve access 后该设备/IP 会加入白名单，以后再登录备用入口不用再审批；若点击“Deny &amp; block device”，该设备/IP 会被拉黑。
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
          {error && (
            <p className="admin-error" role="alert">
              <AlertTriangle size={14} aria-hidden="true" /> {error}
            </p>
          )}
        </div>
      );
    }

    if (stage === 'camera') return renderCamera();

    if (stage === 'login') {
      return (
        <div className="sec-panel">
          <span className="eyebrow eyebrow--small">{backupMode ? '备用入口 / 账号密码' : '安全演示 / 账号密码'}</span>
          <h2>输入账号和密码。</h2>
          <p className="login-panel__intro">
            {backupMode
              ? '备用入口不需要摄像头，只通过邮箱白名单 + 账号密码验证；没有三次输错限制，账号密码正确即可进入后台。'
              : '已通过人脸识别。连续输错 3 次密码会永久拉黑并进入诱饵页。密码不会以明文保存或发送。'}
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
            <span>
              {backupMode
                ? '备用入口只验证邮箱白名单与账号密码，不启用摄像头。'
                : '正常入口只验证人脸识别与账号密码，并会发送登录成功/失败通知邮件。'}
            </span>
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
              window.location.href = `${window.location.pathname}${backupMode ? '?backup=1' : ''}`;
            }}
          >
            返回登录
          </button>
        </div>
      );
    }

    if (stage === 'error') {
      return (
        <div className="sec-panel">
          <span className="eyebrow eyebrow--small">安全演示 / 连接失败</span>
          <h2>无法连接安全后端。</h2>
          <p className="login-panel__intro">
            {error || notice || '请稍后重试。'}
          </p>
          <p className="sec-note">
            安全后端地址是 <code>https://keenran-api.pages.dev</code>。请确认浏览器能打开{' '}
            <code>https://keenran-api.pages.dev/health</code> 后重试；正常入口使用人脸识别 + 账号密码，备用入口使用邮箱白名单 + 账号密码，没有备用 Token 入口。
          </p>
          <div className="sec-actions">
            <button type="button" className="admin-submit login-oauth__btn" onClick={retryBootstrap} disabled={busy}>
              {busy ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />} 重试
            </button>
            <button type="button" className="admin-btn admin-btn--ghost" onClick={() => { window.location.href = '/'; }}>
              返回首页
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
            正常入口人脸识别、备用入口邮件白名单、登录失败告警、诱饵注册演示和备用入口。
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
