const ALLOWED_ORIGINS = new Set([
  'https://keenranlee.github.io',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
  'http://127.0.0.1:4176',
  'http://127.0.0.1:4178',
]);

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://keenranlee.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
    'Content-Type': 'application/json',
  };
}

export default {
  async fetch(request) {
    const headers = corsHeaders(request);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
    }

    const { pathname } = new URL(request.url);
    const target =
      pathname === '/device/code'
        ? 'https://github.com/login/device/code'
        : pathname === '/device/token'
          ? 'https://github.com/login/oauth/access_token'
          : null;

    if (!target) {
      return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers });
    }

    const body = await request.text();
    const upstream = await fetch(target, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'keenran-studio-oauth',
      },
      body,
    });

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers,
    });
  },
};
