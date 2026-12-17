const DEFAULT_SITE = 'https://keenranlee.github.io';
const DATA_OWNER = 'keenranlee';
const DATA_REPO = 'site-data';
const DATA_BRANCH = 'main';
const DATA_API = `https://api.github.com/repos/${DATA_OWNER}/${DATA_REPO}/contents`;

function cleanSite(value) {
  return (value || DEFAULT_SITE).replace(/\/+$/, '');
}

function cookie(name, value, maxAge = 600) {
  return `${name}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

function redirect(location, extraHeaders = {}) {
  return new Response(null, { status: 302, headers: { Location: location, ...extraHeaders } });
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
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data, request, status = 200, extra = {}) {
  return Response.json(data, { status, headers: { ...corsHeaders(request), ...extra } });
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

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToText(value) {
  const binary = atob(value.replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function textToBase64(text) {
  return bytesToBase64(new TextEncoder().encode(text));
}

async function githubFetch(env, path, init = {}) {
  const token = env.DATA_GITHUB_TOKEN;
  if (!token) throw new Error('DATA_GITHUB_TOKEN is not configured on the Worker.');
  const response = await fetch(`${DATA_API}/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'keenranlee-data-worker',
      ...(init.headers ?? {}),
    },
  });
  return response;
}

async function readDataFile(env, file) {
  const response = await githubFetch(env, `${file}?ref=${DATA_BRANCH}`);
  if (response.status === 404) return { data: null, sha: null };
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message || `GitHub read ${file} failed (${response.status}).`);
  }
  const payload = await response.json();
  const text = base64ToText(payload.content || '');
  return { data: JSON.parse(text), sha: payload.sha };
}

async function putDataFile(env, file, data, sha, message) {
  const body = {
    message,
    content: textToBase64(`${JSON.stringify(data, null, 2)}\n`),
    branch: DATA_BRANCH,
    ...(sha ? { sha } : {}),
  };
  return githubFetch(env, file, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function mutateDataFile(env, file, fallback, mutate, message) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await readDataFile(env, file);
    const base = current.data ?? fallback();
    const next = mutate(base);
    // Nothing changed (for example a repeat visitor IP) — skip the commit.
    if (current.data && JSON.stringify(next) === JSON.stringify(base)) return next;
    const response = await putDataFile(env, file, next, current.sha, message);
    if (response.ok) return next;
    if (response.status === 409 || response.status === 422) continue;
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message || `GitHub write ${file} failed (${response.status}).`);
  }
  throw new Error('The data file is busy. Try again.');
}

let secretsCache = { value: null, at: 0 };

async function getSecrets(env) {
  if (secretsCache.value && Date.now() - secretsCache.at < 30_000) return secretsCache.value;
  const { data } = await readDataFile(env, 'secrets.json');
  secretsCache = { value: data ?? {}, at: Date.now() };
  return secretsCache.value;
}

const QQ_RE = /^\d{5,12}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/i;
const GAMES = new Set(['minesweeper', 'flappy', 'game2048', 'watermelon', 'planewar', 'jump', 'aim', 'tetris']);
const GAME_TITLES = {
  minesweeper: 'Minesweeper',
  flappy: 'Flying Bird',
  game2048: '2048',
  watermelon: 'Watermelon',
  planewar: 'Plane War',
  jump: 'Jump Jump',
  aim: 'Aim Trainer',
  tetris: 'Tetris',
};

