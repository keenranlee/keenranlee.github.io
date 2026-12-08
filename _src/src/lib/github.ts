import { useEffect, useState } from 'react';
import type { GitHubProfile, RepoSummary } from '@/types';
import { daysSince } from '@/lib/utils';

const CACHE_KEY = 'keenran-github-cache-v1';
const TTL = 1000 * 60 * 30;

export const FALLBACK_PROFILE: GitHubProfile = {
  login: 'keenranlee',
  name: 'Keenran Lee',
  avatar_url: 'https://github.com/keenranlee.png?size=640',
  html_url: 'https://github.com/keenranlee',
  public_repos: 5,
  followers: 3,
  following: 2,
  created_at: '2024-01-25T16:09:13Z',
};

interface CacheShape {
  at: number;
  profile: GitHubProfile;
  repos: RepoSummary[];
}

async function getJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`GitHub ${response.status}`);
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

function readCache(): CacheShape | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheShape;
    if (!parsed.profile || !Array.isArray(parsed.repos)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(profile: GitHubProfile, repos: RepoSummary[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), profile, repos }));
  } catch {
    // ignore
  }
}

export async function fetchGithub() {
  const cached = readCache();
  if (cached && Date.now() - cached.at < TTL) return cached;

  try {
    const [profile, repos] = await Promise.all([
      getJson<GitHubProfile>('https://api.github.com/users/keenranlee'),
      getJson<RepoSummary[]>(
        'https://api.github.com/users/keenranlee/repos?per_page=100&sort=updated&type=owner',
      ),
    ]);
    writeCache(profile, repos);
    return { at: Date.now(), profile, repos };
  } catch {
    return cached ?? { at: 0, profile: FALLBACK_PROFILE, repos: [] as RepoSummary[] };
  }
}

export interface GithubState {
  profile: GitHubProfile;
  repos: RepoSummary[];
  loading: boolean;
}

export function useGithub(): GithubState {
  const [state, setState] = useState<GithubState>(() => {
    const cached = readCache();
    return {
      profile: cached?.profile ?? FALLBACK_PROFILE,
      repos: cached?.repos ?? [],
      loading: !cached,
    };
  });

  useEffect(() => {
    let cancelled = false;
    fetchGithub().then((data) => {
      if (cancelled) return;
      setState({ profile: data.profile, repos: data.repos, loading: false });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

export function githubAvatar(size = 640) {
  return `https://github.com/keenranlee.png?size=${size}`;
}

export function githubDays(profile: GitHubProfile) {
  return daysSince(profile.created_at);
}
