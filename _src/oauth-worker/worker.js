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
  'https://keenran-api.pages.dev',
  'https://studio.keenran.top',
  'https://www.keenran.top',
  'https://keenran.top',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
  'http://127.0.0.1:4176',
  'http://127.0.0.1:4178',
]);

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : 'https://keenranlee.github.io',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, X-Device-Id, X-Security-Token, Authorization',
    'Access-Control-Allow-Credentials': 'true',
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
  const response = await githubFetch(env, `${file}?ref=${DATA_BRANCH}&t=${Date.now()}`);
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
  for (let attempt = 0; attempt < 7; attempt++) {
    const current = await readDataFile(env, file);
    const base = current.data ?? fallback();
    const before = JSON.stringify(base);
    const next = mutate(base);
    // Nothing changed (for example a repeat visitor IP) — skip the commit.
    // Compare against the snapshot taken before mutate(); callbacks may mutate in place.
    if (current.data && JSON.stringify(next) === before) return next;
    const response = await putDataFile(env, file, next, current.sha, message);
    if (response.ok) return next;
    if (response.status === 409 || response.status === 422) {
      await new Promise((resolve) => setTimeout(resolve, 180 + attempt * 140));
      continue;
    }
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

async function notifyEmail(secrets, subject, text, options = {}) {
  const env = options.env || {};
  const cfg = secrets?.email || {};
  const apiKey = env.RESEND_API_KEY || cfg.resendApiKey || '';
  const toRaw = env.NOTIFY_TO || cfg.notifyTo || 'keenranlee@yeah.net,keenranlee@gmail.com';
  const overrideTo = Array.isArray(options.to)
    ? options.to.map((value) => String(value || '').trim()).filter(Boolean)
    : [];
  const recipients = overrideTo.length
    ? [...new Set(overrideTo)]
    : [...new Set(
        String(toRaw)
          .split(/[,;\s]+/)
          .map((value) => value.trim())
          .filter(Boolean),
      )];
  if (!apiKey || recipients.length === 0) return { ok: false, error: 'Resend API key or notifyTo missing.' };
  try {
    const payload = {
      from: env.RESEND_FROM || cfg.from || 'Keenran Studio <studio@keenran.top>',
      to: recipients,
      subject,
      text,
      ...(options.html ? { html: options.html } : {}),
      ...(options.attachments?.length ? { attachments: options.attachments } : {}),
    };
    const endpoint = env.RESEND_ENDPOINT || cfg.resendEndpoint || 'https://api.resend.com/emails';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      return { ok: false, error: `Resend ${response.status}: ${errorText.slice(0, 300)}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Email failed.' };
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
            'The author\'s name is ??? in Chinese. When translating into English, always render the author\'s name as "Keenran Lee" (never as "Li Jianhong" or any other romanization). ' +
            'When translating into Simplified Chinese or Cantonese, render "Keenran Lee" as "???". ' +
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
  let translated = stripFence(content);
  if (to === 'en') {
    translated = translated
      .replace(/李键宏|李健宏/g, 'Keenran Lee')
      .replace(/\bLi\s+Jianhong\b/gi, 'Keenran Lee')
      .replace(/\bJianhong\s+Li\b/gi, 'Keenran Lee');
  } else if (to === 'zh' || to === 'yue') {
    translated = translated.replace(/\bKeenran\s+Lee\b/gi, '李键宏');
  }
  return json({ text: translated }, request);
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
      const messages = Array.isArray(data?.messages)
        ? [...data.messages].reverse().map(({ ownerHash, ...rest }) => rest)
        : [];
      return json({ messages }, request, 200, { 'Cache-Control': 'no-store' });
    }

    if (method === 'POST' && path === '/data/guestbook') {
      const body = await request.json().catch(() => null);
      const qq = String(body?.qq ?? '').trim();
      const nickname = String(body?.nickname ?? '').trim().slice(0, 24);
      const message = String(body?.message ?? '').trim().slice(0, 240);
      if (!QQ_RE.test(qq)) return json({ error: 'Enter a valid QQ number.' }, request, 400);
      if (!message) return json({ error: 'Message cannot be empty.' }, request, 400);
      const deleteToken = randomToken(16);
      const ownerHash = await sha256Hex(deleteToken);
      const entry = {
        id: makeId('gb'),
        qq,
        nickname: nickname || undefined,
        avatar: qqAvatar(qq),
        message,
        createdAt: new Date().toISOString(),
        ownerHash,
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
      const site = cleanSite(env.SITE_URL);
      await notifyEmail(
        secrets,
        `[Keenran Studio] New guestbook message from QQ ${qq}`,
        `New guestbook message.\nFrom: ${nickname || qq} (QQ ${qq})\nTime: ${entry.createdAt}\n\n${message}\n\nAdmin view: ${site}/admin.html`,
        { env },
      );
      const { ownerHash: _omit, ...publicEntry } = entry;
      return json({ ok: true, message: publicEntry, deleteToken }, request);
    }

    if (method === 'POST' && path === '/data/guestbook/delete') {
      const body = await request.json().catch(() => null);
      const id = String(body?.id ?? '').trim();
      const deleteToken = String(body?.deleteToken ?? '').trim();
      if (!id) return json({ error: 'Missing message id.' }, request, 400);
      let admin = false;
      try {
        const check = await verifySession(env, request, body || {});
        admin = check.ok;
      } catch {
        admin = false;
      }
      const tokenHash = deleteToken ? await sha256Hex(deleteToken) : '';
      let removed = false;
      let denied = false;
      await mutateDataFile(
        env,
        'guestbook.json',
        () => ({ version: 1, updatedAt: new Date().toISOString(), messages: [] }),
        (data) => {
          const list = Array.isArray(data.messages) ? data.messages : [];
          const target = list.find((item) => item && item.id === id);
          if (!target) return data;
          const ownerOk = Boolean(tokenHash && target.ownerHash && timingSafeEqualHex(tokenHash, target.ownerHash));
          if (!admin && !ownerOk) {
            denied = true;
            return data;
          }
          removed = true;
          return { ...data, updatedAt: new Date().toISOString(), messages: list.filter((item) => item && item.id !== id) };
        },
        'feat(guestbook): delete message',
      );
      if (removed) return json({ ok: true }, request);
      if (denied) return json({ error: '只能删除自己的留言。' }, request, 403);
      return json({ error: 'Message not found.' }, request, 404);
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
      const raw = Array.isArray(data?.comments) ? data.comments : [];
      const filtered = slug ? raw.filter((item) => item.slug === slug) : raw;
      const comments = filtered.map(({ ownerHash, ...rest }) => rest);
      return json({ comments }, request, 200, {
        'Cache-Control': 'no-store',
      });
    }

    if (method === 'POST' && path === '/data/comments') {
      const body = await request.json().catch(() => null);
      const slug = String(body?.slug ?? '').trim();
      const qq = String(body?.qq ?? '').trim();
      const nickname = String(body?.nickname ?? '').trim().slice(0, 24);
      const message = String(body?.message ?? '').trim().slice(0, 500);
      const parentId = String(body?.parentId ?? '').trim();
      if (!SLUG_RE.test(slug)) return json({ error: 'Invalid post slug.' }, request, 400);
      if (qq && !QQ_RE.test(qq)) return json({ error: 'Enter a valid QQ number or leave it blank.' }, request, 400);
      if (!message) return json({ error: 'Comment cannot be empty.' }, request, 400);
      const { data: currentData } = await readDataFile(env, 'comments.json');
      const currentComments = Array.isArray(currentData?.comments) ? currentData.comments : [];
      let parent = null;
      if (parentId) {
        parent = currentComments.find((item) => item && item.id === parentId) || null;
        if (!parent || parent.slug !== slug) return json({ error: 'Reply target not found.' }, request, 400);
      }
      const deleteToken = randomToken(16);
      const ownerHash = await sha256Hex(deleteToken);
      const entry = {
        id: makeId('cmt'),
        slug,
        qq: qq || undefined,
        nickname: nickname || undefined,
        avatar: qq ? qqAvatar(qq) : undefined,
        message,
        createdAt: new Date().toISOString(),
        ownerHash,
        ...(parent ? { parentId: parent.id, replyToNickname: parent.nickname || parent.qq || '匿名访客' } : {}),
      };
      await mutateDataFile(
        env,
        'comments.json',
        () => ({ version: 1, updatedAt: new Date().toISOString(), comments: [] }),
        (data) => ({
          ...data,
          updatedAt: new Date().toISOString(),
          comments: [...(Array.isArray(data.comments) ? data.comments : []), entry],
        }),
        parent ? 'feat(comments): new blog reply' : 'feat(comments): new blog comment',
      );
      const secrets = await getSecrets(env).catch(() => ({}));
      const site = cleanSite(env.SITE_URL);
      const postLink = `${site}/blog.html?post=${encodeURIComponent(slug)}&lang=zh`;
      await notifyEmail(
        secrets,
        `[Keenran Studio] ${parent ? 'New blog reply' : 'New blog comment'}: ${slug}`,
        `${parent ? 'New reply' : 'New comment'}\nPost: ${slug}\nFrom: ${nickname || qq || '匿名访客'}${qq ? ` (QQ ${qq})` : ''}${parent ? `\nReply to: ${parent.nickname || parent.qq || '匿名访客'}${parent.qq ? ` (QQ ${parent.qq})` : ''}` : ''}\nTime: ${entry.createdAt}\n\n${message}\n\n${postLink}`,
        { env },
      );
      if (parent && parent.qq && QQ_RE.test(String(parent.qq))) {
        const to = `${parent.qq}@qq.com`;
        const replyHtml = `<p>有人在你的评论下回复了你：</p><p><b>${escapeHtml(nickname || qq || '匿名访客')}</b>${qq ? ` (QQ ${escapeHtml(qq)})` : ''} 回复：</p><blockquote>${escapeHtml(message)}</blockquote><p>你的原评论：${escapeHtml(String(parent.message || '').slice(0, 200))}</p><p><a href="${escapeHtml(postLink)}">点这里去回复</a></p>`;
        const text = `有人在你的评论下回复了你。\n\n回复者：${nickname || qq || '匿名访客'}${qq ? ` (QQ ${qq})` : ''}\n回复内容：${message}\n\n你的原评论：${String(parent.message || '').slice(0, 200)}\n\n去回复：${postLink}`;
        await notifyEmail(secrets, `[Keenran Studio] 有人在博客评论下回复了你`, text, { env, to: [to], html: replyHtml });
      }
      const { ownerHash: _omit, ...publicEntry } = entry;
      return json({ ok: true, comment: publicEntry, deleteToken }, request);
    }

    if (method === 'POST' && path === '/data/comments/delete') {
      const body = await request.json().catch(() => null);
      const id = String(body?.id ?? '').trim();
      const deleteToken = String(body?.deleteToken ?? '').trim();
      if (!id) return json({ error: 'Missing comment id.' }, request, 400);
      let admin = false;
      try {
        const check = await verifySession(env, request, body || {});
        admin = check.ok;
      } catch {
        admin = false;
      }
      const tokenHash = deleteToken ? await sha256Hex(deleteToken) : '';
      let removed = false;
      let denied = false;
      await mutateDataFile(
        env,
        'comments.json',
        () => ({ version: 1, updatedAt: new Date().toISOString(), comments: [] }),
        (data) => {
          const list = Array.isArray(data.comments) ? data.comments : [];
          const target = list.find((item) => item && item.id === id);
          if (!target) return data;
          const ownerOk = Boolean(tokenHash && target.ownerHash && timingSafeEqualHex(tokenHash, target.ownerHash));
          if (!admin && !ownerOk) {
            denied = true;
            return data;
          }
          removed = true;
          return { ...data, updatedAt: new Date().toISOString(), comments: list.filter((item) => item && item.id !== id) };
        },
        'feat(comments): delete comment',
      );
      if (removed) return json({ ok: true }, request);
      if (denied) return json({ error: '只能删除自己的评论。' }, request, 403);
      return json({ error: 'Comment not found.' }, request, 404);
    }

    return json({ error: 'Not found.' }, request, 404);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Data backend error.' }, request, 500);
  }
}

// ---------------------------------------------------------------------------
// Safe admin security demo: allowlist approval, consent camera, login alerts,
// profile linking, recovery route and GitHub admin proxy.
// ---------------------------------------------------------------------------

const ADMIN_USERNAME = 'keenranlee';
const ADMIN_PBKDF2_SALT = '9c45cb4c75a19d29c61c436f8a49754d';
const ADMIN_PBKDF2_ITERATIONS = 120000;
const ADMIN_PBKDF2_HASH = 'ccf56bb949422c926259afa609b40a33359f2088f2693138b5a737588cbb8e7f';
const HMAC_FALLBACK_SECRET = 'keenran-local-hmac-fallback';
const SESSION_MS = 8 * 60 * 60 * 1000;
const FACE_MS = 10 * 60 * 1000;
const APPROVAL_MS = 30 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const MAX_EVENTS = 240;
const MAX_PHOTOS = 20;
const SEC_COOKIE = 'kr_sec_session';

function securityFallback() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    whitelist: [],
    blacklist: [],
    ipMap: {},
    approvals: [],
    devices: {},
    profiles: {},
    attempts: [],
    events: [],
    photos: [],
    recovery: [],
    sessions: {},
  };
}

function normalizeSecurity(raw) {
  const base = securityFallback();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    whitelist: Array.isArray(raw.whitelist) ? raw.whitelist : [],
    blacklist: Array.isArray(raw.blacklist) ? raw.blacklist : [],
    ipMap: raw.ipMap && typeof raw.ipMap === 'object' ? raw.ipMap : {},
    approvals: Array.isArray(raw.approvals) ? raw.approvals : [],
    devices: raw.devices && typeof raw.devices === 'object' ? raw.devices : {},
    profiles: raw.profiles && typeof raw.profiles === 'object' ? raw.profiles : {},
    attempts: Array.isArray(raw.attempts) ? raw.attempts : [],
    events: Array.isArray(raw.events) ? raw.events : [],
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    recovery: Array.isArray(raw.recovery) ? raw.recovery : [],
    sessions: raw.sessions && typeof raw.sessions === 'object' ? raw.sessions : {},
  };
}

async function readSecurity(env) {
  const response = await githubFetch(env, `security.json?ref=${DATA_BRANCH}&t=${Date.now()}`, {
    headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
  });
  if (response.status === 404) return securityFallback();
  if (!response.ok) throw new Error(`security.json read failed (${response.status}).`);
  const payload = await response.json();
  return normalizeSecurity(JSON.parse(base64ToText(payload.content || '')));
}

function mutateSecurity(env, mutate, message = 'chore(security): update audit log') {
  return mutateDataFile(env, 'security.json', securityFallback, mutate, message);
}

function randomToken(bytes = 24) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function cleanDeviceId(value) {
  return String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
}

function cleanText(value, max = 160) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualHex(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifyAdminPassword(password) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(ADMIN_PBKDF2_SALT), iterations: ADMIN_PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return timingSafeEqualHex(bytesToHex(bits), ADMIN_PBKDF2_HASH);
}

function clientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
    'unknown'
  );
}

async function ipHashFor(env, request) {
  let secrets = {};
  try {
    secrets = await getSecrets(env);
  } catch {
    // fallback salt
  }
  const salt = secrets.visitorSalt || env.VISITOR_SALT || 'keenran-visitor';
  return sha256Hex(`${clientIp(request)}:${salt}`);
}

function clientMeta(request, body) {
  const meta = body?.meta && typeof body.meta === 'object' ? body.meta : {};
  return {
    lang: cleanText(meta.lang, 24),
    timezone: cleanText(meta.timezone, 64),
    screen: cleanText(meta.screen, 32),
    platform: cleanText(meta.platform, 80),
    touch: Boolean(meta.touch),
    hardware: cleanText(meta.hardware, 24),
    ua: cleanText(request.headers.get('User-Agent') || meta.ua || '', 300),
  };
}

function clientSignals(meta, uaHash, ipHash) {
  return {
    uaHash,
    ipHash,
    lang: meta.lang,
    timezone: meta.timezone,
    screen: meta.screen,
    platform: meta.platform,
  };
}

function ensureProfile(data, device, signals, uaHash, meta, now) {
  let profile = device.profileId ? data.profiles[device.profileId] : null;
  if (profile) {
    profile.updatedAt = now;
    if (!profile.deviceIds.includes(device.id)) profile.deviceIds.push(device.id);
    if (signals.ipHash && !profile.ipHashes.includes(signals.ipHash)) profile.ipHashes.push(signals.ipHash);
    if (uaHash && !profile.uaHashes.includes(uaHash)) profile.uaHashes.push(uaHash);
    profile.ipHashes = profile.ipHashes.slice(-30);
    profile.uaHashes = profile.uaHashes.slice(-30);
    return profile;
  }
  // Link a brand-new device to an existing profile using metadata similarity.
  let best = null;
  let bestScore = 0;
  for (const candidate of Object.values(data.profiles)) {
    let score = 0;
    if (candidate.ipHashes.includes(signals.ipHash)) score += 2;
    if (candidate.uaHashes.includes(uaHash)) score += 1.5;
    for (const key of ['lang', 'timezone', 'screen', 'platform']) {
      if (signals[key] && candidate.signals?.[key] === signals[key]) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  if (best && bestScore >= 4) {
    best.updatedAt = now;
    if (!best.deviceIds.includes(device.id)) best.deviceIds.push(device.id);
    if (signals.ipHash && !best.ipHashes.includes(signals.ipHash)) best.ipHashes.push(signals.ipHash);
    if (uaHash && !best.uaHashes.includes(uaHash)) best.uaHashes.push(uaHash);
    best.deviceIds = best.deviceIds.slice(-20);
    best.ipHashes = best.ipHashes.slice(-30);
    best.uaHashes = best.uaHashes.slice(-30);
    data.devices[device.id].profileId = best.id;
    device.profileId = best.id;
    return best;
  }
  const profileId = makeId('profile');
  profile = {
    id: profileId,
    createdAt: now,
    updatedAt: now,
    deviceIds: [device.id],
    ipHashes: signals.ipHash ? [signals.ipHash] : [],
    uaHashes: uaHash ? [uaHash] : [],
    signals: {
      lang: meta.lang,
      timezone: meta.timezone,
      screen: meta.screen,
      platform: meta.platform,
    },
  };
  data.profiles[profileId] = profile;
  data.devices[device.id].profileId = profileId;
  device.profileId = profileId;
  return profile;
}

function ensureDevice(data, { deviceId, ipHash, uaHash, meta, now }) {
  data.ipMap = data.ipMap && typeof data.ipMap === 'object' ? data.ipMap : {};
  if (ipHash && !data.ipMap[deviceId]) data.ipMap[deviceId] = ipHash;
  let device = data.devices[deviceId];
  if (!device) {
    device = {
      id: deviceId,
      profileId: '',
      firstSeen: now,
      lastSeen: now,
      ipHashes: [],
      uaHashes: [],
      meta,
      status: 'pending',
      attempts: 0,
      lockedUntil: 0,
    };
    data.devices[deviceId] = device;
  }
  device.lastSeen = now;
  device.meta = meta;
  if (ipHash && !device.ipHashes.includes(ipHash)) device.ipHashes.push(ipHash);
  if (uaHash && !device.uaHashes.includes(uaHash)) device.uaHashes.push(uaHash);
  device.ipHashes = device.ipHashes.slice(-30);
  device.uaHashes = device.uaHashes.slice(-20);
  const signals = clientSignals(meta, uaHash, ipHash);
  const profile = ensureProfile(data, device, signals, uaHash, meta, now);
  return { device, profile };
}

function isWhitelisted(data, deviceId, ipHash) {
  return data.whitelist.some((item) => item.deviceId === deviceId && item.ipHash === ipHash && !item.revokedAt);
}

function isBlacklisted(data, deviceId) {
  return (Array.isArray(data.blacklist) ? data.blacklist : []).some((item) => item && item.deviceId === deviceId);
}

function mappedIpFor(data, deviceId) {
  return data && data.ipMap && typeof data.ipMap === 'object' ? String(data.ipMap[deviceId] || '') : '';
}

function findApprovedUnconsumed(data, purpose, deviceId, ipHash, now) {
  return data.approvals.find(
    (item) =>
      item.purpose === purpose &&
      item.deviceId === deviceId &&
      item.ipHash === ipHash &&
      item.status === 'approved' &&
      !item.consumedAt &&
      Date.parse(item.expiresAt) > now,
  );
}

function findPendingApproval(data, purpose, deviceId, ipHash, now) {
  return data.approvals.find(
    (item) =>
      item.purpose === purpose &&
      item.deviceId === deviceId &&
      item.ipHash === ipHash &&
      item.status === 'pending' &&
      Date.parse(item.expiresAt) > now,
  );
}

function trimSecurity(data) {
  data.events = data.events.slice(-MAX_EVENTS);
  data.attempts = data.attempts.slice(-160);
  data.recovery = data.recovery.slice(-100);
  data.approvals = data.approvals.slice(-80);
  data.photos = data.photos.slice(-MAX_PHOTOS);
  data.whitelist = data.whitelist.slice(-80);
  data.blacklist = (Array.isArray(data.blacklist) ? data.blacklist : []).slice(-80);
  data.ipMap = data.ipMap && typeof data.ipMap === 'object' ? data.ipMap : {};
  const now = Date.now();
  for (const [hash, session] of Object.entries(data.sessions)) {
    if (!session || session.expiresAt < now) delete data.sessions[hash];
  }
  data.updatedAt = new Date().toISOString();
  return data;
}

function pushEvent(data, type, { deviceId, profileId, ipHash, meta, detail } = {}) {
  data.events.push({
    id: makeId('evt'),
    at: new Date().toISOString(),
    type,
    deviceId: deviceId || '',
    profileId: profileId || '',
    ipHash: ipHash || '',
    ua: meta?.ua || '',
    detail: detail || '',
  });
}

function makeApproval({ purpose, deviceId, ipHash, ua, now }) {
  const token = randomToken(24);
  return {
    token,
    approval: {
      id: makeId('apr'),
      purpose,
      deviceId,
      ipHash,
      ua,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + APPROVAL_MS).toISOString(),
      status: 'pending',
    },
  };
}

async function sendSecurityEmail(env, subject, text, options = {}) {
  let secrets = {};
  try {
    secrets = await getSecrets(env);
  } catch {
    // env bindings can still send
  }
  return notifyEmail(secrets, subject, text, { env, ...options });
}

async function securityContext(env, request, body) {
  const now = Date.now();
  const deviceId = cleanDeviceId(body?.deviceId) || `dev-${randomToken(8)}`;
  const ip = cleanText(clientIp(request), 64) || 'unknown';
  const ipHash = await ipHashFor(env, request);
  const meta = clientMeta(request, body);
  const uaHash = await sha256Hex(meta.ua || 'unknown');
  return { now, deviceId, ip, ipHash, meta, uaHash };
}

function b64urlEncode(text) {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(text) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  return atob(padded);
}

async function sessionHmacKey(env) {
  const secret = env.SESSION_SECRET || env.DATA_GITHUB_TOKEN || HMAC_FALLBACK_SECRET;
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`keenran-sec-session:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

async function signSessionPayload(env, payloadText) {
  const key = await sessionHmacKey(env);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadText));
  return b64urlEncode(String.fromCharCode(...new Uint8Array(sig)));
}

async function makeSession(env, { deviceId, ipHash, profileId, now }) {
  const payload = { v: 1, d: deviceId, i: ipHash, p: profileId, c: now, e: now + SESSION_MS, n: randomToken(12) };
  const payloadText = b64urlEncode(JSON.stringify(payload));
  const sig = await signSessionPayload(env, payloadText);
  const token = `${payloadText}.${sig}`;
  const tokenHash = await sha256Hex(token);
  return {
    token,
    tokenHash,
    record: { deviceId, ipHash, profileId, createdAt: now, expiresAt: now + SESSION_MS, lastSeenAt: now },
  };
}

async function makeFaceToken(env, { deviceId, ipHash, now }) {
  const payload = { v: 1, t: 'face', d: deviceId, i: ipHash, c: now, e: now + FACE_MS, n: randomToken(8) };
  const payloadText = b64urlEncode(JSON.stringify(payload));
  const sig = await signSessionPayload(env, payloadText);
  return `${payloadText}.${sig}`;
}

async function verifyFaceToken(env, token, deviceId, ipHash) {
  if (!token || typeof token !== 'string') return { ok: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { ok: false };
  const expected = await signSessionPayload(env, parts[0]);
  if (!timingSafeEqualHex(parts[1], expected)) return { ok: false };
  let payload;
  try {
    payload = JSON.parse(b64urlDecode(parts[0]));
  } catch {
    return { ok: false };
  }
  const now = Date.now();
  if (
    !payload ||
    payload.v !== 1 ||
    payload.t !== 'face' ||
    typeof payload.e !== 'number' ||
    payload.e < now ||
    payload.d !== deviceId ||
    payload.i !== ipHash
  ) {
    return { ok: false };
  }
  return { ok: true, expiresAt: payload.e };
}

function extractSessionToken(request, body) {
  const header = request.headers.get('X-Security-Token') || '';
  if (header.trim()) return header.trim();
  const auth = request.headers.get('Authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  const cookieHeader = request.headers.get('Cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SEC_COOKIE}=([^;]+)`));
  if (match) return decodeURIComponent(match[1]);
  if (typeof body?.sessionToken === 'string') return body.sessionToken;
  return '';
}

async function punishHashIpMismatch(env, { deviceId, ipHash, expectedIpHash, meta, now }) {
  let profileId = '';
  await mutateSecurity(env, (data) => {
    data.ipMap = data.ipMap && typeof data.ipMap === 'object' ? data.ipMap : {};
    if (!data.ipMap[deviceId]) data.ipMap[deviceId] = expectedIpHash || ipHash;
    if (!data.devices[deviceId]) {
      data.devices[deviceId] = {
        id: deviceId,
        profileId: '',
        firstSeen: now,
        lastSeen: now,
        ipHashes: [],
        uaHashes: [],
        meta,
        status: 'blocked',
        attempts: 0,
      };
    }
    const device = data.devices[deviceId];
    profileId = device.profileId || '';
    device.lastSeen = now;
    device.meta = meta || device.meta;
    device.status = 'blocked';
    if (!data.blacklist.some((item) => item && item.deviceId === deviceId)) {
      data.blacklist.push({
        deviceId,
        ipHash,
        expectedIpHash: expectedIpHash || '',
        ua: meta?.ua || '',
        blockedAt: new Date(now).toISOString(),
        reason: 'hash and IP mismatch',
      });
    }
    for (const [hash, sess] of Object.entries(data.sessions || {})) {
      if (sess && sess.deviceId === deviceId) delete data.sessions[hash];
    }
    pushEvent(data, 'hash_ip_mismatch_blacklisted', {
      deviceId,
      profileId,
      ipHash,
      meta,
      detail: `expected=${String(expectedIpHash || '').slice(0, 12)} current=${String(ipHash || '').slice(0, 12)}`,
    });
    return trimSecurity(data);
  }, 'chore(security): blacklist device for hash/IP mismatch');
  await sendSecurityEmail(
    env,
    '[Keenran Studio] Hash/IP mismatch - device permanently blacklisted',
    `A device hash was used with a mismatched IP hash and was permanently blacklisted.\nTime: ${new Date(now).toISOString()}\nDevice: ${deviceId}\nProfile: ${profileId}\nExpected IP hash: ${expectedIpHash || '(none)'}\nCurrent IP hash: ${ipHash}\nUser agent: ${meta?.ua || ''}`,
  );
}

async function verifySession(env, request, body, { recordMismatch = true } = {}) {
  const token = extractSessionToken(request, body);
  if (!token) return { ok: false, reason: 'missing' };
  const parts = token.split('.');
  if (parts.length !== 2) return { ok: false, reason: 'malformed' };
  const [payloadText, signature] = parts;
  const expectedSig = await signSessionPayload(env, payloadText);
  if (!timingSafeEqualHex(signature, expectedSig)) return { ok: false, reason: 'invalid' };
  let payload;
  try {
    payload = JSON.parse(b64urlDecode(payloadText));
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  const now = Date.now();
  const tokenHash = await sha256Hex(token);
  if (!payload || payload.v !== 1 || payload.t === 'face' || typeof payload.e !== 'number' || payload.e < now) {
    return { ok: false, reason: 'expired', tokenHash };
  }
  const session = {
    deviceId: String(payload.d || ''),
    ipHash: String(payload.i || ''),
    profileId: String(payload.p || ''),
    createdAt: Number(payload.c || 0),
    expiresAt: Number(payload.e),
  };
  const ipHash = await ipHashFor(env, request);
  const requestDeviceId = cleanDeviceId(body?.deviceId) || cleanDeviceId(request.headers.get('X-Device-Id'));
  let data;
  try {
    data = await readSecurity(env);
  } catch {
    return { ok: false, reason: 'archive_unavailable' };
  }
  if (isBlacklisted(data, session.deviceId)) return { ok: false, reason: 'blocked' };
  const mappedIp = mappedIpFor(data, session.deviceId);
  const tokenMismatch = session.ipHash !== ipHash || (requestDeviceId && session.deviceId !== requestDeviceId);
  const mapMismatch = Boolean(mappedIp && mappedIp !== ipHash);
  if (tokenMismatch || mapMismatch) {
    if (recordMismatch) {
      try {
        await punishHashIpMismatch(env, {
          deviceId: session.deviceId,
          ipHash,
          expectedIpHash: mappedIp || session.ipHash,
          meta: { ua: cleanText(request.headers.get('User-Agent') || '', 300) },
          now,
        });
      } catch {
        // still reject access if audit write fails
      }
    }
    return { ok: false, reason: 'mismatch' };
  }
  if (!data.sessions || !data.sessions[tokenHash]) return { ok: false, reason: 'revoked' };
  return { ok: true, tokenHash, session, ipHash };
}

function securityCookie(value, maxAge = SESSION_MS / 1000) {
  return `${SEC_COOKIE}=${value}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=${maxAge}`;
}

function htmlPage(title, body) {
  return new Response(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d14;color:#f4f1e7;font-family:system-ui,sans-serif}main{max-width:520px;padding:32px;border:1px solid #2d3345;border-radius:20px;background:#121622;box-shadow:0 20px 60px -30px #000}h1{font-size:24px;margin:0 0 12px}p{color:#aab2c5;line-height:1.6}a{display:inline-block;margin-top:14px;padding:10px 16px;border-radius:999px;background:#b8c7e6;color:#0b0d14;text-decoration:none;font-weight:600}</style></head><body><main><h1>${title}</h1>${body}</main></body></html>`,
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function analyzeFacePixels(pixels, W, H) {
  const PW = W + 1;
  const size = PW * (H + 1);
  const skinI = new Int32Array(size);
  const darkI = new Int32Array(size);
  const lumaI = new Float64Array(size);
  const luma2I = new Float64Array(size);
  for (let y = 0; y < H; y++) {
    let rowSkin = 0;
    let rowDark = 0;
    let rowLuma = 0;
    let rowLuma2 = 0;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const r = pixels[i * 4];
      const g = pixels[i * 4 + 1];
      const b = pixels[i * 4 + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const isSkin =
        l >= 35 && l <= 245 &&
        cr >= 133 && cr <= 180 &&
        cb >= 75 && cb <= 130 &&
        r >= g - 14 && r >= b - 10 &&
        r > 45 &&
        Math.max(r, g, b) - Math.min(r, g, b) > 6;
      const isDark = l < 82;
      rowSkin += isSkin ? 1 : 0;
      rowDark += isDark ? 1 : 0;
      rowLuma += l;
      rowLuma2 += l * l;
      const idx = (y + 1) * PW + (x + 1);
      skinI[idx] = skinI[y * PW + (x + 1)] + rowSkin;
      darkI[idx] = darkI[y * PW + (x + 1)] + rowDark;
      lumaI[idx] = lumaI[y * PW + (x + 1)] + rowLuma;
      luma2I[idx] = luma2I[y * PW + (x + 1)] + rowLuma2;
    }
  }
  const rectSum = (arr, x, y, w, h) => {
    const x0 = Math.max(0, Math.min(W, Math.round(x)));
    const y0 = Math.max(0, Math.min(H, Math.round(y)));
    const x1 = Math.max(0, Math.min(W, Math.round(x + w)));
    const y1 = Math.max(0, Math.min(H, Math.round(y + h)));
    if (x1 <= x0 || y1 <= y0) return 0;
    return arr[y1 * PW + x1] - arr[y0 * PW + x1] - arr[y1 * PW + x0] + arr[y0 * PW + x0];
  };
  const widths = [0.18, 0.24, 0.30, 0.37, 0.45, 0.54].map((r) => Math.round(W * r));
  let best = null;
  for (const bw of widths) {
    const bh = Math.round(bw * 1.22);
    if (bw < 18 || bh < 18 || bw > W * 0.9 || bh > H * 0.95) continue;
    const stepX = Math.max(3, Math.round(bw / 5));
    const stepY = Math.max(3, Math.round(bh / 5));
    for (let y = Math.round(H * 0.04); y + bh <= H * 0.98; y += stepY) {
      for (let x = Math.round(W * 0.05); x + bw <= W * 0.95; x += stepX) {
        const area = bw * bh;
        const skin = rectSum(skinI, x, y, bw, bh) / area;
        if (skin < 0.28 || skin > 0.88) continue;
        const dark = rectSum(darkI, x, y, bw, bh) / area;
        if (dark < 0.012 || dark > 0.38) continue;
        const eyeW = bw * 0.34;
        const eyeH = bh * 0.36;
        const eyeArea = eyeW * eyeH;
        if (eyeArea < 1) continue;
        const sL = rectSum(skinI, x + bw * 0.12, y + bh * 0.2, eyeW, eyeH) / eyeArea;
        const sR = rectSum(skinI, x + bw * 0.54, y + bh * 0.2, eyeW, eyeH) / eyeArea;
        if (sL < 0.22 || sR < 0.22) continue;
        const dL = rectSum(darkI, x + bw * 0.12, y + bh * 0.2, eyeW, eyeH) / eyeArea;
        const dR = rectSum(darkI, x + bw * 0.54, y + bh * 0.2, eyeW, eyeH) / eyeArea;
        if (dL < 0.012 || dR < 0.012 || dL > 0.45 || dR > 0.45) continue;
        if (Math.min(dL, dR) / Math.max(dL, dR) < 0.16) continue;
        const mouthArea = bw * 0.44 * bh * 0.28;
        if (mouthArea < 1) continue;
        const dM = rectSum(darkI, x + bw * 0.28, y + bh * 0.6, bw * 0.44, bh * 0.28) / mouthArea;
        if (dM < 0.006 || dM > 0.5) continue;
        const sM = rectSum(skinI, x + bw * 0.2, y + bh * 0.55, bw * 0.6, bh * 0.35) / (bw * 0.6 * bh * 0.35);
        if (sM < 0.25) continue;
        const sChin = rectSum(skinI, x + bw * 0.25, y + bh * 0.78, bw * 0.5, bh * 0.18) / (bw * 0.5 * bh * 0.18);
        if (sChin < 0.25) continue;
        const mean = rectSum(lumaI, x, y, bw, bh) / area;
        const mean2 = rectSum(luma2I, x, y, bw, bh) / area;
        const std = Math.sqrt(Math.max(0, mean2 - mean * mean));
        if (std < 13 || std > 95) continue;
        let score = 0.25;
        score += Math.min(0.18, Math.min(dL, dR) * 4);
        score += Math.min(0.12, dM * 3);
        score += Math.min(0.12, (std - 13) / 120);
        score += skin >= 0.35 && skin <= 0.75 ? 0.12 : 0.04;
        score += sChin >= 0.45 ? 0.08 : 0.02;
        const cx = (x + bw / 2) / W;
        const cy = (y + bh / 2) / H;
        const centerDist = Math.hypot(cx - 0.5, cy - 0.48);
        score += Math.max(0, 0.12 - centerDist * 0.16);
        if (!best || score > best.score) {
          best = { x, y, bw, bh, score: Math.round(score * 1000) / 1000 };
        }
      }
    }
  }
  if (!best || best.score < 0.52) {
    return { detected: false, score: best ? best.score : 0, box: null };
  }
  return {
    detected: true,
    score: best.score,
    box: { x: best.x, y: best.y, width: best.bw, height: best.bh },
  };
}

function toBase64Utf8(text) {
  return textToBase64(text);
}

function ipFolderName(ip) {
  return String(ip || 'unknown').replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 80) || 'unknown';
}

async function githubGetJsonFile(env, relPath) {
  const encoded = relPath.split('/').map((part) => encodeURIComponent(part)).join('/');
  const response = await githubFetch(env, `${encoded}?ref=${DATA_BRANCH}&t=${Date.now()}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub read ${relPath} failed (${response.status}).`);
  const payload = await response.json();
  const text = base64ToText(payload.content || '');
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { data, text, sha: payload.sha, base64: String(payload.content || '').replace(/\s/g, '') };
}

async function githubPutBase64File(env, relPath, base64, message) {
  const encoded = relPath.split('/').map((part) => encodeURIComponent(part)).join('/');
  for (let attempt = 0; attempt < 4; attempt++) {
    let sha = '';
    const current = await githubFetch(env, `${encoded}?ref=${DATA_BRANCH}&t=${Date.now()}`);
    if (current.ok) {
      const payload = await current.json().catch(() => null);
      sha = payload?.sha || '';
    } else if (current.status !== 404) {
      throw new Error(`GitHub stat ${relPath} failed (${current.status}).`);
    }
    const response = await githubFetch(env, encoded, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, content: base64, branch: DATA_BRANCH, ...(sha ? { sha } : {}) }),
    });
    if (response.ok) return response.json().catch(() => ({}));
    if (response.status === 409 || response.status === 422) {
      await new Promise((resolve) => setTimeout(resolve, 160 + attempt * 160));
      continue;
    }
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message || `GitHub write ${relPath} failed (${response.status}).`);
  }
  throw new Error(`GitHub write ${relPath} is busy.`);
}

