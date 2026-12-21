import type { PostIndex } from '@/types';
import { normalizePostsData } from '@/lib/posts';
import { backendBase, getPostsData } from '@/lib/backend';
import { base64FromBytes, base64ToUtf8, utf8ToBase64 } from '@/lib/utils';
import { getDeviceId, getSecuritySession } from '@/admin/security';

export const WORKER_SESSION_TOKEN = '__worker_security_session__';

export const REPO_OWNER = 'keenranlee';
/** Public site repo — only used for binary uploads that Pages serves. */
export const REPO_NAME = 'keenranlee.github.io';
/** Private data repo — posts.json, site.json, guestbook, leaderboards, secrets. */
export const DATA_REPO_NAME = 'site-data';
export const REPO_BRANCH = 'main';
export const POSTS_PATH = 'posts.json';
const API = 'https://api.github.com';
const TOKEN_LOCAL = 'keenran-gh-token-v1';
const TOKEN_SESSION = 'keenran-gh-token-session-v1';

export interface RemotePosts {
  index: PostIndex;
  sha?: string;
  htmlUrl?: string;
}

export interface PublishResult {
  commitUrl?: string;
  contentUrl?: string;
}

export interface TokenInfo {
  login: string;
  name: string | null;
  scopes: string[];
}

export class GitHubError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
  }
}

export function getToken(): string | null {
  if (getSecuritySession()) return WORKER_SESSION_TOKEN;
  try {
    return sessionStorage.getItem(TOKEN_SESSION) ?? localStorage.getItem(TOKEN_LOCAL);
  } catch {
    return null;
  }
}

export function tokenStorageKind(): 'session' | 'local' | null {
  if (getSecuritySession()) return 'session';
  try {
    if (sessionStorage.getItem(TOKEN_SESSION)) return 'session';
    if (localStorage.getItem(TOKEN_LOCAL)) return 'local';
    return null;
  } catch {
    return null;
  }
}

export function saveToken(token: string, remember: boolean) {
  const clean = token.trim();
  if (!clean) throw new Error('Token is empty.');
  try {
    clearToken();
    if (remember) localStorage.setItem(TOKEN_LOCAL, clean);
    else sessionStorage.setItem(TOKEN_SESSION, clean);
  } catch {
    throw new Error('Could not save the token in this browser.');
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_LOCAL);
    sessionStorage.removeItem(TOKEN_SESSION);
  } catch {
    // ignore
  }
}

export function maskToken(token: string | null) {
  if (!token) return 'No token saved';
  if (token.length < 12) return '••••••';
  return `${token.slice(0, 7)}…${token.slice(-4)}`;
}

async function readError(response: Response) {
  try {
    const data = (await response.json()) as { message?: string };
    return data.message || response.statusText;
  } catch {
    return response.statusText;
  }
}

async function api<T>(
  path: string,
  options: RequestInit = {},
  token: string | null = getToken(),
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/vnd.github+json');
  headers.set('X-GitHub-Api-Version', '2022-11-28');
  const useWorker = token === WORKER_SESSION_TOKEN || (!token && Boolean(getSecuritySession()));
  let response: Response;
  if (useWorker) {
    const base = await backendBase();
    if (!base) throw new GitHubError('安全后端 Worker 尚未配置，无法代理 GitHub。', 503);
    headers.set('X-Security-Token', getSecuritySession());
    headers.set('X-Device-Id', getDeviceId());
    response = await fetch(`${base}/admin/github${path}`, {
      ...options,
      headers,
      credentials: 'include',
      cache: 'no-store',
    });
  } else {
    if (token) headers.set('Authorization', `Bearer ${token}`);
    response = await fetch(`${API}${path}`, { ...options, headers });
  }
  if (!response.ok) {
    throw new GitHubError(await readError(response), response.status);
  }
  return (await response.json()) as T;
}

export async function verifyToken(token: string): Promise<TokenInfo> {
  const headers = new Headers({
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
  });
  const response = await fetch(`${API}/user`, { headers });
  if (!response.ok) throw new GitHubError(await readError(response), response.status);
  const data = (await response.json()) as { login: string; name: string | null };
  const scopes = (response.headers.get('X-OAuth-Scopes') ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (data.login.toLowerCase() !== REPO_OWNER) {
    throw new GitHubError(`Token belongs to ${data.login}, not ${REPO_OWNER}.`, 403);
  }
  return { login: data.login, name: data.name, scopes };
}

interface ContentsResponse {
  content: string;
  sha: string;
  html_url?: string;
}

export async function loadRemotePosts(): Promise<RemotePosts> {
  try {
    const data = await api<ContentsResponse>(
      `/repos/${REPO_OWNER}/${DATA_REPO_NAME}/contents/${POSTS_PATH}?ref=${REPO_BRANCH}`,
    );
    const parsed = normalizePostsData(JSON.parse(base64ToUtf8(data.content)));
    if (!parsed) throw new GitHubError('The remote posts.json is not valid.');
    return { index: parsed, sha: data.sha, htmlUrl: data.html_url };
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) {
      return {
        index: { version: 1, updatedAt: new Date().toISOString(), posts: [] },
      };
    }
    throw error;
  }
}

interface PutResponse {
  content?: { html_url?: string; download_url?: string };
  commit?: { html_url?: string };
}

