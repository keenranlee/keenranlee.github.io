import { backendBase, type BlogComment } from '@/lib/backend';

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
  faceDetected?: boolean;
  faceScore?: number;
  faceBox?: { x: number; y: number; width: number; height: number } | null;
  purpose?: string;
}

export interface SecurityBlacklistEntry {
  deviceId: string;
  ipHash: string;
  expectedIpHash?: string;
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

export function setDeviceId(id: string) {
  try {
    if (/^[a-zA-Z0-9_-]{8,80}$/.test(id)) localStorage.setItem(DEVICE_KEY, id);
  } catch {
    // ignore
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
    throw new SecurityApiError('无法连接安全后端，请检查网络后重试。', 0, {});
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok && !(options.allowStatus ?? []).includes(response.status)) {
    throw new SecurityApiError(String(data.error || `安全后端返回 ${response.status}`), response.status, data);
  }
  return data as T;
}

export function checkSecuritySession() {
  return securityRequest<{ ok: boolean; deviceId?: string; expiresAt?: number; reason?: string; decoy?: boolean }>(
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

export function whitelistSecurityDevice(targetDeviceId: string) {
  return securityRequest<{ ok: boolean }>('/security/whitelist', { targetDeviceId });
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

export interface ArchiveProfileRow {
  ip: string;
  ipFolder: string;
  ipHash: string;
  deviceIds: string[];
  firstSeen: string;
  lastSeen: string;
  ua: string;
  platform: string;
  timezone: string;
  usernames: string[];
  usernameCount: number;
  photoCount: number;
  whitelisted: boolean;
  pending: boolean;
  blacklisted: boolean;
  canReject: boolean;
}

export interface ArchivePhotoItem {
  name: string;
  dataUrl: string;
}

export function getArchiveList() {
  return securityRequest<{ ok: boolean; generatedAt: string; profiles: ArchiveProfileRow[] }>('/admin/archive/list', {});
}

export function getArchiveDetail(ipFolder: string) {
  return securityRequest<{ ok: boolean; profile: Record<string, unknown>; usernames: string[]; photos: ArchivePhotoItem[] }>(
    '/admin/archive/detail',
    { ipFolder },
  );
}

export function archiveBlockProfile(ipFolder: string) {
  return securityRequest<{ ok: boolean; blocked: number }>('/admin/archive/block', { ipFolder });
}

export function archiveRejectProfile(ipFolder: string) {
  return securityRequest<{ ok: boolean; rejected: number }>('/admin/archive/reject', { ipFolder });
}

export function archiveWhitelistProfile(ipFolder: string) {
  return securityRequest<{ ok: boolean; whitelisted: number }>('/admin/archive/whitelist', { ipFolder });
}

export function adminDeleteGuestbookMessage(id: string) {
  return securityRequest<{ ok: boolean }>('/data/guestbook/delete', { id });
}

export function adminDeleteBlogComment(id: string) {
  return securityRequest<{ ok: boolean }>('/data/comments/delete', { id });
}

export interface AdminMusicPlaylist {
  id: string;
  url: string;
  name: string;
  note: string;
  visible: boolean;
  cover?: string;
  trackCount?: number;
  creator?: string;
}

export interface AdminMusicPlaylistsResult {
  ok: boolean;
  playlists: AdminMusicPlaylist[];
  activePlaylistId: string;
  version?: number;
  updatedAt?: string;
}

export function getAdminMusicPlaylists() {
  return securityRequest<AdminMusicPlaylistsResult>('/admin/music/playlists', { action: 'list' });
}

export function addAdminMusicPlaylist(input: { url: string; name?: string; note?: string }) {
  return securityRequest<AdminMusicPlaylistsResult>('/admin/music/playlists', { action: 'add', ...input });
}

export function updateAdminMusicPlaylist(id: string, patch: { name?: string; note?: string; visible?: boolean }) {
  return securityRequest<AdminMusicPlaylistsResult>('/admin/music/playlists', { action: 'update', id, ...patch });
}

export function deleteAdminMusicPlaylist(id: string) {
  return securityRequest<AdminMusicPlaylistsResult>('/admin/music/playlists', { action: 'delete', id });
}

export function setAdminMusicActivePlaylist(id: string) {
  return securityRequest<AdminMusicPlaylistsResult>('/admin/music/playlists', { action: 'active', id });
}

export interface AdminMailInput {
  fromLocal: string;
  fromName?: string;
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  text: string;
  html?: string;
  replyToId?: string;
}

export interface AdminMailMessage {
  id: string;
  folder: 'inbox' | 'sent' | 'trash';
  from: string;
  fromName?: string;
  fromAddress: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  replyToAddress?: string;
  subject: string;
  snippet: string;
  createdAt: string;
  read: boolean;
  originalFolder?: 'inbox' | 'sent';
  resendId?: string;
  resendEmailId?: string;
  messageId?: string;
  inReplyTo?: string;
  references?: string;
  threadId?: string;
  parentId?: string;
  hasText?: boolean;
  hasHtml?: boolean;
}

export function getAdminMailbox() {
  return securityRequest<{ ok: boolean; messages: AdminMailMessage[] }>('/admin/mail/list', {});
}

export function getAdminMailMessage(id: string, markRead = true) {
  return securityRequest<{ ok: boolean; message: AdminMailMessage; text: string; html: string; marked: boolean }>(
    '/admin/mail/message',
    { id, markRead },
  );
}

export function sendAdminMail(input: AdminMailInput) {
  return securityRequest<{ ok: boolean; message: AdminMailMessage; from: string; to: string[]; sentAt: string }>(
    '/admin/mail/send',
    { ...input } as Record<string, unknown>,
  );
}

export function trashAdminMail(id: string) {
  return securityRequest<{ ok: boolean; message: AdminMailMessage }>('/admin/mail/trash', { id });
}

export function restoreAdminMail(id: string) {
  return securityRequest<{ ok: boolean; message: AdminMailMessage }>('/admin/mail/restore', { id });
}

export function deleteAdminMail(id: string) {
  return securityRequest<{ ok: boolean }>('/admin/mail/delete', { id });
}

export function emptyAdminMailTrash() {
  return securityRequest<{ ok: boolean; deleted: number }>('/admin/mail/empty-trash', {});
}

export interface EdgeTtsVoice {
  ShortName: string;
  Gender: string;
  Locale: string;
  FriendlyName: string;
  VoiceTag?: {
    ContentCategories?: string[];
    VoicePersonalities?: string[];
  };
}

export interface TtsItem {
  id: string;
  text: string;
  voice: string;
  rate: string;
  volume: string;
  pitch: string;
  bytes: number;
  createdAt: string;
  deletedAt?: string;
}

export function getEdgeTtsVoices() {
  return securityRequest<{ ok: boolean; voices: EdgeTtsVoice[] }>('/admin/tts/voices', {});
}

export function getTtsLibrary() {
  return securityRequest<{ ok: boolean; items: TtsItem[] }>('/admin/tts/list', {});
}

export interface TtsSettings {
  version?: number;
  updatedAt?: string;
  voice: string;
}

export function getTtsSettings() {
  return securityRequest<{ ok: boolean; settings: TtsSettings }>('/admin/tts/settings', {});
}

export function saveTtsVoice(voice: string) {
  return securityRequest<{ ok: boolean; settings: TtsSettings }>('/admin/tts/settings', { voice });
}

export function synthesizeEdgeTts(input: {
  text: string;
  voice: string;
  rate?: string;
  volume?: string;
  pitch?: string;
}) {
  return securityRequest<{ ok: boolean; item: TtsItem }>(
    '/admin/tts/synthesize',
    { ...input } as Record<string, unknown>,
  );
}

export async function fetchTtsAudio(id: string): Promise<Blob> {
  const base = await securityBase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'audio/mpeg',
    'X-Device-Id': getDeviceId(),
  };
  const session = getSecuritySession();
  if (session) headers['X-Security-Token'] = session;
  let response: Response;
  try {
    response = await fetch(`${base}/admin/tts/audio`, {
      method: 'POST',
      headers,
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ id, deviceId: getDeviceId(), meta: collectSecurityMeta() }),
    });
  } catch {
    throw new SecurityApiError('无法连接安全后端，请检查网络后重试。', 0, {});
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    throw new SecurityApiError(String(data.error || `读取音频失败 (${response.status})`), response.status, data);
  }
  return response.blob();
}

export function deleteTtsItem(id: string) {
  return securityRequest<{ ok: boolean; item: TtsItem }>('/admin/tts/delete', { id });
}

export function restoreTtsItem(id: string) {
  return securityRequest<{ ok: boolean; item: TtsItem }>('/admin/tts/restore', { id });
}

export function purgeTtsItem(id: string) {
  return securityRequest<{ ok: boolean }>('/admin/tts/purge', { id });
}

export function emptyTtsTrash() {
  return securityRequest<{ ok: boolean; deleted: number }>('/admin/tts/empty-trash', {});
}

export function adminReplyBlogComment(input: { slug: string; message: string; parentId?: string }) {
  return securityRequest<{ ok: boolean; comment: BlogComment }>(
    '/admin/comments/reply',
    { ...input } as Record<string, unknown>,
  );
}
