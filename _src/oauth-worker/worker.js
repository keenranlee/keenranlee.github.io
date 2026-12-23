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
  const recipients = [...new Set(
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
        { env },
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

    if (method === 'POST' && path === '/data/comments') {
      const body = await request.json().catch(() => null);
      const slug = String(body?.slug ?? '').trim();
      const qq = String(body?.qq ?? '').trim();
      const nickname = String(body?.nickname ?? '').trim().slice(0, 24);
      const message = String(body?.message ?? '').trim().slice(0, 500);
      if (!SLUG_RE.test(slug)) return json({ error: 'Invalid post slug.' }, request, 400);
      if (qq && !QQ_RE.test(qq)) return json({ error: 'Enter a valid QQ number or leave it blank.' }, request, 400);
      if (!message) return json({ error: 'Comment cannot be empty.' }, request, 400);
      const entry = {
        id: makeId('cmt'),
        slug,
        qq: qq || undefined,
        nickname: nickname || undefined,
        avatar: qq ? qqAvatar(qq) : undefined,
        message,
        createdAt: new Date().toISOString(),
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
        'feat(comments): new blog comment',
      );
      const secrets = await getSecrets(env).catch(() => ({}));
      await notifyEmail(
        secrets,
        `[Keenran Site] 新评论：${slug}`,
        `${nickname || qq || '匿名访客'}${qq ? ` (QQ ${qq})` : ''}\n\n${message}\n\n${entry.createdAt}\n文章: ${slug}`,
        { env },
      );
      return json({ ok: true, comment: entry }, request);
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
  const ipHash = await ipHashFor(env, request);
  const meta = clientMeta(request, body);
  const uaHash = await sha256Hex(meta.ua || 'unknown');
  return { now, deviceId, ipHash, meta, uaHash };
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
    const next = result.purpose === 'recovery' ? `${site}/admin.html?recovery=1` : `${site}/admin.html?security=approved`;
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
      const { now, deviceId, ipHash, meta, uaHash } = ctx;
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
      const { now, deviceId, ipHash, meta, uaHash } = ctx;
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

    if (url.pathname.startsWith('/security/')) {
      return handleSecurity(request, env, url);
    }

    if (url.pathname.startsWith('/uploads/')) {
      return handleUploads(request, env, url);
    }

    if (url.pathname === '/meting' || url.pathname.startsWith('/meting/')) {
      return handleMetingProxy(request, env, url);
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
