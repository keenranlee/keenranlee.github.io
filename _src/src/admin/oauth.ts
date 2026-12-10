export interface OAuthConfig {
  clientId: string;
  proxyUrl: string;
}

export interface DeviceCode {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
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

async function postProxy<T>(proxyUrl: string, path: string, body: Record<string, string>): Promise<T> {
  const response = await fetch(`${proxyUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: string; error_description?: string })
    | null;
  if (!response.ok || !payload) {
    throw new Error(payload?.error_description || payload?.error || `OAuth proxy returned ${response.status}.`);
  }
  return payload;
}

export async function startDeviceFlow(config: OAuthConfig): Promise<DeviceCode> {
  if (!oauthConfigured(config)) throw new Error('GitHub login is not configured yet.');
  const payload = await postProxy<DeviceCode & { error?: string; error_description?: string }>(
    config.proxyUrl,
    '/device/code',
    {
      client_id: config.clientId,
      scope: 'repo read:user',
    },
  );
  if (!payload.device_code || !payload.user_code) {
    throw new Error(payload.error_description || payload.error || 'GitHub did not return a device code.');
  }
  return payload;
}

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export async function pollDeviceToken(config: OAuthConfig, device: DeviceCode): Promise<string> {
  let interval = Math.max(5, device.interval || 5);
  const deadline = Date.now() + Math.max(30, device.expires_in || 900) * 1000;
  while (Date.now() < deadline) {
    await sleep(interval * 1000);
    const payload = await postProxy<{
      access_token?: string;
      token_type?: string;
      scope?: string;
      error?: string;
      error_description?: string;
      interval?: number;
    }>(config.proxyUrl, '/device/token', {
      client_id: config.clientId,
      device_code: device.device_code,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    if (payload.access_token) return payload.access_token;
    if (payload.error === 'authorization_pending') continue;
    if (payload.error === 'slow_down') {
      interval = Math.max(interval + 5, payload.interval ?? interval + 5);
      continue;
    }
    throw new Error(payload.error_description || payload.error || 'GitHub authorization failed.');
  }
  throw new Error('The GitHub code expired. Start again.');
}
