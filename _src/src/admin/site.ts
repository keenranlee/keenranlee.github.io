import {
  DEFAULT_SITE_CONFIG,
  normalizeSiteConfig,
  type SiteConfig,
} from '@/lib/site-config';
import { getToken, loadRemoteTextFile, publishTextFile } from '@/admin/github';

export async function loadAdminSiteConfig(): Promise<SiteConfig> {
  if (getToken()) {
    try {
      const remote = await loadRemoteTextFile('site.json');
      if (remote.text.trim()) return normalizeSiteConfig(JSON.parse(remote.text));
    } catch {
      // fall through to the public file
    }
  }

  try {
    const response = await fetch(`/site.json?v=${Date.now()}`, { cache: 'no-store' });
    if (response.ok) return normalizeSiteConfig(await response.json());
  } catch {
    // use defaults
  }

  return DEFAULT_SITE_CONFIG;
}

export async function publishAdminSiteConfig(config: SiteConfig): Promise<SiteConfig> {
  if (!getToken()) throw new Error('Connect a GitHub token before publishing site settings.');
  const normalized = normalizeSiteConfig({
    ...config,
    version: (config.version ?? 1) + 1,
    updatedAt: new Date().toISOString(),
  });
  await publishTextFile('site.json', `${JSON.stringify(normalized, null, 2)}\n`, 'site: update channels and music');
  return normalized;
}