export async function publishPosts(index: PostIndex, message: string): Promise<PublishResult> {
  const token = getToken();
  if (!token) throw new GitHubError('No GitHub token saved.', 401);
  const payload = {
    ...index,
    version: (index.version ?? 1) + 1,
    updatedAt: new Date().toISOString(),
  };
  const body = JSON.stringify(payload, null, 2);
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const current = await loadRemotePosts();
      const response = await api<PutResponse>(
        `/repos/${REPO_OWNER}/${DATA_REPO_NAME}/contents/${POSTS_PATH}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message,
            content: utf8ToBase64(body),
            branch: REPO_BRANCH,
            ...(current.sha ? { sha: current.sha } : {}),
          }),
        },
        token,
      );
      return {
        commitUrl: response.commit?.html_url,
        contentUrl: response.content?.html_url,
      };
    } catch (error) {
      lastError = error;
      if (error instanceof GitHubError && error.status === 409 && attempt === 0) continue;
      throw error;
    }
  }
  throw lastError;
}

const IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

const ASSET_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/plain': 'txt',
  'text/markdown': 'md',
};

export type AssetKind = 'image' | 'video' | 'attachment';

export interface UploadResult {
  path: string;
  url: string;
  commitUrl?: string;
}

function extensionFor(file: File) {
  const fromMime = ASSET_TYPES[file.type];
  if (fromMime) return fromMime;
  const fromName = /\.([a-z0-9]{1,8})$/i.exec(file.name)?.[1]?.toLowerCase();
  return fromName ?? '';
}

export async function uploadAsset(
  file: File,
  slug: string,
  kind: AssetKind = 'attachment',
): Promise<UploadResult> {
  const token = getToken();
  if (!token) throw new GitHubError('No GitHub token saved.', 401);

  const ext = extensionFor(file);
  if (!ext) throw new GitHubError('This file type is not supported yet.', 415);
  if (kind === 'image' && !file.type.startsWith('image/')) {
    throw new GitHubError('That file is not an image.', 415);
  }
  if (kind === 'video' && !file.type.startsWith('video/')) {
    throw new GitHubError('That file is not a video.', 415);
  }
  const max = kind === 'video' ? 20 * 1024 * 1024 : kind === 'image' ? 5 * 1024 * 1024 : 15 * 1024 * 1024;
  if (file.size > max) throw new GitHubError(`Keep this file under ${Math.round(max / 1024 / 1024)} MB.`, 413);

  const base = (slugifyFile(slug) || 'asset').slice(0, 48);
  const stamp = Date.now().toString(36);
  const path = `uploads/${base}-${stamp}.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const response = await api<PutResponse>(
    `/repos/${REPO_OWNER}/${REPO_NAME}/contents/${path}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `assets: add ${path}`,
        content: base64FromBytes(bytes),
        branch: REPO_BRANCH,
      }),
    },
    token,
  );

  return {
    path,
    url: `/${path}`,
    commitUrl: response.commit?.html_url,
  };
}

export async function uploadImage(file: File, slug: string): Promise<UploadResult> {
  return uploadAsset(file, slug, 'image');
}

function slugifyFile(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function loadRemoteTextFile(filePath: string): Promise<{ text: string; sha?: string; htmlUrl?: string }> {
  try {
    const data = await api<ContentsResponse>(
      `/repos/${REPO_OWNER}/${DATA_REPO_NAME}/contents/${filePath}?ref=${REPO_BRANCH}`,
    );
    return { text: base64ToUtf8(data.content), sha: data.sha, htmlUrl: data.html_url };
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) {
      return { text: '' };
    }
    throw error;
  }
}

export async function publishTextFile(filePath: string, text: string, message: string): Promise<PublishResult> {
  const token = getToken();
  if (!token) throw new GitHubError('No GitHub token saved.', 401);
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const current = await loadRemoteTextFile(filePath);
      const response = await api<PutResponse>(
        `/repos/${REPO_OWNER}/${DATA_REPO_NAME}/contents/${filePath}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message,
            content: utf8ToBase64(text),
            branch: REPO_BRANCH,
            ...(current.sha ? { sha: current.sha } : {}),
          }),
        },
        token,
      );
      return {
        commitUrl: response.commit?.html_url,
        contentUrl: response.content?.html_url,
      };
    } catch (error) {
      lastError = error;
      if (error instanceof GitHubError && error.status === 409 && attempt === 0) continue;
      throw error;
    }
  }
  throw lastError;
}

export async function loadRawPosts(): Promise<PostIndex> {
  try {
    const parsed = normalizePostsData(await getPostsData());
    if (parsed) return parsed;
  } catch {
    // Backend not configured yet; try the public fallbacks below.
  }
  const routes = [
    `/posts.json?v=${Date.now()}`,
    `/seed-posts.json`,
    `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}/posts.json?t=${Date.now()}`,
  ];
  for (const route of routes) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(route, { cache: 'no-store', signal: controller.signal });
      if (!response.ok) continue;
      const parsed = normalizePostsData(await response.json());
      if (parsed) return parsed;
    } catch {
      // try the next source
    } finally {
      window.clearTimeout(timer);
    }
  }
  throw new GitHubError('Could not load posts.json from GitHub Pages.');
}
