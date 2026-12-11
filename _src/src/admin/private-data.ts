import { getToken } from '@/admin/github';

const OWNER = 'keenranlee';
const REPO = 'studio-private';
const PATH = 'studio.json';
const API = 'https://api.github.com';

export interface StudioPrivateData {
  version?: number;
  updatedAt?: string;
  translation?: {
    endpoint?: string;
    model?: string;
    key?: string;
  };
  netease?: {
    accountName?: string;
    accountUrl?: string;
    cookie?: string;
    updatedAt?: string;
  };
  [key: string]: unknown;
}

function headers(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function toBase64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string) {
  const binary = atob(value.replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return new TextDecoder().decode(bytes);
}

export function privateRepoName() {
  return `${OWNER}/${REPO}`;
}

export async function loadStudioPrivateData(token = getToken()): Promise<StudioPrivateData | null> {
  if (!token) return null;
  const response = await fetch(`${API}/repos/${OWNER}/${REPO}/contents/${PATH}`, {
    headers: headers(token),
    cache: 'no-store',
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Private data returned ${response.status}.`);
  const payload = (await response.json()) as { content?: string };
  if (!payload.content) return null;
  return JSON.parse(fromBase64(payload.content)) as StudioPrivateData;
}

export async function saveStudioPrivateData(
  data: StudioPrivateData,
  token = getToken(),
): Promise<void> {
  if (!token) throw new Error('Connect GitHub before writing private data.');
  let sha: string | undefined;
  const current = await fetch(`${API}/repos/${OWNER}/${REPO}/contents/${PATH}`, {
    headers: headers(token),
    cache: 'no-store',
  });
  if (current.ok) {
    const payload = (await current.json()) as { sha?: string };
    sha = payload.sha;
  } else if (current.status !== 404) {
    throw new Error(`Could not read private data (${current.status}).`);
  }

  const body = {
    message: 'chore: update studio private data',
    content: toBase64(`${JSON.stringify({ ...data, updatedAt: new Date().toISOString() }, null, 2)}\n`),
    ...(sha ? { sha } : {}),
  };
  const response = await fetch(`${API}/repos/${OWNER}/${REPO}/contents/${PATH}`, {
    method: 'PUT',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(payload?.message || `Could not save private data (${response.status}).`);
  }
}
