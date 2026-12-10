const USERNAME = 'keenranlee';
const SALT_B64 = 'MDL9a/Oo8jQ/p9GKpbmLPA==';
const HASH_B64 = 'r2MrcKDIBHd248wHEeEyDYoO16OjDym7qn+4vD/tl+U=';
const ITERATIONS = 310_000;
const SESSION_KEY = 'keenran-admin-session-v1';
const ATTEMPTS_KEY = 'keenran-admin-attempts-v1';
const SESSION_MS = 1000 * 60 * 60 * 8;
const LOCK_MS = 1000 * 60;
const MAX_ATTEMPTS = 5;

interface Session {
  expiresAt: number;
  nonce: string;
}

interface AttemptState {
  count: number;
  lockUntil: number;
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readAttempts(): AttemptState {
  try {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    if (!raw) return { count: 0, lockUntil: 0 };
    const parsed = JSON.parse(raw) as AttemptState;
    return {
      count: Number.isFinite(parsed.count) ? parsed.count : 0,
      lockUntil: Number.isFinite(parsed.lockUntil) ? parsed.lockUntil : 0,
    };
  } catch {
    return { count: 0, lockUntil: 0 };
  }
}

function writeAttempts(state: AttemptState) {
  try {
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

async function derive(password: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: base64ToBytes(SALT_B64),
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    key,
    256,
  );
  return bytesToBase64(new Uint8Array(bits));
}

export interface AuthResult {
  ok: boolean;
  message?: string;
  retryAfter?: number;
}

export function beginSession(): boolean {
  const session: Session = {
    expiresAt: Date.now() + SESSION_MS,
    nonce: crypto.randomUUID(),
  };
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export async function verifyCredentials(username: string, password: string): Promise<AuthResult> {
  const attempts = readAttempts();
  const now = Date.now();

  if (attempts.lockUntil > now) {
    return {
      ok: false,
      message: 'Too many attempts. Give it a minute.',
      retryAfter: Math.ceil((attempts.lockUntil - now) / 1000),
    };
  }

  const started = performance.now();
  const usernameOk = username.trim().toLowerCase() === USERNAME;
  let passwordOk = false;

  if (password) {
    const hash = await derive(password);
    passwordOk = constantTimeEqual(hash, HASH_B64);
  }

  const elapsed = performance.now() - started;
  if (elapsed < 450) await new Promise((resolve) => setTimeout(resolve, 450 - elapsed));

  if (usernameOk && passwordOk) {
    writeAttempts({ count: 0, lockUntil: 0 });
    if (!beginSession()) {
      return { ok: false, message: 'Your browser blocked session storage.' };
    }
    return { ok: true };
  }

  const count = attempts.count + 1;
  if (count >= MAX_ATTEMPTS) {
    writeAttempts({ count: 0, lockUntil: Date.now() + LOCK_MS });
    return { ok: false, message: 'Too many attempts. Give it a minute.', retryAfter: 60 };
  }
  writeAttempts({ count, lockUntil: 0 });
  return { ok: false, message: `Invalid credentials. ${MAX_ATTEMPTS - count} attempts left.` };
}

export function hasSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Session;
    if (!parsed?.expiresAt || parsed.expiresAt < Date.now()) {
      sessionStorage.removeItem(SESSION_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function sessionExpiry() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return (JSON.parse(raw) as Session).expiresAt;
  } catch {
    return null;
  }
}

export function endSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