async function ensureArchiveProfile(env, { ip, ipHash, deviceId, meta, now }) {
  const ipValue = cleanText(ip, 64) || 'unknown';
  const folder = ipFolderName(ipValue);
  const profilePath = `archive/${folder}/profile.json`;
  const existing = await githubGetJsonFile(env, profilePath);
  const nowIso = new Date(now).toISOString();
  if (!existing || !existing.data || typeof existing.data !== 'object') {
    const profile = {
      version: 1,
      ip: ipValue,
      ipFolder: folder,
      ipHash: ipHash || '',
      deviceIds: deviceId ? [deviceId] : [],
      firstSeen: nowIso,
      lastSeen: nowIso,
      ua: meta?.ua || '',
      platform: meta?.platform || '',
      timezone: meta?.timezone || '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await githubPutBase64File(env, profilePath, toBase64Utf8(`${JSON.stringify(profile, null, 2)}\n`), `archive: create profile ${folder}`);
    const usernamesExisting = await githubGetJsonFile(env, `archive/${folder}/usernames/usernames.json`);
    if (!usernamesExisting) {
      await githubPutBase64File(env, `archive/${folder}/usernames/usernames.json`, toBase64Utf8(`${JSON.stringify({ version: 1, updatedAt: nowIso, usernames: [] }, null, 2)}\n`), `archive: init usernames ${folder}`);
    }
    const photoKeep = await githubGetJsonFile(env, `archive/${folder}/photos/.keep`);
    if (!photoKeep) {
      await githubPutBase64File(env, `archive/${folder}/photos/.keep`, 'Cg==', `archive: init photos ${folder}`);
    }
    return profile;
  }
  const profile = existing.data;
  let changed = false;
  if (!Array.isArray(profile.deviceIds)) {
    profile.deviceIds = [];
    changed = true;
  }
  if (deviceId && !profile.deviceIds.includes(deviceId)) {
    profile.deviceIds.push(deviceId);
    profile.deviceIds = profile.deviceIds.slice(-20);
    changed = true;
  }
  if (ipHash && profile.ipHash !== ipHash) {
    profile.ipHash = ipHash;
    changed = true;
  }
  if (meta?.ua && profile.ua !== meta.ua) {
    profile.ua = meta.ua;
    changed = true;
  }
  if (!profile.firstSeen) {
    profile.firstSeen = nowIso;
    changed = true;
  }
  if (!profile.lastSeen || now - Date.parse(profile.lastSeen) > 30000) {
    profile.lastSeen = nowIso;
    changed = true;
  }
  if (changed) {
    profile.updatedAt = nowIso;
    await githubPutBase64File(env, profilePath, toBase64Utf8(`${JSON.stringify(profile, null, 2)}\n`), `archive: update profile ${folder}`);
  }
  return profile;
}

async function archiveUsername(env, { ip, ipHash, deviceId, meta, username, now }) {
  const name = cleanText(username, 64);
  if (!name) return;
  await ensureArchiveProfile(env, { ip, ipHash, deviceId, meta, now });
  const folder = ipFolderName(ip);
  const path = `archive/${folder}/usernames/usernames.json`;
  const existing = await githubGetJsonFile(env, path);
  const data = existing && existing.data && typeof existing.data === 'object'
    ? existing.data
    : { version: 1, updatedAt: new Date(now).toISOString(), usernames: [] };
  const list = Array.isArray(data.usernames) ? data.usernames.map((item) => String(item)) : [];
  if (list.includes(name)) return;
  data.version = 1;
  data.updatedAt = new Date(now).toISOString();
  data.usernames = [...list, name].slice(-200);
  await githubPutBase64File(env, path, toBase64Utf8(`${JSON.stringify(data, null, 2)}\n`), `archive: add username for ${folder}`);
}

async function archivePhoto(env, { ip, ipHash, deviceId, meta, imageBase64, photoId, detected, now }) {
  await ensureArchiveProfile(env, { ip, ipHash, deviceId, meta, now });
  const folder = ipFolderName(ip);
  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
  const filename = `${stamp}-${photoId}-${detected ? 'pass' : 'fail'}.jpg`;
  await githubPutBase64File(env, `archive/${folder}/photos/${filename}`, imageBase64, `archive: save photo for ${folder}`);
}

async function handleSecurity(request, env, url) {
  const path = url.pathname;
  const method = request.method;
  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  const site = cleanSite(env.SITE_URL);

  if (method === 'GET' && path === '/security/approve') {
    const id = url.searchParams.get('id') || '';
    const token = url.searchParams.get('token') || '';
    const action = url.searchParams.get('action') === 'deny' ? 'deny' : 'approve';
    if (!id || !token) return json({ error: 'Invalid approval link.' }, request, 400);
    const tokenHash = await sha256Hex(token);
    let result = null;
    try {
      await mutateSecurity(env, (data) => {
        const approval = data.approvals.find((item) => item.id === id);
        const now = Date.now();
        if (!approval || approval.tokenHash !== tokenHash) {
          result = { ok: false, error: 'Approval link is invalid.' };
          return data;
        }
        if (approval.status !== 'pending') {
          result = { ok: false, error: 'This request was already handled.' };
          return data;
        }
        if (Date.parse(approval.expiresAt) < now) {
          approval.status = 'expired';
          result = { ok: false, error: 'Approval link has expired.' };
          return trimSecurity(data);
        }
        if (action === 'deny') {
          approval.status = 'denied';
          approval.decidedAt = new Date(now).toISOString();
          if (!data.blacklist.some((item) => item.deviceId === approval.deviceId)) {
            data.blacklist.push({
              deviceId: approval.deviceId,
              ipHash: approval.ipHash,
              ua: approval.ua || '',
              blockedAt: new Date(now).toISOString(),
              reason: 'owner denied access request',
              approvalId: approval.id,
            });
          }
          const blockedDevice = data.devices[approval.deviceId];
          if (blockedDevice) blockedDevice.status = 'blocked';
          for (const [hash, sess] of Object.entries(data.sessions || {})) {
            if (sess && sess.deviceId === approval.deviceId) delete data.sessions[hash];
          }
          data.whitelist = (data.whitelist || []).filter((item) => item.deviceId !== approval.deviceId);
          pushEvent(data, 'access_denied_blocked', {
            deviceId: approval.deviceId,
            profileId: blockedDevice?.profileId,
            ipHash: approval.ipHash,
            detail: approval.id,
          });
          result = { ok: true, denied: true, purpose: approval.purpose, deviceId: approval.deviceId };
          return trimSecurity(data);
        }
        approval.status = 'approved';
        approval.decidedAt = new Date(now).toISOString();
        if (approval.purpose === 'recovery') {
          pushEvent(data, 'recovery_approved', {
            deviceId: approval.deviceId,
            ipHash: approval.ipHash,
            detail: approval.id,
          });
        } else {
          if (!isWhitelisted(data, approval.deviceId, approval.ipHash)) {
            data.whitelist.push({
              deviceId: approval.deviceId,
              ipHash: approval.ipHash,
              approvedAt: new Date(now).toISOString(),
              approvalId: approval.id,
            });
          }
          const device = data.devices[approval.deviceId];
          if (device) device.status = 'approved';
          data.ipMap = data.ipMap && typeof data.ipMap === 'object' ? data.ipMap : {};
          if (!data.ipMap[approval.deviceId]) data.ipMap[approval.deviceId] = approval.ipHash;
          pushEvent(data, 'approval_accepted', {
            deviceId: approval.deviceId,
            profileId: device?.profileId,
            ipHash: approval.ipHash,
            detail: approval.id,
          });
        }
        result = { ok: true, purpose: approval.purpose, deviceId: approval.deviceId };
        return trimSecurity(data);
      }, 'chore(security): approve device request');
    } catch (error) {
      return htmlPage('审批失败', `<p>${escapeHtml(error instanceof Error ? error.message : '审批失败')}</p>`);
    }
    if (!result?.ok) {
      return htmlPage('审批未通过', `<p>${escapeHtml(result?.error || '链接无效。')}</p><a href="${site}/admin.html">返回后台</a>`);
    }
    if (result.denied) {
      return htmlPage('已拒绝并拉黑', `<p>该设备/IP 已被拒绝访问并加入黑名单。</p><a href="${site}/admin.html">返回后台</a>`);
    }
    const next = `${url.origin}/login?backup=1`;
    return htmlPage(
      '已同意访问',
      `<p>请求已批准（设备 ${escapeHtml(result.deviceId)}）。请返回后台重新进入；恢复入口请回到恢复页面。</p><a href="${next}">返回后台</a>`,
    );
  }

  if (method !== 'POST') return json({ error: 'Method not allowed.' }, request, 405);
  const body = await request.json().catch(() => ({}));

  if (path === '/security/face/verify') {
    try {
      const ctx = await securityContext(env, request, body);
      const { now, deviceId, ip, ipHash, meta, uaHash } = ctx;
      const pre = await readSecurity(env);
      if (isBlacklisted(pre, deviceId)) {
        return json({ ok: false, status: 'blocked', error: 'Unavailable.' }, request, 403);
      }
      const expectedIp = mappedIpFor(pre, deviceId);
      if (expectedIp && expectedIp !== ipHash) {
        await punishHashIpMismatch(env, { deviceId, ipHash, expectedIpHash: expectedIp, meta, now });
        return json({ ok: false, status: 'mismatch', decoy: true, error: 'Security check failed.' }, request, 403);
      }
      const image = typeof body?.image === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(body.image)
        ? body.image.slice(0, 600000)
        : '';
      if (!image) return json({ error: 'Invalid JPEG photo.' }, request, 400);
      const jpegBase64 = image.split(',')[1] || '';
      let jpegMagic = '';
      try {
        const bin = atob(jpegBase64.slice(0, 32));
        for (let i = 0; i < Math.min(2, bin.length); i++) jpegMagic += String.fromCharCode(bin.charCodeAt(i));
      } catch {
        return json({ error: 'Invalid JPEG photo.' }, request, 400);
      }
      if (jpegMagic.charCodeAt(0) !== 0xff || jpegMagic.charCodeAt(1) !== 0xd8) {
        return json({ error: 'Invalid JPEG photo.' }, request, 400);
      }
      const width = Number(body?.pixelWidth);
      const height = Number(body?.pixelHeight);
      const pixelsB64 = typeof body?.pixels === 'string' ? body.pixels.replace(/\s+/g, '') : '';
      if (
        !Number.isInteger(width) ||
        !Number.isInteger(height) ||
        width < 64 ||
        width > 320 ||
        height < 48 ||
        height > 240 ||
        pixelsB64.length > 500000 ||
        !/^[A-Za-z0-9+/=]+$/.test(pixelsB64)
      ) {
        return json({ error: 'Invalid pixel sample.' }, request, 400);
      }
      let pixels;
      try {
        const bin = atob(pixelsB64);
        if (bin.length !== width * height * 4) return json({ error: 'Invalid pixel sample size.' }, request, 400);
        pixels = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) pixels[i] = bin.charCodeAt(i);
      } catch {
        return json({ error: 'Invalid pixel sample.' }, request, 400);
      }
      const analysis = analyzeFacePixels(pixels, width, height);
      const box = analysis.box
        ? {
            x: Math.round((analysis.box.x * 320) / width),
            y: Math.round((analysis.box.y * 240) / height),
            width: Math.round((analysis.box.width * 320) / width),
            height: Math.round((analysis.box.height * 240) / height),
          }
        : null;
      let profileId = '';
      let photoRecord = null;
      await mutateSecurity(env, (data) => {
        const ensured = ensureDevice(data, { deviceId, ipHash, uaHash, meta, now });
        profileId = ensured.profile.id;
        photoRecord = {
          id: makeId('photo'),
          at: new Date(now).toISOString(),
          deviceId,
          profileId,
          ipHash,
          image,
          faceDetected: analysis.detected,
          faceBox: box,
          faceScore: analysis.score,
          purpose: 'face_recognition',
        };
        data.photos.push(photoRecord);
        pushEvent(data, analysis.detected ? 'face_verified' : 'face_not_detected', {
          deviceId,
          profileId,
          ipHash,
          meta,
          detail: photoRecord.id,
        });
        return trimSecurity(data);
      }, analysis.detected ? 'chore(security): face recognition passed' : 'chore(security): face recognition failed');
      try {
        await archivePhoto(env, {
          ip, ipHash, deviceId, meta,
          imageBase64: jpegBase64,
          photoId: photoRecord.id,
          detected: analysis.detected,
          now,
        });
      } catch {
        // keep security.json photo even if archive folder write fails
      }
      const emailResult = await sendSecurityEmail(
        env,
        `[Keenran Studio] ${analysis.detected ? 'Face recognition passed' : 'Face recognition not detected'}`,
        `Face recognition photo stored for manual review.\nTime: ${new Date(now).toISOString()}\nDevice: ${deviceId}\nProfile: ${profileId}\nIP hash: ${ipHash}\nUser agent: ${meta.ua}\nDetected: ${analysis.detected}\nScore: ${analysis.score}\nBox: ${box ? `${box.x},${box.y},${box.width},${box.height}` : 'none'}\nPhoto ID: ${photoRecord.id}`,
        { attachments: [{ filename: `face-${photoRecord.id}.jpg`, content: jpegBase64 }] },
      );
      const faceToken = analysis.detected ? await makeFaceToken(env, { deviceId, ipHash, now }) : undefined;
      return json({
        ok: true,
        detected: analysis.detected,
        box,
        score: analysis.score,
        faceToken,
        photoId: photoRecord.id,
        emailSent: emailResult.ok,
        checkedAt: new Date(now).toISOString(),
      }, request, 200, { 'Cache-Control': 'no-store' });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Face verification failed.' }, request, 500);
    }
  }

  if (path === '/security/bootstrap') {
    try {
      const ctx = await securityContext(env, request, body);
      const { now, deviceId, ip, ipHash, meta, uaHash } = ctx;
      const backup = Boolean(body?.backup);
      const current = await readSecurity(env);
      if (isBlacklisted(current, deviceId)) {
        return json({ status: 'blocked', deviceId, error: 'Unavailable.' }, request, 403);
      }
      const expectedIp = mappedIpFor(current, deviceId);
      if (expectedIp && expectedIp !== ipHash) {
        await punishHashIpMismatch(env, { deviceId, ipHash, expectedIpHash: expectedIp, meta, now });
        return json({ status: 'mismatch', decoy: true, deviceId, error: 'Security check failed.' }, request, 403);
      }
      try {
        await ensureArchiveProfile(env, { ip, ipHash, deviceId, meta, now });
      } catch {
        // archive is best-effort for login; security.json remains source of truth
      }
      if (!backup) {
        let profileId = current.devices[deviceId]?.profileId || '';
        await mutateSecurity(env, (data) => {
          const ensured = ensureDevice(data, { deviceId, ipHash, uaHash, meta, now });
          profileId = ensured.profile.id;
          pushEvent(data, 'face_entry_bootstrap', { deviceId, profileId, ipHash, meta, detail: 'normal entry: face recognition, no email whitelist' });
          return trimSecurity(data);
        }, 'chore(security): face entry bootstrap');
        return json({ status: 'approved', deviceId, profileId, cameraRequired: true, whitelisted: false }, request);
      }
      if (isWhitelisted(current, deviceId, ipHash)) {
        let profileId = current.devices[deviceId]?.profileId || '';
        await mutateSecurity(env, (data) => {
          const ensured = ensureDevice(data, { deviceId, ipHash, uaHash, meta, now });
          profileId = ensured.profile.id;
          ensured.device.status = 'approved';
          pushEvent(data, 'bootstrap_approved', { deviceId, profileId, ipHash, meta, detail: 'whitelisted' });
          return trimSecurity(data);
        }, 'chore(security): whitelisted bootstrap');
        return json({ status: 'approved', deviceId, profileId, whitelisted: true }, request);
      }
      const pendingExisting = findPendingApproval(current, 'admin', deviceId, ipHash, now);
      if (pendingExisting && pendingExisting.emailSent !== false) {
        return json({
          status: 'pending',
          deviceId,
          profileId: current.devices[deviceId]?.profileId || '',
          requestId: pendingExisting.id,
          emailSent: true,
        }, request);
      }
      const { token, approval } = makeApproval({ purpose: 'admin', deviceId, ipHash, ua: meta.ua, now });
      approval.tokenHash = await sha256Hex(token);
      const profileId = current.devices[deviceId]?.profileId || '';
      const clientLabel = `${meta.lang} / ${meta.timezone} / ${meta.screen} / ${meta.platform}`;
      const approveUrl = `${url.origin}/security/approve?id=${encodeURIComponent(approval.id)}&token=${encodeURIComponent(token)}`;
      const denyUrl = `${approveUrl}&action=deny`;
      const emailResult = await sendSecurityEmail(
        env,
        '[Keenran Studio] Approve admin access request',
        `A device requested access to the Keenran Studio admin.\n\nDevice ID: ${deviceId}\nProfile ID: ${profileId}\nIP hash: ${ipHash}\nUser agent: ${meta.ua}\nClient: ${clientLabel}\nRequest ID: ${approval.id}\n\nClick this link to approve this device/IP (valid 30 minutes, one-time use):\n${approveUrl}\n\nClick this link to deny and permanently block this device/IP:\n${denyUrl}\n\nApproving adds this device/IP to the whitelist. Future logins from the same device/IP will not need another approval email.`,
        {
          html: `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:24px;background:#0b0d14;color:#f4f1e7;font-family:Arial,Helvetica,sans-serif"><div style="max-width:560px;margin:0 auto;padding:24px;border:1px solid #2d3345;border-radius:16px;background:#121622"><h2 style="margin:0 0 12px;font-size:20px">Approve admin access request</h2><p style="margin:0 0 16px;color:#c7cedd;line-height:1.6">A new device/IP requested access to the Keenran Studio admin. Approving adds it to the whitelist once; future logins from the same device/IP will not need another approval email.</p><table cellpadding="6" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;color:#c7cedd"><tr><td><b>Device ID</b></td><td>${escapeHtml(deviceId)}</td></tr><tr><td><b>Profile ID</b></td><td>${escapeHtml(profileId)}</td></tr><tr><td><b>IP hash</b></td><td>${escapeHtml(ipHash)}</td></tr><tr><td><b>User agent</b></td><td>${escapeHtml(meta.ua)}</td></tr><tr><td><b>Client</b></td><td>${escapeHtml(meta.lang)} / ${escapeHtml(meta.timezone)} / ${escapeHtml(meta.screen)} / ${escapeHtml(meta.platform)}</td></tr><tr><td><b>Request ID</b></td><td>${escapeHtml(approval.id)}</td></tr></table><p style="margin:24px 0 12px"><a href="${escapeHtml(approveUrl)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#b8c7e6;color:#0b0d14;text-decoration:none;font-weight:bold;font-size:15px">Approve access</a> &nbsp; <a href="${escapeHtml(denyUrl)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#3a1d24;color:#ffd7de;text-decoration:none;font-weight:bold;font-size:15px">Deny &amp; block device</a></p><p style="margin:0 0 8px;color:#8d95a8;font-size:12px;word-break:break-all">Approve link (30 minutes, one-time):<br>${escapeHtml(approveUrl)}<br><br>Deny &amp; block link:<br>${escapeHtml(denyUrl)}</p><p style="margin:0;color:#8d95a8;font-size:12px">Approving whitelists this device/IP permanently. Denying adds this device/IP to the blacklist.</p></div></body></html>`,
        },
      );
      approval.emailSent = emailResult.ok;
      if (!emailResult.ok) approval.emailError = emailResult.error || 'Email failed.';
      await mutateSecurity(env, (data) => {
        const ensured = ensureDevice(data, { deviceId, ipHash, uaHash, meta, now });
        ensured.device.status = 'pending';
        data.approvals = (data.approvals || []).filter(
          (item) => !(item.purpose === 'admin' && item.deviceId === deviceId && item.ipHash === ipHash && item.status === 'pending' && item.emailSent === false),
        );
        data.approvals.push(approval);
        pushEvent(data, emailResult.ok ? 'access_requested' : 'email_failed', {
          deviceId,
          profileId: ensured.profile.id,
          ipHash,
          meta,
          detail: emailResult.ok ? approval.id : emailResult.error || 'email failed',
        });
        return trimSecurity(data);
      }, 'chore(security): access request');
      return json({
        status: 'pending',
        deviceId,
        profileId,
        requestId: approval.id,
        emailSent: emailResult.ok,
        emailError: emailResult.ok ? undefined : emailResult.error,
      }, request);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Bootstrap failed.' }, request, 500);
    }
  }

  if (path === '/security/event') {
    try {
      const ctx = await securityContext(env, request, body);
      const { now, deviceId, ipHash, meta, uaHash } = ctx;
      const pre = await readSecurity(env);
      if (isBlacklisted(pre, deviceId)) {
        return json({ ok: false, status: 'blocked', error: 'Unavailable.' }, request, 403);
      }
      const expectedIp = mappedIpFor(pre, deviceId);
      if (expectedIp && expectedIp !== ipHash) {
        await punishHashIpMismatch(env, { deviceId, ipHash, expectedIpHash: expectedIp, meta, now });
        return json({ ok: false, status: 'mismatch', decoy: true, error: 'Security check failed.' }, request, 403);
      }
      const type = cleanText(body?.type, 40);
      const allowed = new Set(['camera_captured', 'camera_denied', 'camera_unavailable', 'decoy_visit', 'decoy_submit', 'recovery_visit']);
      if (!allowed.has(type)) return json({ error: 'Unknown event.' }, request, 400);
      const image = type === 'camera_captured' && typeof body?.image === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(body.image)
        ? body.image.slice(0, 600000)
        : '';
      if (type === 'camera_captured' && !image) return json({ error: 'Invalid camera image.' }, request, 400);
      const rawBox = body?.faceBox && typeof body.faceBox === 'object' ? body.faceBox : null;
      const faceBox = rawBox && ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(Number(rawBox[key])))
        ? { x: Math.round(Number(rawBox.x)), y: Math.round(Number(rawBox.y)), width: Math.round(Number(rawBox.width)), height: Math.round(Number(rawBox.height)) }
        : null;
      const faceDetected = body?.faceDetected === true;
      const faceScore = Number.isFinite(Number(body?.faceScore)) ? Math.round(Number(body.faceScore) * 1000) / 1000 : null;
      const capturePurpose = cleanText(body?.purpose, 40) || 'face_recognition';
      let photoRecord = null;
      let profileId = '';
      let emailResult = { ok: false, error: 'not sent' };
      await mutateSecurity(env, (data) => {
        const ensured = ensureDevice(data, { deviceId, ipHash, uaHash, meta, now });
        profileId = ensured.profile.id;
        if (type === 'camera_captured' && image) {
          photoRecord = {
            id: makeId('photo'),
            at: new Date(now).toISOString(),
            deviceId,
            profileId,
            ipHash,
            image,
            faceDetected,
            faceBox,
            faceScore,
            purpose: capturePurpose,
          };
          data.photos.push(photoRecord);
        }
        pushEvent(data, type, {
          deviceId,
          profileId,
          ipHash,
          meta,
          detail: photoRecord ? photoRecord.id : cleanText(body?.note, 120),
        });
        return trimSecurity(data);
      }, `chore(security): ${type}`);
      const labels = {
        camera_captured: 'Face recognition photo capture',
        camera_denied: 'Camera permission declined',
        camera_unavailable: 'Camera unavailable',
        decoy_visit: 'Decoy signup page visited',
        decoy_submit: 'Decoy demo form submitted (no real data collected)',
        recovery_visit: 'Recovery entry visited',
      };
      const attachments = photoRecord
        ? [{ filename: `capture-${photoRecord.id}.jpg`, content: photoRecord.image.split(',')[1] }]
        : undefined;
      emailResult = await sendSecurityEmail(
        env,
        `[Keenran Studio] ${labels[type] || type}`,
        `Event: ${labels[type] || type}\nTime: ${new Date(now).toISOString()}\nDevice: ${deviceId}\nProfile: ${profileId}\nIP hash: ${ipHash}\nUser agent: ${meta.ua}\nNote: The decoy page never uploads real usernames, passwords, phone numbers or emails; only event metadata is logged.${photoRecord ? `\nPhoto ID: ${photoRecord.id}\nPurpose: ${photoRecord.purpose}\nFace detected: ${photoRecord.faceDetected}\nFace score: ${photoRecord.faceScore ?? 'n/a'}\nFace box: ${photoRecord.faceBox ? `${photoRecord.faceBox.x},${photoRecord.faceBox.y},${photoRecord.faceBox.width},${photoRecord.faceBox.height}` : 'none'}` : ''}`,
        { attachments },
      );
      return json({ ok: true, profileId, emailSent: emailResult.ok, emailError: emailResult.ok ? undefined : emailResult.error }, request);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Event failed.' }, request, 500);
    }
  }

  if (path === '/security/login') {
    try {
      const ctx = await securityContext(env, request, body);
      const { now, deviceId, ip, ipHash, meta, uaHash } = ctx;
      const username = cleanText(body?.username, 64);
      const password = typeof body?.password === 'string' ? body.password : '';
      const backup = Boolean(body?.backup);
      const current = await readSecurity(env);
      if (isBlacklisted(current, deviceId)) {
        await mutateSecurity(env, (data) => {
          pushEvent(data, 'login_blocked_blacklisted', { deviceId, ipHash, meta });
          return trimSecurity(data);
        }, 'chore(security): blacklisted login attempt');
        return json({ ok: false, status: 'blocked', error: 'Unavailable.' }, request, 403);
      }
      const expectedIp = mappedIpFor(current, deviceId);
      if (expectedIp && expectedIp !== ipHash) {
        await punishHashIpMismatch(env, { deviceId, ipHash, expectedIpHash: expectedIp, meta, now });
        return json({ ok: false, status: 'mismatch', decoy: true, error: 'Security check failed.' }, request, 403);
      }
      if (!backup) {
        const faceCheck = await verifyFaceToken(env, body?.faceToken, deviceId, ipHash);
        if (!faceCheck.ok) {
          return json({ ok: false, status: 'face_required', error: '\u8bf7\u5148\u5b8c\u6210\u4eba\u8138\u8bc6\u522b\u9a8c\u8bc1\u3002' }, request, 403);
        }
      }
      try {
        await archiveUsername(env, { ip, ipHash, deviceId, meta, username, now });
      } catch {
        // archive is best-effort
      }
      if (backup && !isWhitelisted(current, deviceId, ipHash)) {
        return json({ ok: false, status: 'approval_required', error: 'This device/IP is not on the whitelist yet. Please approve it by email first.' }, request, 403);
      }
      const currentDevice = current.devices[deviceId] || null;
      const passwordOk = username === ADMIN_USERNAME && await verifyAdminPassword(password);
      if (passwordOk) {
        const { token, tokenHash, record: sessionRecord } = await makeSession(env, {
          deviceId,
          ipHash,
          profileId: currentDevice?.profileId || '',
          now,
        });
        let profileId = currentDevice?.profileId || '';
        await mutateSecurity(env, (data) => {
          const ensured = ensureDevice(data, { deviceId, ipHash, uaHash, meta, now });
          profileId = ensured.profile.id;
          ensured.device.status = 'approved';
          ensured.device.attempts = 0;
          data.ipMap = data.ipMap && typeof data.ipMap === 'object' ? data.ipMap : {};
          if (!data.ipMap[deviceId]) data.ipMap[deviceId] = ipHash;
          data.sessions[tokenHash] = { ...sessionRecord, profileId };
          data.attempts.push({ id: makeId('login'), at: new Date(now).toISOString(), deviceId, profileId, ipHash, username, success: true, reason: backup ? 'ok_backup' : 'ok' });
          pushEvent(data, 'login_success', { deviceId, profileId, ipHash, meta, detail: backup ? 'backup entry' : '' });
          return trimSecurity(data);
        }, 'chore(security): admin login success');
        await sendSecurityEmail(
          env,
          '[Keenran Studio] Admin login succeeded',
          `Admin login succeeded.\nTime: ${new Date(now).toISOString()}\nDevice: ${deviceId}\nProfile: ${profileId}\nIP hash: ${ipHash}\nUser agent: ${meta.ua}${backup ? '\nEntry: backup entry' : ''}`,
        );
        return json({ ok: true, status: 'ok', token, deviceId, profileId, expiresIn: SESSION_MS / 1000 }, request, 200, { 'Set-Cookie': securityCookie(token) });
      }
      if (backup) {
        return json({ ok: false, status: 'wrong', error: '\u8d26\u53f7\u6216\u5bc6\u7801\u9519\u8bef\u3002' }, request, 401);
      }
      const attemptsBefore = Number(currentDevice?.attempts || 0);
      const nextAttempts = attemptsBefore + 1;
      const blacklistNow = nextAttempts >= MAX_ATTEMPTS;
      let profileId = currentDevice?.profileId || '';
      await mutateSecurity(env, (data) => {
        const ensured = ensureDevice(data, { deviceId, ipHash, uaHash, meta, now });
        profileId = ensured.profile.id;
        ensured.device.attempts = nextAttempts;
        if (blacklistNow) {
          ensured.device.status = 'blocked';
          if (!data.blacklist.some((item) => item && item.deviceId === deviceId)) {
            data.blacklist.push({ deviceId, ipHash, ua: meta.ua, blockedAt: new Date(now).toISOString(), reason: 'three failed password attempts' });
          }
          for (const [hash, sess] of Object.entries(data.sessions || {})) {
            if (sess && sess.deviceId === deviceId) delete data.sessions[hash];
          }
        }
        const reason = username !== ADMIN_USERNAME ? 'username' : 'password';
        data.attempts.push({ id: makeId('login'), at: new Date(now).toISOString(), deviceId, profileId, ipHash, username, success: false, reason });
        pushEvent(data, blacklistNow ? 'login_blacklisted' : 'login_failed', {
          deviceId,
          profileId,
          ipHash,
          meta,
          detail: `attempt=${nextAttempts}${blacklistNow ? ' blacklisted' : ''} username=${username || '(empty)'}`,
        });
        return trimSecurity(data);
      }, blacklistNow ? 'chore(security): blacklist after 3 failed logins' : 'chore(security): login failure audit');
      const emailSubject = blacklistNow ? '[Keenran Studio] Login failed 3 times - device permanently blacklisted' : `[Keenran Studio] Admin login failed (${nextAttempts}/3)`;
      const emailText = `Admin login failed.\nTime: ${new Date(now).toISOString()}\nDevice: ${deviceId}\nProfile: ${profileId}\nIP hash: ${ipHash}\nUser agent: ${meta.ua}\nFailures: ${nextAttempts}/${MAX_ATTEMPTS}\nUsername entered: ${username || '(empty)'}\nPlaintext password is never stored or emailed.${blacklistNow ? '\nDevice permanently blacklisted. The decoy page is shown now; future admin visits silently redirect to the homepage.' : ''}`;
      await sendSecurityEmail(env, emailSubject, emailText);
      if (blacklistNow) {
        return json({ ok: false, status: 'decoy', attempts: nextAttempts, attemptsLeft: 0 }, request, 401);
      }
      return json({ ok: false, status: 'wrong', attempts: nextAttempts, attemptsLeft: Math.max(0, MAX_ATTEMPTS - nextAttempts) }, request, 401);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Login failed.' }, request, 500);
    }
  }

  if (path === '/security/session') {
    try {
      const check = await verifySession(env, request, body);
      if (!check.ok) return json({ ok: false, reason: check.reason }, request, 401);
      return json({ ok: true, deviceId: check.session.deviceId, profileId: check.session.profileId, expiresAt: check.session.expiresAt }, request);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Session check failed.' }, request, 500);
    }
  }

  if (path === '/security/logout') {
    const token = extractSessionToken(request, body);
    if (token) {
      const tokenHash = await sha256Hex(token);
      try {
        await mutateSecurity(env, (data) => {
          if (data.sessions[tokenHash]) {
            pushEvent(data, 'logout', {
              deviceId: data.sessions[tokenHash].deviceId,
              profileId: data.sessions[tokenHash].profileId,
              ipHash: data.sessions[tokenHash].ipHash,
            });
            delete data.sessions[tokenHash];
          }
          return trimSecurity(data);
        }, 'chore(security): logout');
      } catch {
        // ignore
      }
    }
    return json({ ok: true }, request, 200, { 'Set-Cookie': securityCookie('', 0) });
  }

  if (path === '/security/overview') {
    try {
      const check = await verifySession(env, request, body);
      if (!check.ok) return json({ error: 'Unauthorized.' }, request, 401);
      const data = await readSecurity(env);
      const devices = data.devices;
      return json({
        ok: true,
        generatedAt: new Date().toISOString(),
        whitelist: data.whitelist,
        blacklist: data.blacklist || [],
        approvals: data.approvals.map(({ tokenHash, ...rest }) => rest),
        devices: Object.values(devices),
        profiles: Object.values(data.profiles),
        attempts: data.attempts,
        events: data.events,
        recovery: data.recovery,
        photos: data.photos,
        sessions: Object.values(data.sessions).map((s) => ({ deviceId: s.deviceId, profileId: s.profileId, createdAt: s.createdAt, expiresAt: s.expiresAt })),
      }, request, 200, { 'Cache-Control': 'no-store' });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Overview failed.' }, request, 500);
    }
  }

  if (path === '/security/unblock') {
    try {
      const check = await verifySession(env, request, body);
      if (!check.ok) return json({ error: 'Unauthorized.' }, request, 401);
      const target = cleanDeviceId(body?.targetDeviceId);
      if (!target) return json({ error: 'Missing targetDeviceId.' }, request, 400);
      await mutateSecurity(env, (data) => {
        data.blacklist = (data.blacklist || []).filter((item) => item && item.deviceId !== target);
        data.whitelist = (data.whitelist || []).filter((item) => item && item.deviceId !== target);
        data.ipMap = data.ipMap && typeof data.ipMap === 'object' ? data.ipMap : {};
        delete data.ipMap[target];
        for (const [hash, sess] of Object.entries(data.sessions || {})) {
          if (sess && sess.deviceId === target) delete data.sessions[hash];
        }
        const device = data.devices[target];
        if (device) {
          device.status = 'pending';
          device.attempts = 0;
          device.ipHashes = [];
        }
        pushEvent(data, 'device_restored', { deviceId: target, detail: `by ${check.session.deviceId}` });
        return trimSecurity(data);
      }, 'chore(security): restore device');
      return json({ ok: true }, request);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Restore failed.' }, request, 500);
    }
  }

  return json({ error: 'Not found.' }, request, 404);
}

