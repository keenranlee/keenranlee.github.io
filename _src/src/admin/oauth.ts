export interface OAuthConfig {
  clientId: string;
  proxyUrl: string;
}

const CLIENT_KEY = 'keenran-oauth-client-id';
const PROXY_KEY = 'keenran-oauth-proxy';

function readLocal(key: string) {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export function saveOAuthConfig(config: OAuthConfig) {
  try {
    localStorage.setItem(CLIENT_KEY, config.clientId.trim());
    localStorage.setItem(PROXY_KEY, config.proxyUrl.trim().replace(/\/+$/, ''));
  } catch {
    throw new Error('This browser blocked local storage.');
  }
}

export function oauthConfigured(config: OAuthConfig | null) {
  return Boolean(config?.clientId && config?.proxyUrl);
}

export async function loadOAuthConfig(): Promise<OAuthConfig> {
  let fileConfig: Partial<OAuthConfig> = {};
  try {
    const response = await fetch(`/oauth.json?v=${Date.now()}`, { cache: 'no-store' });
    if (response.ok) fileConfig = (await response.json()) as Partial<OAuthConfig>;
  } catch {
    // The setup form can still provide a local override.
  }
  return {
    clientId: readLocal(CLIENT_KEY) || String(fileConfig.clientId ?? '').trim(),
    proxyUrl: (readLocal(PROXY_KEY) || String(fileConfig.proxyUrl ?? '').trim()).replace(/\/+$/, ''),
  };
}

export function oauthLoginUrl(config: OAuthConfig) {
  if (!oauthConfigured(config)) throw new Error('GitHub login is not configured yet.');
  return `${config.proxyUrl}/login`;
}

export function readOAuthResult(): { token?: string; error?: string } {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const token = params.get('oauth_token') ?? undefined;
  const error = params.get('oauth_error') ?? undefined;
  if (token || error) {
    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
  }
  return { token, error };
}
