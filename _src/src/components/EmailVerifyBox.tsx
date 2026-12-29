import { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Check, LoaderCircle, Mail, ShieldCheck } from 'lucide-react';
import type { Lang } from '@/types';
import {
  getPublicDeviceId,
  isValidEmailAddress,
  normalizeEmailInput,
  rememberEmailTrustFromServer,
  type StoredEmailTrust,
} from '@/lib/email-verify';
import { sendEmailVerificationCode, verifyEmailVerificationCode } from '@/lib/backend';
import { cx } from '@/lib/utils';
import './EmailVerifyBox.css';

interface EmailVerifyBoxProps {
  lang: Lang;
  email: string;
  onEmailChange: (email: string) => void;
  trust: StoredEmailTrust | null;
  onTrustChange: (trust: StoredEmailTrust | null) => void;
  disabled?: boolean;
  compact?: boolean;
}

const COPY = {
  en: {
    label: 'Security email',
    placeholder: 'you@example.com',
    note: 'First time, or after 7 days without activity, we email a 6-digit code.',
    validUntil: (date: string) => `Verified · valid until ${date}`,
    send: 'Send code',
    sending: 'Sending…',
    resend: (s: number) => `Resend in ${s}s`,
    codePlaceholder: '6-digit code',
    codeAria: 'Email verification code',
    verify: 'Verify email',
    verifying: 'Verifying…',
    sent: (masked: string) => `Code sent to ${masked}. It expires in 10 minutes.`,
    success: 'Email verified. This device will not need another code for 7 days; any activity extends it by 7 days.',
    invalidEmail: 'Enter a valid email address first.',
    invalidCode: 'Enter the 6-digit code from your inbox.',
    sendFailed: 'Could not send the verification code. Try again.',
    verifyFailed: 'Could not verify this code. Try again.',
    expiresLabel: 'Verified',
  },
  yue: {
    label: '安全郵箱',
    placeholder: 'you@example.com',
    note: '第一次用，或者 7 日內完全冇操作，先要收 6 位驗證碼。',
    validUntil: (date: string) => `已驗證 · ${date} 前有效`,
    send: '發送驗證碼',
    sending: '發送緊…',
    resend: (s: number) => `${s} 秒後重發`,
    codePlaceholder: '6 位驗證碼',
    codeAria: '郵箱驗證碼',
    verify: '驗證郵箱',
    verifying: '驗證緊…',
    sent: (masked: string) => `驗證碼已發送到 ${masked}，10 分鐘內有效。`,
    success: '郵箱驗證成功。呢部機 7 日內唔使再收驗證碼；期間有任何操作都會自動續期 7 日。',
    invalidEmail: '請先輸入有效嘅郵箱地址。',
    invalidCode: '請輸入郵箱收到嘅 6 位驗證碼。',
    sendFailed: '驗證碼發送失敗，請再試一次。',
    verifyFailed: '驗證碼驗證失敗，請再試一次。',
    expiresLabel: '已驗證',
  },
  zh: {
    label: '安全邮箱',
    placeholder: 'you@example.com',
    note: '首次使用，或 7 天内没有任何操作，才需要收 6 位验证码。',
    validUntil: (date: string) => `已验证 · ${date} 前有效`,
    send: '发送验证码',
    sending: '发送中…',
    resend: (s: number) => `${s}s 后重发`,
    codePlaceholder: '6 位验证码',
    codeAria: '邮箱验证码',
    verify: '验证邮箱',
    verifying: '验证中…',
    sent: (masked: string) => `验证码已发送至 ${masked}，10 分钟内有效。`,
    success: '邮箱验证成功。这台设备 7 天内无需再次验证；期间有任何操作都会自动续期 7 天。',
    invalidEmail: '请先输入有效的邮箱地址。',
    invalidCode: '请输入邮箱收到的 6 位验证码。',
    sendFailed: '验证码发送失败，请稍后再试。',
    verifyFailed: '验证码验证失败，请稍后再试。',
    expiresLabel: '已验证',
  },
} as const;

