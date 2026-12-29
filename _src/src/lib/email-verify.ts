const DEVICE_KEY = 'keenran-public-device-v1';
const TRUST_KEY = 'keenran-email-trust-v1';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const EMAIL_TRUST_DAYS = 7;
export const EMAIL_TRUST_TTL_MS = EMAIL_TRUST_DAYS * 24 * 60 * 60 * 1000;

export interface StoredEmailTrust {
  email: string;
  token: string;
  expiresAt: number;
  emailMasked?: string;
}

let memoryDeviceId = '';

function randomId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '');
    }
  } catch {
    // fall through
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function normalizeEmailInput(value: string) {
  return String(value || '').trim().toLowerCase();
}

export function isValidEmailAddress(value: string) {
  const email = normalizeEmailInput(value);
  return Boolean(email && email.length <= 254 && EMAIL_RE.test(email));
}

export function getPublicDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) {
      id = `pub-${randomId()}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    memoryDeviceId = id;
    return id;
  } catch {
    if (!memoryDeviceId) memoryDeviceId = `pub-${randomId()}`;
    return memoryDeviceId;
  }
}

export function loadStoredEmailTrust(): StoredEmailTrust | null {
  try {
    const raw = localStorage.getItem(TRUST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredEmailTrust>;
    const email = normalizeEmailInput(String(parsed?.email || ''));
    const token = String(parsed?.token || '');
    const expiresAt = Number(parsed?.expiresAt || 0);
    if (!email || !token || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      localStorage.removeItem(TRUST_KEY);
      return null;
    }
    return {
      email,
      token,
      expiresAt,
      ...(parsed?.emailMasked ? { emailMasked: String(parsed.emailMasked) } : {}),
    };
  } catch {
    return null;
  }
}

export function saveStoredEmailTrust(trust: StoredEmailTrust) {
  const clean: StoredEmailTrust = {
    email: normalizeEmailInput(trust.email),
    token: String(trust.token || ''),
    expiresAt: Number(trust.expiresAt) || Date.now() + EMAIL_TRUST_TTL_MS,
    ...(trust.emailMasked ? { emailMasked: trust.emailMasked } : {}),
  };
  try {
    localStorage.setItem(TRUST_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage failures
  }
  return clean;
}

export function clearStoredEmailTrust() {
  try {
    localStorage.removeItem(TRUST_KEY);
  } catch {
    // ignore
  }
}

export function isEmailTrustValidFor(trust: StoredEmailTrust | null | undefined, email: string) {
  return Boolean(
    trust &&
      trust.token &&
      trust.expiresAt > Date.now() &&
      trust.email === normalizeEmailInput(email),
  );
}

export function emailAuthFieldsFromTrust(trust: StoredEmailTrust) {
  return {
    email: trust.email,
    emailToken: trust.token,
    deviceId: getPublicDeviceId(),
  };
}

export function rememberEmailTrustFromServer(input: {
  email: string;
  token: string;
  expiresAt: string;
  emailMasked?: string;
}) {
  const expiresAt = Date.parse(input.expiresAt);
  return saveStoredEmailTrust({
    email: input.email,
    token: input.token,
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now() + EMAIL_TRUST_TTL_MS,
    ...(input.emailMasked ? { emailMasked: input.emailMasked } : {}),
  });
}

/** Sliding renewal: any successful comment/reply/guestbook/score action adds 7 days. */
export function extendStoredEmailTrust(email: string, serverExpiresAt?: string) {
  const current = loadStoredEmailTrust();
  if (!current || current.email !== normalizeEmailInput(email)) return null;
  const parsed = serverExpiresAt ? Date.parse(serverExpiresAt) : NaN;
  const nextExpiresAt = Number.isFinite(parsed) && parsed > Date.now() ? parsed : Date.now() + EMAIL_TRUST_TTL_MS;
  return saveStoredEmailTrust({ ...current, expiresAt: nextExpiresAt });
}