const NETEASE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function extractCookiePairs(headers) {
  const raw = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [headers.get('set-cookie') || ''];
  const list = raw.flatMap((value) => String(value || '').split(/,(?=\s*[A-Za-z0-9_\-]+=)/));
  const pairs = new Map();
  for (const item of list) {
    const pair = item.trim().split(';')[0];
    const idx = pair.indexOf('=');
    if (idx > 0) pairs.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim());
  }
  return pairs;
}

async function fetchNeteaseAccount(cookie, base) {
  try {
    const response = await fetch(`${base}/api/nuser/account/get`, {
      headers: {
        Cookie: cookie,
        Referer: 'https://music.163.com/',
        'User-Agent': NETEASE_UA,
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    const profile = payload?.profile || payload?.account || null;
    if (!profile) return null;
    return {
      userId: String(profile.userId || payload?.account?.id || ''),
      nickname: String(profile.nickname || ''),
      avatarUrl: String(profile.avatarUrl || ''),
    };
  } catch {
    return null;
  }
}

function handleLoginPage(request, env, url) {
  const backup = url.pathname === '/backup' || url.searchParams.get('backup') === '1' || url.searchParams.get('recovery') === '1';
  const site = cleanSite(env.SITE_URL).replace(/\/+$/, '');
  const loginUrl = backup ? '/login?backup=1' : '/login';
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Keenran Studio — Secure Login</title>
<style>
:root{--bg:#0b0d14;--panel:#10131d;--line:#252b3d;--text:#f4f1e7;--muted:#a3abba;--dim:#737c8d;--accent:#b8c7e6;--danger:#ff8f9c;--ok:#63dfa0;--warn:#ffd27a}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;background:radial-gradient(1200px 700px at 82% -10%,rgba(184,199,230,.16),transparent 60%),radial-gradient(900px 600px at -10% 110%,rgba(111,125,255,.14),transparent 60%),var(--bg);color:var(--text);font-family:"Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
.shell{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:32px 18px}
.brandline{width:min(1060px,100%);display:flex;justify-content:space-between;gap:12px;font-family:ui-monospace,Consolas,monospace;font-size:10px;letter-spacing:.16em;color:var(--dim);margin-bottom:18px;text-transform:uppercase}
.layout{width:min(1060px,100%);display:grid;grid-template-columns:1fr 1.05fr;gap:0;border:1px solid var(--line);border-radius:22px;overflow:hidden;background:rgba(16,19,29,.92);box-shadow:0 32px 80px -40px #000}
.visual{padding:38px 34px;border-right:1px solid var(--line);background:linear-gradient(160deg,rgba(184,199,230,.08),transparent 45%),#0d1019;display:flex;flex-direction:column;justify-content:space-between;gap:28px}
.visual h1{margin:0;font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:clamp(44px,5.2vw,68px);line-height:.95;letter-spacing:-.03em}
.visual h1 span{color:var(--accent)}
.visual p{margin:14px 0 0;color:var(--muted);font-size:13px;line-height:1.7;max-width:34ch}
.panel{padding:34px 34px 26px;display:flex;flex-direction:column;gap:16px}
.toprow{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:11px}
.toprow a{color:var(--dim);text-decoration:none}
.toprow a:hover{color:var(--text)}
.eyebrow{font-family:ui-monospace,Consolas,monospace;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
h2{margin:0;font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:clamp(28px,3.1vw,40px);line-height:1.05;letter-spacing:-.02em}
.intro{margin:0;color:var(--muted);font-size:13px;line-height:1.7}
.facts{display:flex;flex-direction:column;gap:5px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:rgba(255,255,255,.02);font-family:ui-monospace,Consolas,monospace;font-size:10px;color:var(--dim);word-break:break-all}
.warn{color:var(--warn)}
.actions{display:flex;flex-wrap:wrap;gap:9px;align-items:center}
button,.btn{appearance:none;border:1px solid transparent;border-radius:999px;padding:11px 18px;font:600 13px/1 "Segoe UI",system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:7px;text-decoration:none}
button:disabled{opacity:.55;cursor:not-allowed}
.primary{background:var(--accent);color:#0b0d14}
.ghost{background:transparent;border-color:var(--line);color:var(--muted)}
.ghost:hover{color:var(--text);border-color:var(--dim)}
.linkbtn{border:0;background:none;color:var(--dim);padding:6px 0;font-size:11px;text-decoration:underline}
.field{display:flex;flex-direction:column;gap:6px}
.field label{font-family:ui-monospace,Consolas,monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim)}
.field input{width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:10px;background:#0b0e16;color:var(--text);font-size:14px;outline:none}
.field input:focus{border-color:var(--accent)}
.form{display:flex;flex-direction:column;gap:12px}
.error{padding:9px 11px;border:1px solid rgba(255,143,156,.35);border-radius:10px;background:rgba(255,143,156,.08);color:var(--danger);font-size:12px;line-height:1.55}
.note{padding:9px 11px;border:1px solid var(--line);border-radius:10px;color:var(--muted);font-size:11px;line-height:1.6}
.small{color:var(--dim);font-size:10px;line-height:1.6}
.video,.face-frame{width:100%;max-width:320px;aspect-ratio:4/3;border:1px solid var(--line);border-radius:14px;background:#080a10;object-fit:cover;display:block}
.face-frame{position:relative;overflow:hidden}
.face-frame img{width:100%;height:100%;object-fit:cover;display:block}
.face-box{position:absolute;border:2px solid var(--ok);border-radius:6px;box-shadow:0 0 0 9999px rgba(4,8,12,.28)}
.face-box span{position:absolute;top:-1px;left:-2px;transform:translateY(-100%);padding:2px 6px;border-radius:4px 4px 0 0;background:var(--ok);color:#07140d;font-family:ui-monospace,Consolas,monospace;font-size:9px;letter-spacing:.08em}
.checking{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,8,12,.58);font-size:12px;color:#f4f1e7}
.ok{color:var(--ok)}
.caption{color:var(--muted);font-size:12px;line-height:1.6}
footer{width:min(1060px,100%);display:flex;justify-content:space-between;gap:10px;margin-top:14px;font-family:ui-monospace,Consolas,monospace;font-size:9px;letter-spacing:.12em;color:var(--dim)}
.spin{width:13px;height:13px;border:2px solid rgba(255,255,255,.25);border-top-color:currentColor;border-radius:50%;display:inline-block;animation:sp .8s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
@media(max-width:760px){.layout{grid-template-columns:1fr}.visual{border-right:0;border-bottom:1px solid var(--line);padding:26px 22px}.panel{padding:24px 20px}.visual h1{font-size:44px}}
</style>
</head>
<body>
<div class="shell">
  <div class="brandline"><span>KEENRAN STUDIO / PRIVATE</span><span>SECURE ENTRY</span></div>
  <div class="layout">
    <div class="visual">
      <div>
        <span class="eyebrow">SAFE ENTRY</span>
        <h1>Safe<br>entry<span>.</span></h1>
        <p>正常入口：后端人脸识别 + 账号密码。<br>备用入口：邮箱白名单 + 账号密码（不需要摄像头）。</p>
      </div>
      <div class="small">登录状态由后端签发并绑定设备与 IP；前端静态页面不参与登录判定。</div>
    </div>
    <div class="panel" id="app"></div>
  </div>
  <footer><span>KEENRAN.OS / STUDIO</span><span>ADMIN ONLY</span></footer>
</div>
<script>
(function(){
  'use strict';
  var CFG = { backup: __BACKUP__, site: __SITE__, loginUrl: __LOGIN_URL__ };
  var DEVICE_KEY = 'keenran-security-device-v1';
  var DEV = (function(){
    try {
      var id = localStorage.getItem(DEVICE_KEY);
      if (!id || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) {
        id = 'dev-' + crypto.randomUUID().replace(/-/g, '');
        localStorage.setItem(DEVICE_KEY, id);
      }
      return id;
    } catch (e) {
      return 'dev-fallback-' + Math.random().toString(36).slice(2);
    }
  })();
  function meta() {
    try {
      var nav = navigator;
      return {
        lang: (nav.languages || [nav.language || '']).filter(Boolean).join(',').slice(0, 60),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
        screen: screen.width + 'x' + screen.height + '@' + (devicePixelRatio || 1),
        platform: (nav.userAgentData && nav.userAgentData.platform) || nav.platform || '',
        touch: Boolean(navigator.maxTouchPoints),
        hardware: nav.hardwareConcurrency ? String(nav.hardwareConcurrency) : ''
      };
    } catch (e) { return {}; }
  }
  async function api(path, body) {
    var headers = { 'Accept': 'application/json', 'X-Device-Id': DEV };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    try {
      var res = await fetch(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: headers,
        credentials: 'include',
        cache: 'no-store',
        body: body === undefined ? undefined : JSON.stringify(Object.assign({}, body, { deviceId: DEV, meta: meta() }))
      });
      var data = await res.json().catch(function(){ return {}; });
      return { status: res.status, data: data || {} };
    } catch (e) {
      return { status: 0, data: { error: '无法连接后端，请检查网络后重试。' } };
    }
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function redirectHome() { location.replace(CFG.site || '/'); }
  var S = {
    stage: 'checking', pending: null, faceToken: '', capture: null, busy: false, error: '', notice: '',
    attemptsLeft: null, username: 'keenranlee', password: '', decoyDone: false
  };
  var app = document.getElementById('app');
  function render() {
    var html = '';
    if (S.stage === 'checking') {
      html += '<span class="eyebrow">' + (CFG.backup ? '备用入口 / 白名单检查' : '正常入口 / 设备检查') + '</span>';
      html += '<h2>' + (CFG.backup ? '正在检查白名单…' : '正在检查设备状态…') + '</h2>';
      html += '<p class="intro">' + (CFG.backup ? '备用入口首次访问需要邮件审批一次；已加入白名单会直接进入登录。' : '正常入口使用后端人脸识别与账号密码，无需邮箱白名单。') + '</p>';
    } else if (S.stage === 'pending') {
      var p = S.pending || {};
      html += '<span class="eyebrow">备用入口 / 白名单审批</span>';
      html += '<h2>等待你在邮件里点击“Approve access”。</h2>';
      html += '<p class="intro">备用入口使用邮箱白名单验证，不需要摄像头。这个设备/IP 还没有加入白名单：已发送审批邮件（30 分钟内有效，仅一次）。点击 Approve access 后加入白名单，以后不用再审批；若点击 Deny &amp; block device 会被拉黑。</p>';
      html += '<div class="facts"><span>收件邮箱：keenranlee@yeah.net、keenranlee@gmail.com</span>';
      if (p.deviceId) html += '<span>设备：' + esc(p.deviceId) + '</span>';
      if (p.requestId) html += '<span>请求：' + esc(p.requestId) + '</span>';
      if (p.emailSent === false) html += '<span class="warn">邮件发送失败：' + esc(p.emailError || '未知原因') + '</span>';
      html += '</div>';
      html += '<div class="actions"><button class="primary" data-action="recheck"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '<span class="spin"></span> 检查中…' : '我已完成邮件审批，重新检查') + '</button><a class="btn ghost" href="#" data-action="home">返回首页</a></div>';
      if (S.error) html += '<div class="error">' + esc(S.error) + '</div>';
    } else if (S.stage === 'camera') {
      html += '<span class="eyebrow">人脸识别 / FACE RECOGNITION</span>';
      html += '<h2>请允许摄像头并完成人脸识别。</h2>';
      html += '<p class="intro">本页面摄像头用于人脸识别与安全验证。点击下方按钮并允许摄像头后，会拍摄一张 320×240 照片并发送到后端检测是否出现人脸；照片会保存到私有数据仓库供人工审核（仅管理员查看）。拒绝授权、摄像头不可用或后端未检测到人脸都无法进入后台。</p>';
      if (!S.capture) {
        html += '<video id="video" class="video" muted playsinline aria-hidden="true"></video>';
        html += '<div class="actions"><button class="primary" data-action="capture"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '<span class="spin"></span> 正在请求权限/检测人脸…' : '允许并拍照，进行人脸识别') + '</button></div>';
      } else {
        var c = S.capture;
        html += '<div class="face-frame"><img src="' + c.image + '" alt="人脸识别拍摄照片">';
        if (c.detected && c.box) {
          var left = (c.box.x / 320) * 100, top = (c.box.y / 240) * 100, w = (c.box.width / 320) * 100, h = (c.box.height / 240) * 100;
          html += '<div class="face-box" style="left:' + left + '%;top:' + top + '%;width:' + w + '%;height:' + h + '%"><span>FACE</span></div>';
        }
        if (c.checking) html += '<div class="checking"><span class="spin"></span> 后端正在检测人脸…</div>';
        html += '</div>';
        if (!c.checking && c.detected && S.faceToken) {
          html += '<div class="actions"><button class="primary" data-action="continue">人脸识别通过，继续登录</button><button class="ghost" data-action="retake">重新拍照</button></div>';
        } else if (!c.checking) {
          html += '<div class="actions"><button class="ghost" data-action="retake">重新拍照</button></div>';
        }
      }
      if (S.error) html += '<div class="error">' + esc(S.error) + '</div>';
    } else if (S.stage === 'login') {
      html += '<span class="eyebrow">' + (CFG.backup ? '备用入口 / 账号密码' : '正常入口 / 账号密码') + '</span>';
      html += '<h2>输入账号和密码。</h2>';
      html += '<p class="intro">' + (CFG.backup ? '备用入口不需要摄像头，只通过邮箱白名单 + 账号密码验证；没有三次输错限制，账号密码正确即可进入后台。' : '已通过后端人脸识别。连续输错 3 次密码会永久拉黑并进入诱饵页。密码不会以明文保存或发送。') + '</p>';
      html += '<form class="form" id="loginForm" autocomplete="on">';
      html += '<div class="field"><label for="username">Username</label><input id="username" name="username" type="text" value="' + esc(S.username) + '" autocomplete="username" spellcheck="false" required></div>';
      html += '<div class="field"><label for="password">Password</label><input id="password" name="password" type="password" value="' + esc(S.password) + '" autocomplete="current-password" required></div>';
      if (S.error) html += '<div class="error">' + esc(S.error) + (S.attemptsLeft != null && !CFG.backup ? '（还剩 ' + esc(S.attemptsLeft) + ' 次）' : '') + '</div>';
      html += '<div class="actions"><button class="primary" type="submit"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '<span class="spin"></span> 验证中…' : '登录后台') + '</button></div>';
      html += '</form>';
      html += '<div class="small">' + (CFG.backup ? '备用入口只验证邮箱白名单与账号密码，不启用摄像头。' : '正常入口只验证后端人脸识别与账号密码，并会发送登录通知邮件。') + '</div>';
    } else if (S.stage === 'decoy') {
      html += '<span class="eyebrow">账号注册</span>';
      html += '<h2>注册新账号。</h2>';
      html += '<p class="intro">演示页面：本页面不会上传或保存你填写的用户名、密码、手机号、邮箱；后端只记录打开/提交过的事件元数据。</p>';
      if (S.decoyDone) {
        html += '<div class="note ok">演示提交已记录（没有收集任何真实注册信息）。</div>';
      } else {
        html += '<form class="form" id="decoyForm">';
        html += '<div class="field"><label>Username</label><input name="username" autocomplete="off"></div>';
        html += '<div class="field"><label>Password</label><input name="password" type="password" autocomplete="off"></div>';
        html += '<div class="field"><label>Phone</label><input name="phone" autocomplete="off"></div>';
        html += '<div class="field"><label>Email</label><input name="email" type="email" autocomplete="off"></div>';
        html += '<div class="actions"><button class="primary" type="submit">注册</button></div></form>';
      }
      html += '<button class="linkbtn" data-action="reload-login">返回登录</button>';
    } else if (S.stage === 'error') {
      html += '<span class="eyebrow">连接失败</span>';
      html += '<h2>无法连接安全后端。</h2>';
      html += '<p class="intro">' + esc(S.error || '请稍后重试。') + '</p>';
      html += '<div class="actions"><button class="primary" data-action="recheck">重试</button><a class="btn ghost" href="#" data-action="home">返回首页</a></div>';
    }
    app.innerHTML = html;
  }
  async function bootstrap() {
    S.error = '';
    if (S.stage !== 'pending') { S.stage = 'checking'; }
    S.busy = true; render();
    var res = await api('/security/bootstrap', { purpose: 'admin', backup: CFG.backup });
    S.busy = false;
    var d = res.data || {};
    if (res.status === 0) { S.stage = 'error'; S.error = d.error; render(); return; }
    if (d.status === 'blocked') { redirectHome(); return; }
    if (d.status === 'mismatch') { showDecoy(); return; }
    if (d.status === 'approved') { if (CFG.backup) showLogin(); else showCamera(); return; }
    if (d.status === 'pending') { S.pending = d; S.stage = 'pending'; render(); return; }
    S.stage = 'error'; S.error = d.error || ('后端返回 ' + res.status); render();
  }
  function showCamera() {
    S.stage = 'camera'; S.capture = null; S.faceToken = ''; S.error = ''; S.busy = false; render();
  }
  function showLogin() {
    S.stage = 'login'; S.error = ''; S.attemptsLeft = null; S.busy = false; render();
    setTimeout(function(){ var el = document.getElementById('password'); if (el) el.focus(); }, 40);
  }
  function showDecoy() {
    try {
      var u = new URL(location.href);
      u.searchParams.delete('decoy');
      history.replaceState(null, '', u.pathname + u.search);
    } catch (e) {}
    S.stage = 'decoy'; S.decoyDone = false; S.error = ''; S.capture = null; S.faceToken = ''; S.busy = false;
    api('/security/event', { type: 'decoy_visit' }).catch(function(){});
    render();
  }
  function bytesToBase64(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i += 0x4000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x4000));
    }
    return btoa(bin);
  }
  async function captureFace() {
    if (S.busy) return;
    S.busy = true; S.error = ''; S.capture = null; render();
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        await api('/security/event', { type: 'camera_unavailable', note: 'getUserMedia unavailable' });
        throw new Error('当前浏览器不支持摄像头，无法进行人脸识别。');
      }
      var stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' }, audio: false });
      var video = document.getElementById('video');
      if (!video) { stream.getTracks().forEach(function(t){ t.stop(); }); throw new Error('Video preview unavailable.'); }
      video.srcObject = stream;
      await video.play().catch(function(){});
      await new Promise(function(resolve){ setTimeout(resolve, 450); });
      var canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 240;
      var ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(video, 0, 0, 320, 240);
      stream.getTracks().forEach(function(t){ t.stop(); });
      video.srcObject = null;
      var image = canvas.toDataURL('image/jpeg', 0.72);
      var sample = document.createElement('canvas'); sample.width = 160; sample.height = 120;
      var sctx = sample.getContext('2d'); if (!sctx) throw new Error('Canvas unavailable.');
      sctx.drawImage(canvas, 0, 0, 160, 120);
      var pixels = bytesToBase64(sctx.getImageData(0, 0, 160, 120).data);
      S.capture = { image: image, checking: true, detected: false, stored: false, box: null };
      S.busy = false; render();
      var result = await api('/security/face/verify', { image: image, pixels: pixels, pixelWidth: 160, pixelHeight: 120 });
      var d = result.data || {};
      if (d.status === 'blocked') { redirectHome(); return; }
      if (d.status === 'mismatch') { showDecoy(); return; }
      if (!d.ok) {
        S.capture = { image: image, checking: false, detected: false, stored: false, box: null };
        S.error = d.error || '后端人脸识别验证失败，请重新拍照。';
        render();
        return;
      }
      var detected = Boolean(d.detected && d.faceToken);
      S.faceToken = detected ? d.faceToken : '';
      S.capture = { image: image, checking: false, detected: detected, stored: true, box: d.box || null };
      if (!detected) S.error = '后端未检测到人脸，请正对摄像头后重新拍照。';
      S.busy = false; render();
    } catch (err) {
      S.busy = false; S.capture = null;
      var name = (err && err.name) || '';
      var denied = name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
      await api('/security/event', { type: denied ? 'camera_denied' : 'camera_unavailable', note: ((err && err.message) || 'camera failed').slice(0, 140) });
      S.error = denied ? '你拒绝了摄像头授权，无法完成人脸识别。请允许摄像头权限后重试。' : '摄像头不可用或拍照失败，无法进行人脸识别：' + ((err && err.message) || '');
      render();
    }
  }
  async function submitLogin(event) {
    event.preventDefault();
    if (S.busy) return;
    S.username = (document.getElementById('username').value || '').trim();
    S.password = document.getElementById('password').value || '';
    S.busy = true; S.error = ''; render();
    var res = await api('/security/login', { username: S.username, password: S.password, backup: CFG.backup, faceToken: S.faceToken });
    S.busy = false;
    var d = res.data || {};
    if (d.ok && d.token) {
      var target = CFG.site + '/admin.html#session=' + encodeURIComponent(d.token) + '&device=' + encodeURIComponent(DEV);
      location.replace(target);
      return;
    }
    if (d.status === 'decoy' || d.status === 'mismatch') { showDecoy(); return; }
    if (d.status === 'blocked') { redirectHome(); return; }
    if (d.status === 'face_required') {
      S.faceToken = ''; S.capture = null; S.password = '';
      S.stage = 'camera'; S.error = d.error || '人脸识别验证缺失或已过期，请重新拍照进行人脸识别。';
      render();
      return;
    }
    if (d.status === 'approval_required') { await bootstrap(); return; }
    S.password = '';
    if (d.status === 'wrong') {
      S.attemptsLeft = typeof d.attemptsLeft === 'number' ? d.attemptsLeft : null;
      S.error = d.error || (S.attemptsLeft != null && !CFG.backup ? '账号或密码错误。还剩 ' + S.attemptsLeft + ' 次机会。' : '账号或密码错误。');
    } else {
      S.error = d.error || '登录失败。';
    }
    render();
  }
  async function submitDecoy(event) {
    event.preventDefault();
    var f = event.target;
    var filled = {
      filled_username: Boolean(f.username.value),
      filled_password: Boolean(f.password.value),
      filled_phone: Boolean(f.phone.value),
      filled_email: Boolean(f.email.value)
    };
    var note = 'filled_username=' + filled.filled_username + ' filled_password=' + filled.filled_password + ' filled_phone=' + filled.filled_phone + ' filled_email=' + filled.filled_email;
    await api('/security/event', { type: 'decoy_submit', note: note });
    S.decoyDone = true;
    render();
  }
  app.addEventListener('click', function(e){
    var t = e.target.closest('[data-action]');
    if (!t) return;
    var action = t.getAttribute('data-action');
    if (action === 'recheck') { if (S.stage === 'error') { bootstrap(); } else { bootstrap(); } }
    else if (action === 'capture') { captureFace(); }
    else if (action === 'retake') { S.capture = null; S.faceToken = ''; S.error = ''; render(); }
    else if (action === 'continue') { if (S.capture && S.capture.detected && S.faceToken) showLogin(); }
    else if (action === 'reload-login') { location.replace(CFG.loginUrl); }
    else if (action === 'home') { e.preventDefault(); location.replace(CFG.site || '/'); }
  });
  app.addEventListener('input', function(e){
    if (e.target && e.target.id === 'username') S.username = e.target.value;
    if (e.target && e.target.id === 'password') S.password = e.target.value;
  });
  app.addEventListener('submit', function(e){
    if (e.target && e.target.id === 'loginForm') submitLogin(e);
    else if (e.target && e.target.id === 'decoyForm') submitDecoy(e);
  });
  var qs = new URLSearchParams(location.search);
  if (qs.get('decoy') === '1') {
    showDecoy();
  } else {
    bootstrap();
  }
})();
</script>
</body>
</html>
`
    .replace(/__BACKUP__/g, backup ? 'true' : 'false')
    .replace(/__SITE__/g, JSON.stringify(site))
    .replace(/__LOGIN_URL__/g, JSON.stringify(loginUrl));
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

async function handleArchiveAdmin(request, env, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, request, 405);
  const body = await request.json().catch(() => ({}));
  const check = await verifySession(env, request, body).catch(() => ({ ok: false, reason: 'error' }));
  if (!check.ok) return json({ error: '???????????', reason: check.reason }, request, 401);
  const path = url.pathname;
  const readProfile = async (folder) => {
    const result = await githubGetJsonFile(env, `archive/${folder}/profile.json`).catch(() => null);
    return result && result.data && typeof result.data === 'object' ? result.data : null;
  };
  try {
    if (path === '/admin/archive/list') {
      const security = await readSecurity(env);
      const dir = await githubFetch(env, `archive?ref=${DATA_BRANCH}&t=${Date.now()}`);
      let folders = [];
      if (dir.ok) {
        const items = await dir.json();
        if (Array.isArray(items)) folders = items.filter((item) => item.type === 'dir').map((item) => item.name);
      } else if (dir.status !== 404) {
        throw new Error(`Archive listing failed (${dir.status}).`);
      }
      const profiles = [];
      for (const folder of folders) {
        const profile = (await readProfile(folder)) || { ip: folder, ipFolder: folder, deviceIds: [], ipHash: '' };
        const usersFile = await githubGetJsonFile(env, `archive/${folder}/usernames/usernames.json`).catch(() => null);
        const usernames = Array.isArray(usersFile?.data?.usernames)
          ? [...new Set(usersFile.data.usernames.map((item) => String(item)).filter(Boolean))]
          : [];
        let photoCount = 0;
        try {
          const photosDir = await githubFetch(env, `archive/${folder}/photos?ref=${DATA_BRANCH}&t=${Date.now()}`);
          if (photosDir.ok) {
            const items = await photosDir.json();
            if (Array.isArray(items)) photoCount = items.filter((item) => item.type === 'file' && /\.(jpe?g|png|webp|gif)$/i.test(item.name)).length;
          }
        } catch {
          // ignore photo count errors
        }
        const deviceIds = Array.isArray(profile.deviceIds) ? profile.deviceIds.map((item) => String(item)) : [];
        const ipHash = String(profile.ipHash || '');
        const whitelisted = deviceIds.some((deviceId) =>
          security.whitelist.some((item) => item.deviceId === deviceId && (!ipHash || item.ipHash === ipHash) && !item.revokedAt),
        );
        const blacklisted = deviceIds.some((deviceId) => isBlacklisted(security, deviceId));
        const pending = security.approvals.some(
          (item) =>
            item.status === 'pending' &&
            Date.parse(item.expiresAt) > Date.now() &&
            (deviceIds.includes(item.deviceId) || (ipHash && item.ipHash === ipHash)),
        );
        profiles.push({
          ip: profile.ip || folder,
          ipFolder: folder,
          ipHash,
          deviceIds,
          firstSeen: profile.firstSeen || '',
          lastSeen: profile.lastSeen || '',
          ua: profile.ua || '',
          platform: profile.platform || '',
          timezone: profile.timezone || '',
          usernames,
          usernameCount: usernames.length,
          photoCount,
          whitelisted,
          pending,
          blacklisted,
          canReject: !whitelisted,
        });
      }
      profiles.sort((a, b) => Date.parse(b.lastSeen || 0) - Date.parse(a.lastSeen || 0));
      return json({ ok: true, generatedAt: new Date().toISOString(), profiles }, request, 200, { 'Cache-Control': 'no-store' });
    }
    if (path === '/admin/archive/detail') {
      const folder = cleanText(body?.ipFolder, 80);
      if (!/^[A-Za-z0-9._-]{1,80}$/.test(folder)) return json({ error: 'Invalid archive folder.' }, request, 400);
      const profile = await readProfile(folder);
      if (!profile) return json({ error: 'Archive profile not found.' }, request, 404);
      const usersFile = await githubGetJsonFile(env, `archive/${folder}/usernames/usernames.json`).catch(() => null);
      const usernames = Array.isArray(usersFile?.data?.usernames)
        ? [...new Set(usersFile.data.usernames.map((item) => String(item)).filter(Boolean))]
        : [];
      const photos = [];
      const photosDir = await githubFetch(env, `archive/${folder}/photos?ref=${DATA_BRANCH}&t=${Date.now()}`);
      if (photosDir.ok) {
        const items = await photosDir.json();
        if (Array.isArray(items)) {
          const names = items
            .filter((item) => item.type === 'file' && /\.(jpe?g|png|webp|gif)$/i.test(item.name))
            .map((item) => item.name)
            .sort();
          for (const name of names.slice(-60)) {
            const file = await githubGetJsonFile(env, `archive/${folder}/photos/${name}`).catch(() => null);
            if (!file || !file.base64) continue;
            const lower = name.toLowerCase();
            const mime = lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : lower.endsWith('.gif') ? 'image/gif' : 'image/jpeg';
            photos.push({ name, dataUrl: `data:${mime};base64,${file.base64}` });
          }
        }
      }
      return json({ ok: true, profile, usernames, photos }, request, 200, { 'Cache-Control': 'no-store' });
    }
    if (path === '/admin/archive/block') {
      const folder = cleanText(body?.ipFolder, 80);
      if (!/^[A-Za-z0-9._-]{1,80}$/.test(folder)) return json({ error: 'Invalid archive folder.' }, request, 400);
      const profile = await readProfile(folder);
      const deviceIds = Array.isArray(profile?.deviceIds) ? profile.deviceIds.map((item) => String(item)).filter(Boolean) : [];
      if (!deviceIds.length) return json({ error: 'No device ID saved in this archive profile.' }, request, 400);
      const now = Date.now();
      await mutateSecurity(env, (data) => {
        for (const deviceId of deviceIds) {
          if (!data.blacklist.some((item) => item && item.deviceId === deviceId)) {
            data.blacklist.push({
              deviceId,
              ipHash: String(profile.ipHash || ''),
              ua: String(profile.ua || ''),
              blockedAt: new Date(now).toISOString(),
              reason: 'blocked by admin archive',
            });
          }
          const device = data.devices[deviceId];
          if (device) device.status = 'blocked';
          for (const [hash, sess] of Object.entries(data.sessions || {})) {
            if (sess && sess.deviceId === deviceId) delete data.sessions[hash];
          }
        }
        pushEvent(data, 'archive_blocked', { deviceId: deviceIds[0], ipHash: String(profile.ipHash || ''), detail: folder });
        return trimSecurity(data);
      }, 'chore(security): archive block device');
      return json({ ok: true, blocked: deviceIds.length }, request, 200, { 'Cache-Control': 'no-store' });
    }
    if (path === '/admin/archive/reject') {
      const folder = cleanText(body?.ipFolder, 80);
      if (!/^[A-Za-z0-9._-]{1,80}$/.test(folder)) return json({ error: 'Invalid archive folder.' }, request, 400);
      const profile = await readProfile(folder);
      const deviceIds = Array.isArray(profile?.deviceIds) ? profile.deviceIds.map((item) => String(item)) : [];
      const ipHash = String(profile?.ipHash || '');
      let rejected = 0;
      const now = Date.now();
      await mutateSecurity(env, (data) => {
        for (const approval of data.approvals || []) {
          if (
            approval.status === 'pending' &&
            (deviceIds.includes(approval.deviceId) || (ipHash && approval.ipHash === ipHash))
          ) {
            approval.status = 'denied';
            approval.decidedAt = new Date(now).toISOString();
            rejected += 1;
          }
        }
        if (rejected > 0) {
          pushEvent(data, 'archive_rejected', { deviceId: deviceIds[0] || '', ipHash, detail: `${folder} (${rejected})` });
          return trimSecurity(data);
        }
        return data;
      }, 'chore(security): archive reject whitelist request');
      return json({ ok: true, rejected }, request, 200, { 'Cache-Control': 'no-store' });
    }
    return json({ error: 'Not found.' }, request, 404);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Archive request failed.' }, request, 500);
  }
}

async function handleNetease(request, env, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, request, 405);
  const body = await request.json().catch(() => ({}));
  const check = await verifySession(env, request, body).catch(() => ({ ok: false, reason: 'error' }));
  if (!check.ok) return json({ error: '???????????', reason: check.reason }, request, 401);
  const path = url.pathname;
  const neteaseBase = (env.NETEASE_API_BASE || 'https://music.163.com').replace(/\/+$/, '');
  try {
    if (path === '/admin/netease/status') {
      const secrets = await getSecrets(env);
      const netease = secrets?.netease || {};
      return json({
        ok: true,
        loggedIn: Boolean(netease.cookie),
        account: {
          nickname: netease.nickname || netease.accountName || '',
          userId: netease.userId || '',
          avatarUrl: netease.avatarUrl || '',
        },
        updatedAt: netease.updatedAt || '',
      }, request, 200, { 'Cache-Control': 'no-store' });
    }
    if (path === '/admin/netease/qr/create') {
      const response = await fetch(`${neteaseBase}/api/login/qrcode/unikey?type=1`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Referer: 'https://music.163.com/',
          Origin: 'https://music.163.com',
          'User-Agent': NETEASE_UA,
        },
        body: 'type=1',
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.code !== 200 || !payload?.unikey) {
        return json({ ok: false, error: '?????????????????' }, request, 502);
      }
      return json({
        ok: true,
        key: payload.unikey,
        url: `https://music.163.com/login?codekey=${encodeURIComponent(payload.unikey)}`,
      }, request, 200, { 'Cache-Control': 'no-store' });
    }
    if (path === '/admin/netease/qr/poll') {
      const key = cleanText(body?.key, 128);
      if (!/^[a-zA-Z0-9_-]{8,128}$/.test(key)) return json({ error: 'Invalid QR key.' }, request, 400);
      const response = await fetch(`${neteaseBase}/api/login/qrcode/client/login?key=${encodeURIComponent(key)}&type=1`, {
        headers: {
          Referer: 'https://music.163.com/',
          'User-Agent': NETEASE_UA,
          Accept: 'application/json',
        },
      });
      const payload = await response.json().catch(() => null);
      const code = Number(payload?.code || 0);
      if (code === 801) return json({ ok: true, code, status: 'waiting' }, request, 200, { 'Cache-Control': 'no-store' });
      if (code === 802) return json({ ok: true, code, status: 'scanned' }, request, 200, { 'Cache-Control': 'no-store' });
      if (code === 800) return json({ ok: false, code, status: 'expired' }, request, 200, { 'Cache-Control': 'no-store' });
      if (code !== 803) {
        return json({ ok: false, code, status: 'error', error: payload?.message || '??????????' }, request, 200, { 'Cache-Control': 'no-store' });
      }
      const pairs = extractCookiePairs(response.headers);
      const cookie = [...pairs.entries()].map(([name, value]) => `${name}=${value}`).join('; ');
      if (!pairs.has('MUSIC_U') && !pairs.has('MUSIC_A')) {
        return json({ ok: false, code, status: 'error', error: '???????? Cookie?????' }, request, 502);
      }
      const account = (await fetchNeteaseAccount(cookie, neteaseBase)) || { userId: '', nickname: '', avatarUrl: '' };
      const savedAt = new Date().toISOString();
      await mutateDataFile(
        env,
        'secrets.json',
        () => ({ version: 1, updatedAt: savedAt }),
        (data) => ({
          ...data,
          updatedAt: savedAt,
          netease: {
            ...(data.netease || {}),
            cookie,
            accountName: account.nickname || data.netease?.accountName || '',
            accountUrl: account.userId
              ? `https://music.163.com/#/user/home?id=${account.userId}`
              : data.netease?.accountUrl || '',
            nickname: account.nickname || '',
            userId: account.userId || '',
            avatarUrl: account.avatarUrl || '',
            updatedAt: savedAt,
          },
        }),
        'chore(netease): save QR login cookie',
      );
      secretsCache = { value: null, at: 0 };
      return json({ ok: true, code, status: 'success', loggedIn: true, account, updatedAt: savedAt }, request, 200, { 'Cache-Control': 'no-store' });
    }
    if (path === '/admin/netease/logout') {
      const savedAt = new Date().toISOString();
      await mutateDataFile(
        env,
        'secrets.json',
        () => ({ version: 1, updatedAt: savedAt }),
        (data) => ({
          ...data,
          updatedAt: savedAt,
          netease: {
            ...(data.netease || {}),
            cookie: '',
            nickname: '',
            userId: '',
            avatarUrl: '',
            updatedAt: savedAt,
          },
        }),
        'chore(netease): clear QR login cookie',
      );
      secretsCache = { value: null, at: 0 };
      return json({ ok: true, loggedIn: false }, request, 200, { 'Cache-Control': 'no-store' });
    }
    return json({ error: 'Not found.' }, request, 404);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'NetEase login failed.' }, request, 500);
  }
}