function formatTrustDate(timestamp: number, lang: Lang) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const locale = lang === 'en' ? 'en-GB' : lang === 'yue' ? 'zh-HK' : 'zh-CN';
  try {
    return date.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function EmailVerifyBox({
  lang,
  email,
  onEmailChange,
  trust,
  onTrustChange,
  disabled = false,
  compact = false,
}: EmailVerifyBoxProps) {
  const L = COPY[lang] || COPY.en;
  const inputId = useId();
  const codeInputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const normalized = normalizeEmailInput(email);
  const verified = Boolean(
    trust &&
      trust.token &&
      trust.expiresAt > Date.now() &&
      trust.email === normalized,
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (sentTo && sentTo !== normalized) {
      setSentTo('');
      setCode('');
      setCooldown(0);
      setNotice('');
      setError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalized]);

  useEffect(() => {
    if (verified) {
      setSentTo('');
      setCode('');
      setCooldown(0);
      setError('');
    }
  }, [verified]);

  const sendCode = async () => {
    if (sending || verifying) return;
    setError('');
    setNotice('');
    if (!isValidEmailAddress(normalized)) {
      setError(L.invalidEmail);
      return;
    }
    setSending(true);
    try {
      if (normalized !== email) onEmailChange(normalized);
      const result = await sendEmailVerificationCode(normalized, getPublicDeviceId());
      setSentTo(normalized);
      setCooldown(Number(result.cooldown) || 60);
      setCode('');
      setNotice(L.sent(result.emailMasked || normalized));
      window.setTimeout(() => codeInputRef.current?.focus(), 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : L.sendFailed);
    } finally {
      setSending(false);
    }
  };

  const verifyCode = async () => {
    if (verifying || sending) return;
    setError('');
    if (!/^\d{6}$/.test(code.trim())) {
      setError(L.invalidCode);
      return;
    }
    setVerifying(true);
    try {
      const result = await verifyEmailVerificationCode(normalized, code.trim(), getPublicDeviceId());
      const nextTrust = rememberEmailTrustFromServer({
        email: result.email || normalized,
        token: result.token,
        expiresAt: result.expiresAt,
        emailMasked: result.emailMasked,
      });
      onTrustChange(nextTrust);
      setCode('');
      setSentTo('');
      setNotice(L.success);
    } catch (err) {
      setError(err instanceof Error ? err.message : L.verifyFailed);
    } finally {
      setVerifying(false);
    }
  };

  const busy = disabled || sending || verifying;

  return (
    <div className={cx('email-verify', compact && 'email-verify--compact', verified && 'is-verified')}>
      <div className="email-verify__head">
        <label className="email-verify__label" htmlFor={inputId}>
          <Mail size={12} aria-hidden="true" />
          <span>{L.label}</span>
          {verified && trust && (
            <span className="email-verify__pill">
              <ShieldCheck size={11} aria-hidden="true" />
              {L.validUntil(formatTrustDate(trust.expiresAt, lang))}
            </span>
          )}
        </label>
        {!verified && <span className="email-verify__hint">{L.note}</span>}
      </div>

      <div className="email-verify__row">
        <input
          id={inputId}
          className="email-verify__input"
          type="email"
          inputMode="email"
          autoComplete="email"
          spellCheck={false}
          value={email}
          onChange={(event) => {
            onEmailChange(event.target.value);
            if (error) setError('');
            if (notice) setNotice('');
          }}
          placeholder={L.placeholder}
          disabled={busy}
          aria-label={L.label}
        />
        {verified ? (
          <span className="email-verify__ok" aria-hidden="true">
            <Check size={13} />
          </span>
        ) : (
          <button
            type="button"
            className="email-verify__send"
            onClick={() => void sendCode()}
            disabled={busy || cooldown > 0}
          >
            {sending ? <LoaderCircle size={12} className="spin" /> : <Mail size={12} />}
            {cooldown > 0 ? L.resend(cooldown) : sending ? L.sending : L.send}
          </button>
        )}
      </div>

      {!verified && normalized && sentTo === normalized && (
        <div className="email-verify__code-row">
          <input
            ref={codeInputRef}
            className="email-verify__input email-verify__input--code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(event) => {
              setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
              if (error) setError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void verifyCode();
              }
            }}
            placeholder={L.codePlaceholder}
            disabled={busy}
            aria-label={L.codeAria}
          />
          <button
            type="button"
            className="email-verify__verify"
            onClick={() => void verifyCode()}
            disabled={busy}
          >
            {verifying ? <LoaderCircle size={12} className="spin" /> : <ShieldCheck size={12} />}
            {verifying ? L.verifying : L.verify}
          </button>
        </div>
      )}

      {notice && !error && (
        <p className="email-verify__notice" role="status">
          <Check size={11} aria-hidden="true" /> {notice}
        </p>
      )}
      {error && (
        <p className="email-verify__error" role="alert">
          <AlertTriangle size={11} aria-hidden="true" /> {error}
        </p>
      )}
    </div>
  );
}
