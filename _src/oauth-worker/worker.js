const DEFAULT_SITE = 'https://keenranlee.github.io';

function cleanSite(value) {
  return (value || DEFAULT_SITE).replace(/\/+$/, '');
}

function cookie(name, value, maxAge = 600) {
  return `${name}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

function redirect(location, extraHeaders = {}) {
  return new Response(null, {
    status: 302,
    headers: { Location: location, ...extraHeaders },
  });
}

function randomState() {
  return crypto.randomUUID().replace(/-/g, '');
}

const ALLOWED_ORIGINS = new Set([
  'https://keenranlee.github.io',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
  'http://127.0.0.1:4176',
  'http://127.0.0.1:4178',
]);

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : 'https://keenranlee.github.io',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const LANG_NAMES = {
  en: 'English',
  yue: 'Cantonese (Hong Kong, written colloquial Traditional Chinese)',
  zh: 'Simplified Chinese (Mandarin)',
};

function stripFence(value) {
  const trimmed = value.trim();
  const match = /^```(?:[a-z]+)?\n([\s\S]*?)\n```$/i.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

async function handleTranslate(request, env) {
  const headers = corsHeaders(request);
  if (!env.DEEPSEEK_API_KEY) {
    return Response.json({ error: 'Translation Worker is missing DEEPSEEK_API_KEY.' }, { status: 503, headers });
  }
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text : '';
  const from = body?.from;
  const to = body?.to;
  if (!text.trim() || from === to || !LANG_NAMES[from] || !LANG_NAMES[to]) {
    return Response.json({ error: 'Invalid translation request.' }, { status: 400, headers });
  }
  if (text.length > 60000) {
    return Response.json({ error: 'Text is too long for one translation request.' }, { status: 413, headers });
  }

  const endpoint = env.DEEPSEEK_ENDPOINT || 'https://api.deepseek.com/chat/completions';
  const model = env.DEEPSEEK_MODEL || 'deepseek-flash';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      stream: false,
      messages: [
        {
          role: 'system',
          content:
            `You are a careful literary translator. Translate from ${LANG_NAMES[from]} to ${LANG_NAMES[to]}. ` +
            'Preserve every Markdown structure: headings, lists, links, image URLs, code fences, inline code, ' +
            'math, HTML tags and frontmatter keys. Translate only natural language. ' +
            'Match the author\'s tone and use natural phrasing, not a word-for-word translation. ' +
            'Do not add notes, explanations or surrounding quotation marks. Return only the translated text.',
        },
        { role: 'user', content: text },
      ],
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message || `DeepSeek returned ${response.status}.`;
    return Response.json({ error: message }, { status: response.status, headers });
  }
  const content = payload?.choices?.[0]?.message?.content;
  if (!content?.trim()) {
    return Response.json({ error: 'DeepSeek returned an empty response.' }, { status: 502, headers });
  }
  return Response.json({ text: stripFence(content) }, { headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = url.origin;
    const site = cleanSite(env.SITE_URL);
    const clientId = env.GITHUB_CLIENT_ID;
    const clientSecret = env.GITHUB_CLIENT_SECRET;

    if (url.pathname === '/translate') {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders(request) });
      }
      if (request.method !== 'POST') {
        return Response.json({ error: 'Method not allowed.' }, { status: 405, headers: corsHeaders(request) });
      }
      return handleTranslate(request, env);
    }

    if (url.pathname === '/health') {
      return Response.json({
        ok: Boolean(clientId && clientSecret),
        translate: Boolean(env.DEEPSEEK_API_KEY),
        callback: `${origin}/callback`,
      });
    }

    if (url.pathname === '/login') {
      if (!clientId || !clientSecret) {
        return redirect(`${site}/admin.html#oauth_error=${encodeURIComponent('GitHub OAuth is not configured on the Worker.')}`);
      }
      const state = randomState();
      const authorize = new URL('https://github.com/login/oauth/authorize');
      authorize.searchParams.set('client_id', clientId);
      authorize.searchParams.set('redirect_uri', `${origin}/callback`);
      authorize.searchParams.set('scope', 'repo read:user');
      authorize.searchParams.set('state', state);
      authorize.searchParams.set('allow_signup', 'false');
      return redirect(authorize.toString(), {
        'Set-Cookie': cookie('oauth_state', state),
        'Cache-Control': 'no-store',
      });
    }

    if (url.pathname === '/callback') {
      const state = url.searchParams.get('state') || '';
      const code = url.searchParams.get('code') || '';
      const error = url.searchParams.get('error');
      const stored = request.headers.get('Cookie')?.match(/(?:^|;\s*)oauth_state=([^;]+)/)?.[1] || '';
      const clear = cookie('oauth_state', '', 0);

      if (error) {
        return redirect(`${site}/admin.html#oauth_error=${encodeURIComponent(error)}`, {
          'Set-Cookie': clear,
          'Cache-Control': 'no-store',
        });
      }
      if (!code || !state || state !== stored) {
        return redirect(`${site}/admin.html#oauth_error=${encodeURIComponent('OAuth state did not match. Start again.')}`, {
          'Set-Cookie': clear,
          'Cache-Control': 'no-store',
        });
      }
      if (!clientId || !clientSecret) {
        return redirect(`${site}/admin.html#oauth_error=${encodeURIComponent('GitHub OAuth is not configured on the Worker.')}`, {
          'Set-Cookie': clear,
          'Cache-Control': 'no-store',
        });
      }

      const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: `${origin}/callback`,
        }),
      });
      const payload = await tokenResponse.json().catch(() => null);
      if (!tokenResponse.ok || !payload?.access_token) {
        const message = payload?.error_description || payload?.error || 'GitHub did not return an access token.';
        return redirect(`${site}/admin.html#oauth_error=${encodeURIComponent(message)}`, {
          'Set-Cookie': clear,
          'Cache-Control': 'no-store',
        });
      }

      return redirect(`${site}/admin.html#oauth_token=${encodeURIComponent(payload.access_token)}`, {
        'Set-Cookie': clear,
        'Cache-Control': 'no-store',
      });
    }

    return new Response('Not found', { status: 404 });
  },
};