function qqAvatar(qq) {
  return `https://q1.qlogo.cn/g?b=sdk&nk=${encodeURIComponent(qq)}&s=640`;
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function notifyEmail(secrets, subject, text) {
  const cfg = secrets.email || {};
  if (!cfg.resendApiKey || !cfg.notifyTo) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.from || 'Keenran Site <onboarding@resend.dev>',
        to: [cfg.notifyTo],
        subject,
        text,
      }),
    });
  } catch {
    // Email notification is best-effort.
  }
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function handleTranslate(request, env) {
  let secrets = {};
  try {
    secrets = await getSecrets(env);
  } catch {
    // fall back to Worker env below
  }
  const cfg = secrets.translation || {};
  const apiKey = cfg.apiKey || env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return json({ error: 'Translation API key is missing in site-data/secrets.json.' }, request, 503);
  }
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text : '';
  const from = body?.from;
  const to = body?.to;
  if (!text.trim() || from === to || !LANG_NAMES[from] || !LANG_NAMES[to]) {
    return json({ error: 'Invalid translation request.' }, request, 400);
  }
  if (text.length > 60000) {
    return json({ error: 'Text is too long for one translation request.' }, request, 413);
  }

  const endpoint = cfg.endpoint || env.DEEPSEEK_ENDPOINT || 'https://api.deepseek.com/chat/completions';
  const model = cfg.model || env.DEEPSEEK_MODEL || 'deepseek-flash';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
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
    return json({ error: message }, request, response.status);
  }
  const content = payload?.choices?.[0]?.message?.content;
  if (!content?.trim()) {
    return json({ error: 'DeepSeek returned an empty response.' }, request, 502);
  }
  return json({ text: stripFence(content) }, request);
}

