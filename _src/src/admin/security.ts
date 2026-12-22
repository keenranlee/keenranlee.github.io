import { backendBase } from '@/lib/backend';

const DEVICE_KEY = 'keenran-security-device-v1';
const SESSION_KEY = 'keenran-security-session-v1';

export interface SecurityMeta {
  lang: string;
  timezone: string;
  screen: string;
  platform: string;
  touch: boolean;
  hardware: string;
}

export interface SecurityDevice {
  id: string;
  profileId: string;
  firstSeen: string;
  lastSeen: string;
  ipHashes: string[];
  meta: SecurityMeta & { ua?: string };
  status: string;
  attempts: number;
  lockedUntil: number;
}

export interface SecurityEvent {
  id: string;
  at: string;
  type: string;
  deviceId: string;
  profileId: string;
  ipHash: string;
  ua?: string;
  detail?: string;
}

export interface SecurityPhoto {
  id: string;
  at: string;
  deviceId: string;
  profileId: string;
  ipHash: string;
  image: string;
}

export interface SecurityBlacklistEntry {
  deviceId: string;
  ipHash: string;
  ua?: string;
  blockedAt: string;
  reason?: string;
  approvalId?: string;
}

export interface SecurityOverview {
  ok: boolean;
  generatedAt: string;
  whitelist: Array<{ deviceId: string; ipHash: string; approvedAt: string; approvalId?: string }>;
  blacklist: SecurityBlacklistEntry[];
  approvals: Array<{ id: string; purpose: string; deviceId: string; ipHash: string; ua: string; createdAt: string; expiresAt: string; status: string; decidedAt?: string }>;
  devices: SecurityDevice[];
  profiles: Array<{ id: string; createdAt: string; updatedAt: string; deviceIds: string[]; ipHashes: string[]; uaHashes: string[]; signals?: Record<string, string> }>;
  attempts: Array<{ id: string; at: string; deviceId: string; profileId: string; ipHash: string; username: string; success: boolean; reason: string }>;
  events: SecurityEvent[];
  recovery: Array<{ id: string; at: string; deviceId: string; profileId: string; ipHash: string; success: boolean }>;
  photos: SecurityPhoto[];
  sessions: Array<{ deviceId: string; profileId: string; createdAt: number; expiresAt: number }>;
}

export interface NeteaseAccount {
  nickname: string;
  userId: string;
  avatarUrl: string;
}

export interface NeteaseStatus {
  ok: boolean;
  loggedIn: boolean;
  account?: NeteaseAccount;
  updatedAt?: string;
}

export interface NeteaseQrCreate {
  ok: boolean;
  key?: string;
  url?: string;
  error?: string;
}

export interface NeteaseQrPoll {
  ok: boolean;
  code?: number;
  status?: 'waiting' | 'scanned' | 'expired' | 'error' | 'success';
  loggedIn?: boolean;
  account?: NeteaseAccount;
  updatedAt?: string;
  error?: string;
}

export class SecurityApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown>) {
    super(message);
    this.name = 'SecurityApiError';
    this.status = status;
    this.data = data;
  }
}

