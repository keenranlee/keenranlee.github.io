import {
  DEFAULT_SITE_CONFIG,
  normalizeSiteConfig,
  type SiteConfig,
} from '@/lib/site-config';
import { getToken, loadRemoteTextFile, publishTextFile } from '@/admin/github';
import { getSiteConfigData } from '@/lib/backend';

export async function loadAdminSiteConfig(): Promise<SiteConfig> {
  if (getToken()) {
    try {
      const remote = await loadRemoteTextFile('site.json');
      if (remote.text.trim()) return normalizeSiteConfig(JSON.parse(remote.text));
    } catch {
      // fall through to the Worker / public file
    }
  }

  try {
    const data = await getSiteConfigData();
    if (data && Object.keys(data).length) return normalizeSiteConfig(data);
  } catch {
    // Worker not configured yet; fall through
  }

  try {
    const response = await fetch(`/site.json?v=${Date.now()}`, { cache: 'no-store' });
    if (response.ok) return normalizeSiteConfig(await response.json());
  } catch {
    // use defaults
  }

  return DEFAULT_SITE_CONFIG;
}

export async function updateTranslationSecrets(patch: {
  endpoint?: string;
  model?: string;
  apiKey?: string;
  clearKey?: boolean;
}): Promise<void> {
  if (!getToken()) {
    throw new Error('Connect GitHub to save translation settings into keenranlee/site-data.');
  }
  const remote = await loadRemoteTextFile('secrets.json');
  let current: Record<string, unknown> = {};
  try {
    if (remote.text.trim()) current = JSON.parse(remote.text) as Record<string, unknown>;
  } catch {
    throw new Error('site-data/secrets.json is not valid JSON; fix it before saving from here.');
  }
  const prev = (current.translation ?? {}) as Record<string, unknown>;
  const translation: Record<string, unknown> = { ...prev };
  if (typeof patch.endpoint === 'string') translation.endpoint = patch.endpoint.trim();
  if (typeof patch.model === 'string') translation.model = patch.model.trim();
  if (patch.clearKey) translation.apiKey = '';
  else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) {
    translation.apiKey = patch.apiKey.trim();
  }
  const next = {
    ...current,
    updatedAt: new Date().toISOString(),
    translation,
  };
  await publishTextFile(
    'secrets.json',
    `${JSON.stringify(next, null, 2)}\n`,
    'chore(secrets): update translation config',
  );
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