async function handleData(request, env, url) {
  const path = url.pathname;
  const method = request.method;

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  try {
    if (method === 'GET' && path === '/data/site') {
      const { data } = await readDataFile(env, 'site.json');
      return json(data ?? {}, request, 200, { 'Cache-Control': 'public, max-age=30' });
    }

    if (method === 'GET' && path === '/data/posts') {
      const { data } = await readDataFile(env, 'posts.json');
      return json(data ?? { version: 1, posts: [] }, request, 200, { 'Cache-Control': 'public, max-age=30' });
    }

    if (method === 'GET' && path === '/data/guestbook') {
      const { data } = await readDataFile(env, 'guestbook.json');
      const messages = Array.isArray(data?.messages) ? [...data.messages].reverse() : [];
      return json({ messages }, request, 200, { 'Cache-Control': 'no-store' });
    }

    if (method === 'POST' && path === '/data/guestbook') {
      const body = await request.json().catch(() => null);
      const qq = String(body?.qq ?? '').trim();
      const nickname = String(body?.nickname ?? '').trim().slice(0, 24);
      const message = String(body?.message ?? '').trim().slice(0, 240);
      if (!QQ_RE.test(qq)) return json({ error: 'Enter a valid QQ number.' }, request, 400);
      if (!message) return json({ error: 'Message cannot be empty.' }, request, 400);
      const entry = {
        id: makeId('gb'),
        qq,
        nickname: nickname || undefined,
        avatar: qqAvatar(qq),
        message,
        createdAt: new Date().toISOString(),
      };
      await mutateDataFile(
        env,
        'guestbook.json',
        () => ({ version: 1, updatedAt: new Date().toISOString(), messages: [] }),
        (data) => ({
          ...data,
          updatedAt: new Date().toISOString(),
          messages: [...(Array.isArray(data.messages) ? data.messages : []), entry],
        }),
        'feat(guestbook): new QQ message',
      );
      const secrets = await getSecrets(env).catch(() => ({}));
      await notifyEmail(
        secrets,
        `New guestbook message from QQ ${qq}`,
        `${nickname || qq} (QQ ${qq})\n\n${message}\n\n${entry.createdAt}`,
      );
      return json({ ok: true, message: entry }, request);
    }

    if (method === 'GET' && path === '/data/leaderboards') {
      const { data } = await readDataFile(env, 'leaderboards.json');
      return json({ games: data?.games ?? {} }, request, 200, { 'Cache-Control': 'public, max-age=20' });
    }

    if (method === 'POST' && path === '/data/leaderboard') {
      const body = await request.json().catch(() => null);
      const game = String(body?.game ?? '');
      const qq = String(body?.qq ?? '').trim();
      const nickname = String(body?.nickname ?? '').trim().slice(0, 24);
      const score = Number(body?.score);
      if (!GAMES.has(game)) return json({ error: 'Unknown game.' }, request, 400);
      if (!QQ_RE.test(qq)) return json({ error: 'Enter a valid QQ number.' }, request, 400);
      if (!Number.isFinite(score) || score < 0 || score > 1_000_000_000) {
        return json({ error: 'Invalid score.' }, request, 400);
      }
      const entry = {
        id: makeId('lb'),
        game,
        qq,
        nickname: nickname || undefined,
        avatar: qqAvatar(qq),
        score: Math.round(score),
        extra: body?.extra && typeof body.extra === 'object' ? body.extra : undefined,
        createdAt: new Date().toISOString(),
      };
      await mutateDataFile(
        env,
        'leaderboards.json',
        () => ({ version: 1, updatedAt: new Date().toISOString(), games: {} }),
        (data) => {
          const games = { ...(data.games || {}) };
          const list = Array.isArray(games[game]) ? games[game] : [];
          games[game] = [...list, entry].sort((a, b) => b.score - a.score).slice(0, 100);
          return { ...data, updatedAt: new Date().toISOString(), games };
        },
        `feat(leaderboard): ${game} score`,
      );
      return json({ ok: true, entry }, request);
    }

    if (method === 'POST' && path === '/data/visitor') {
      const body = await request.json().catch(() => null);
      const slug = String(body?.slug ?? '');
      if (!SLUG_RE.test(slug)) return json({ error: 'Invalid post slug.' }, request, 400);
      const ip =
        request.headers.get('CF-Connecting-IP') ||
        (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
        'unknown';
      const secrets = await getSecrets(env).catch(() => ({}));
      const salt = secrets.visitorSalt || 'keenran-visitor';
      const hash = await sha256Hex(`${ip}:${salt}`);
      let count = 0;
      await mutateDataFile(
        env,
        'visitors.json',
        () => ({ version: 1, updatedAt: new Date().toISOString(), posts: {} }),
        (data) => {
          const posts = { ...(data.posts || {}) };
          const current = posts[slug] || { count: 0, hashes: [] };
          const hashes = Array.isArray(current.hashes) ? current.hashes : [];
          if (hashes.includes(hash)) {
            count = current.count || hashes.length;
            return data;
          }
          const nextHashes = [...hashes, hash];
          count = nextHashes.length;
          posts[slug] = { count, hashes: nextHashes };
          return { ...data, updatedAt: new Date().toISOString(), posts };
        },
        `feat(visitors): ${slug}`,
      );
      return json({ count }, request, 200, { 'Cache-Control': 'no-store' });
    }

    if (method === 'GET' && path === '/data/comments') {
      const slug = url.searchParams.get('slug') || '';
      const { data } = await readDataFile(env, 'comments.json');
      const comments = Array.isArray(data?.comments) ? data.comments : [];
      return json({ comments: slug ? comments.filter((item) => item.slug === slug) : comments }, request, 200, {
        'Cache-Control': 'no-store',
      });
    }

    return json({ error: 'Not found.' }, request, 404);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Data backend error.' }, request, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = url.origin;
    const site = cleanSite(env.SITE_URL);

    if (url.pathname.startsWith('/data/')) {
      return handleData(request, env, url);
    }

    if (url.pathname === '/translate') {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders(request) });
      }
      if (request.method !== 'POST') {
        return json({ error: 'Method not allowed.' }, request, 405);
      }
      return handleTranslate(request, env);
    }

    if (url.pathname === '/health') {
      return Response.json({
        ok: Boolean(env.DATA_GITHUB_TOKEN),
        data: Boolean(env.DATA_GITHUB_TOKEN),
        callback: `${origin}/callback`,
      });
    }

    let secrets = {};
    try {
      secrets = await getSecrets(env);
    } catch {
      // OAuth can still fall back to Worker env if the data repo is unavailable.
    }
    const oauth = secrets.oauth || {};
    const clientId = oauth.clientId || env.GITHUB_CLIENT_ID;
    const clientSecret = oauth.clientSecret || env.GITHUB_CLIENT_SECRET;

    if (url.pathname === '/login') {
      if (!clientId || !clientSecret) {
        return redirect(`${site}/admin.html#oauth_error=${encodeURIComponent('GitHub OAuth is not configured in site-data/secrets.json.')}`);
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
        return redirect(`${site}/admin.html#oauth_error=${encodeURIComponent('GitHub OAuth is not configured in site-data/secrets.json.')}`, {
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