export function getDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) {
      id = `dev-${crypto.randomUUID().replace(/-/g, '')}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return `dev-fallback-${Math.random().toString(36).slice(2)}`;
  }
}

export function getSecuritySession() {
  try {
    return sessionStorage.getItem(SESSION_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSecuritySession(token: string) {
  try {
    if (token) sessionStorage.setItem(SESSION_KEY, token);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function clearSecuritySession() {
  saveSecuritySession('');
}

export function collectSecurityMeta(): SecurityMeta {
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { platform?: string } };
  return {
    lang: (nav.languages || [nav.language || '']).filter(Boolean).join(',').slice(0, 60),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    screen: `${window.screen.width}x${window.screen.height}@${window.devicePixelRatio || 1}`,
    platform: nav.userAgentData?.platform || nav.platform || '',
    touch: Boolean(navigator.maxTouchPoints),
    hardware: nav.hardwareConcurrency ? String(nav.hardwareConcurrency) : '',
  };
}

async function securityBase() {
  const base = await backendBase();
  if (!base) {
    throw new SecurityApiError('安全后端 Worker 尚未配置（oauth.json 的 proxyUrl 为空）。', 503, {});
  }
  return base;
}

async function securityRequest<T>(
  path: string,
  body: Record<string, unknown> | undefined,
  options: { allowStatus?: number[]; includeSession?: boolean } = {},
): Promise<T> {
  const base = await securityBase();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  headers['X-Device-Id'] = getDeviceId();
  const session = options.includeSession === false ? '' : getSecuritySession();
  if (session) headers['X-Security-Token'] = session;
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      credentials: 'include',
      cache: 'no-store',
      body: body === undefined ? undefined : JSON.stringify({ ...body, deviceId: getDeviceId(), meta: collectSecurityMeta() }),
    });
  } catch {
    throw new SecurityApiError('无法连接安全后端 Worker，请检查网络或代理（workers.dev 可能被当前网络拦截）。', 0, {});
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok && !(options.allowStatus ?? []).includes(response.status)) {
    throw new SecurityApiError(String(data.error || `安全后端返回 ${response.status}`), response.status, data);
  }
  return data as T;
}

export interface BootstrapSecurityResult {
  status: 'approved' | 'pending' | 'blocked';
  deviceId: string;
  profileId: string;
  visitToken?: string;
  requestId?: string;
  emailSent?: boolean;
  emailError?: string;
  error?: string;
}

export function bootstrapSecurity(purpose: 'admin' | 'recovery' = 'admin') {
  return securityRequest<BootstrapSecurityResult>(
    '/security/bootstrap',
    { purpose },
    { includeSession: false, allowStatus: [403] },
  );
}

export function securityEvent(type: string, extra: Record<string, unknown> = {}) {
  return securityRequest<{ ok: boolean; profileId?: string; emailSent?: boolean; emailError?: string }>(
    '/security/event',
    { type, ...extra },
    { includeSession: false, allowStatus: [403] },
  );
}

export async function loginSecurity(username: string, password: string, visitToken: string) {
  const data = await securityRequest<{
    ok: boolean;
    status: 'ok' | 'wrong' | 'decoy' | 'pending' | 'blocked' | 'approval_required';
    token?: string;
    attempts?: number;
    attemptsLeft?: number;
    lockedUntil?: number;
    error?: string;
    deviceId?: string;
  }>('/security/login', { username, password, visitToken }, { allowStatus: [401, 403], includeSession: false });
  if (data.ok && data.token) saveSecuritySession(data.token);
  return data;
}

export function checkSecuritySession() {
  return securityRequest<{ ok: boolean; deviceId?: string; expiresAt?: number; reason?: string }>(
    '/security/session',
    {},
    { allowStatus: [401] },
  );
}

export function logoutSecurity() {
  return securityRequest<{ ok: boolean }>('/security/logout', {}, { allowStatus: [401] }).catch(() => ({ ok: false }));
}

export function getSecurityOverview() {
  return securityRequest<SecurityOverview>('/security/overview', {});
}

export function unblockSecurityDevice(targetDeviceId: string) {
  return securityRequest<{ ok: boolean }>('/security/unblock', { targetDeviceId });
}

export interface RecoveryRequestResult {
  status: 'pending' | 'blocked';
  deviceId: string;
  profileId?: string;
  requestId?: string;
  emailSent?: boolean;
  emailError?: string;
  error?: string;
}

export function requestRecoveryApproval() {
  return securityRequest<RecoveryRequestResult>(
    '/security/recovery/request',
    {},
    { includeSession: false, allowStatus: [403] },
  );
}

export interface RecoveryStatusResult {
  approved: boolean;
  blocked?: boolean;
  pending?: boolean;
  deviceId: string;
  token?: string;
  profileId?: string;
  expiresIn?: number;
  error?: string;
}

export async function checkRecoveryApproval() {
  const data = await securityRequest<RecoveryStatusResult>(
    '/security/recovery/status',
    {},
    { includeSession: false, allowStatus: [403] },
  );
  if (data.approved && data.token) saveSecuritySession(data.token);
  return data;
}

export function getNeteaseStatus() {
  return securityRequest<NeteaseStatus>('/admin/netease/status', {});
}

export function createNeteaseQr() {
  return securityRequest<NeteaseQrCreate>('/admin/netease/qr/create', {}, { allowStatus: [502] });
}

export function pollNeteaseQr(key: string) {
  return securityRequest<NeteaseQrPoll>('/admin/netease/qr/poll', { key }, { allowStatus: [400, 502] });
}

export function logoutNetease() {
  return securityRequest<{ ok: boolean; loggedIn?: boolean }>('/admin/netease/logout', {});
}
