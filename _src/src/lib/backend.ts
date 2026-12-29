import { ADMIN_URL, BLOG_HOST, STUDIO_HOST, isKeenranDomainHost } from '@/lib/domains';

export class BackendOfflineError extends Error {
  constructor(message = 'Backend not connected yet.') {
    super(message);
    this.name = 'BackendOfflineError';
  }
}

export class BackendApiError extends Error {
  status: number;
  code: string;
  data: Record<string, unknown>;
  constructor(message: string, status: number, code = '', data: Record<string, unknown> = {}) {
    super(message);
    this.name = 'BackendApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

/** Reachable public backend; used if oauth.json is stale or points at blocked workers.dev. */
const FALLBACK_BACKEND = 'https://keenran-api.pages.dev';
const ADMIN_BACKED_HOSTS = new Set([STUDIO_HOST, BLOG_HOST, 'admin.keenran.top']);

let basePromise: Promise<string> | null = null;
let cachedBase = '';

async function loadBase(): Promise<string> {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (ADMIN_BACKED_HOSTS.has(host)) {
    cachedBase = ADMIN_URL;
    return cachedBase;
  }
  // New URL-mode custom domains are served by the same Pages Worker, so use
  // their own origin instead of making cross-origin admin-host requests.
  if (isKeenranDomainHost(host)) {
    cachedBase = window.location.origin;
    return cachedBase;
  }
  try {
    const response = await fetch(`/oauth.json?v=${Date.now()}`, { cache: 'no-store' });
    if (response.ok) {
      const data = (await response.json()) as { proxyUrl?: string };
      const url = String(data.proxyUrl ?? '').trim().replace(/\/+$/, '');
      if (url && !/\.workers\.dev$/i.test(new URL(url).hostname)) {
        cachedBase = url;
        return cachedBase;
      }
    }
  } catch {
    // fall through to the reachable Pages backend
  }
  cachedBase = FALLBACK_BACKEND;
  return cachedBase;
}

export function backendBaseSync() {
  return cachedBase;
}

export function backendBase(): Promise<string> {
  if (!basePromise) basePromise = loadBase();
  return basePromise;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const base = await backendBase();
  if (!base) throw new BackendOfflineError();
  const response = await fetch(`${base}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (response.status === 404) throw new BackendOfflineError();
  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: string; code?: string })
    | null;
  if (!response.ok) {
    throw new BackendApiError(
      payload?.error || `Backend returned ${response.status}.`,
      response.status,
      payload?.code || '',
      (payload || {}) as Record<string, unknown>,
    );
  }
  return payload as T;
}

export function apiGet<T>(path: string) {
  return apiRequest<T>(path);
}

export function apiPost<T>(path: string, body: unknown) {
  return apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

export interface GuestbookMessage {
  id: string;
  qq: string;
  nickname?: string;
  avatar?: string;
  message: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  id: string;
  game: string;
  qq: string;
  nickname?: string;
  avatar?: string;
  score: number;
  extra?: Record<string, unknown>;
  createdAt: string;
}

export function qqAvatar(qq: string, size = 640) {
  return `https://q1.qlogo.cn/g?b=sdk&nk=${encodeURIComponent(qq)}&s=${size}`;
}

export function getSiteConfigData() {
  return apiGet<Record<string, unknown>>(`/data/site?t=${Date.now()}`);
}

export function getPostsData() {
  return apiGet<unknown>(`/data/posts?t=${Date.now()}`);
}

export function getGuestbook() {
  return apiGet<{ messages: GuestbookMessage[] }>('/data/guestbook');
}

export interface EmailAuthFields {
  email?: string;
  emailToken?: string;
  deviceId?: string;
}

export interface EmailCodeSendResult {
  ok: true;
  emailMasked: string;
  expiresIn: number;
  cooldown: number;
}

export interface EmailCodeVerifyResult {
  ok: true;
  token: string;
  email: string;
  emailMasked: string;
  verifiedAt: string;
  expiresAt: string;
}

export function sendEmailVerificationCode(email: string, deviceId: string) {
  return apiPost<EmailCodeSendResult>('/data/email/send-code', { email, deviceId });
}

export function verifyEmailVerificationCode(email: string, code: string, deviceId: string) {
  return apiPost<EmailCodeVerifyResult>('/data/email/verify-code', { email, code, deviceId });
}

export function submitGuestbook(input: { qq: string; nickname?: string; message: string } & EmailAuthFields) {
  return apiPost<{ ok: true; message: GuestbookMessage; deleteToken?: string; emailExpiresAt?: string }>(
    '/data/guestbook',
    input,
  );
}

export function deleteGuestbook(id: string, deleteToken = '') {
  return apiPost<{ ok: true }>('/data/guestbook/delete', { id, deleteToken });
}

export function getLeaderboards() {
  return apiGet<{ games: Record<string, LeaderboardEntry[]> }>(`/data/leaderboards?t=${Date.now()}`);
}

export function submitScore(input: {
  game: string;
  qq: string;
  nickname?: string;
  score: number;
  extra?: Record<string, unknown>;
} & EmailAuthFields) {
  return apiPost<{ ok: true; entry: LeaderboardEntry; entries?: LeaderboardEntry[]; emailExpiresAt?: string }>(
    '/data/leaderboard',
    input,
  );
}

export interface BlogComment {
  id: string;
  slug: string;
  qq?: string;
  nickname?: string;
  avatar?: string;
  message: string;
  createdAt: string;
  parentId?: string;
  replyToNickname?: string;
  admin?: boolean;
}

export function getComments(slug: string) {
  return apiGet<{ comments: BlogComment[] }>(`/data/comments?slug=${encodeURIComponent(slug)}`);
}

export function submitComment(input: {
  slug: string;
  qq?: string;
  nickname?: string;
  message: string;
  parentId?: string;
} & EmailAuthFields) {
  return apiPost<{ ok: true; comment: BlogComment; deleteToken?: string; emailExpiresAt?: string }>(
    '/data/comments',
    input,
  );
}

export function deleteBlogComment(id: string, deleteToken = '') {
  return apiPost<{ ok: true }>('/data/comments/delete', { id, deleteToken });
}

export function recordVisitor(slug: string) {
  return apiPost<{ count: number }>('/data/visitor', { slug });
}