const UPLOAD_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

async function handleUploads(request, env, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'Method not allowed.' }, request, 405);
  }
  let rel = '';
  try {
    rel = decodeURIComponent(url.pathname.slice('/uploads/'.length));
  } catch {
    return json({ error: 'Not found.' }, request, 404);
  }
  if (!rel || rel.includes('..') || rel.startsWith('/') || !/^[A-Za-z0-9._\/-]+$/.test(rel)) {
    return json({ error: 'Not found.' }, request, 404);
  }
  try {
    const encodedPath = rel.split('/').map((part) => encodeURIComponent(part)).join('/');
    const response = await githubFetch(env, `uploads/${encodedPath}?ref=${DATA_BRANCH}&t=${Date.now()}`);
    if (response.status === 404) {
      return new Response('Not found', { status: 404, headers: corsHeaders(request) });
    }
    if (!response.ok) {
      return json({ error: `Upload read failed (${response.status}).` }, request, 502);
    }
    const payload = await response.json();
    const binary = atob(String(payload.content || '').replace(/\s/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const ext = (rel.split('.').pop() || '').toLowerCase();
    const headers = {
      ...corsHeaders(request),
      'Content-Type': UPLOAD_MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    };
    return new Response(request.method === 'HEAD' ? null : bytes, { status: 200, headers });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Upload read failed.' }, request, 502);
  }
}

async function handleMetingProxy(request, env, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  const base = (env.METING_ORIGIN || 'https://keenran-meting.keenranlee.workers.dev').replace(/\/+$/, '');
  const suffix = url.pathname.slice('/meting'.length) || '/';
  const target = `${base}${suffix}${url.search}`;
  const headers = new Headers(request.headers);
  headers.delete('Host');
  const init = { method: request.method, headers, redirect: 'manual' };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.arrayBuffer();
  try {
    const upstream = await fetch(target, init);
    const out = new Headers(upstream.headers);
    const cors = corsHeaders(request);
    for (const [key, value] of Object.entries(cors)) out.set(key, value);
    out.set('Cache-Control', upstream.headers.get('Cache-Control') || 'no-store');
    return new Response(upstream.body, { status: upstream.status, headers: out });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Meting proxy failed.' }, request, 502);
  }
}

async function handleAdminGithub(request, env, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  const check = await verifySession(env, request, null).catch(() => ({ ok: false, reason: 'error' }));
  if (!check.ok) {
    return json({ message: 'Security session required or session IP mismatch.' }, request, 401);
  }
  const token = env.GITHUB_API_TOKEN || env.DATA_GITHUB_TOKEN;
  if (!token) return json({ message: 'GITHUB_API_TOKEN is not configured in the Worker backend.' }, request, 500);
  const prefix = '/admin/github';
  const targetPath = url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) || '/' : '/';
  const target = `https://api.github.com${targetPath}${url.search}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: request.headers.get('Accept') || 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'keenranlee-security-proxy',
  };
  if (request.headers.get('Content-Type')) headers['Content-Type'] = request.headers.get('Content-Type');
  const init = { method: request.method, headers };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.text();
  const upstream = await fetch(target, init);
  const responseHeaders = {
    ...corsHeaders(request),
    'Content-Type': upstream.headers.get('Content-Type') || 'application/json',
    'Cache-Control': 'no-store',
  };
  const text = await upstream.text();
  return new Response(text, { status: upstream.status, headers: responseHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = url.origin;
    const site = cleanSite(env.SITE_URL);

    if ((url.pathname === '/login' || url.pathname === '/backup') && request.method === 'GET') {
      return handleLoginPage(request, env, url);
    }

    if (url.pathname.startsWith('/security/')) {
      return handleSecurity(request, env, url);
    }

    if (url.pathname.startsWith('/uploads/')) {
      return handleUploads(request, env, url);
    }

    if (url.pathname === '/meting' || url.pathname.startsWith('/meting/')) {
      return handleMetingProxy(request, env, url);
    }

    if (url.pathname.startsWith('/admin/archive/')) {
      return handleArchiveAdmin(request, env, url);
    }

    if (url.pathname.startsWith('/admin/netease/')) {
      return handleNetease(request, env, url);
    }

    if (url.pathname.startsWith('/admin/github/')) {
      return handleAdminGithub(request, env, url);
    }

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
        resend: Boolean(env.RESEND_API_KEY),
        security: true,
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
