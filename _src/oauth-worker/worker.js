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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = url.origin;
    const site = cleanSite(env.SITE_URL);
    const clientId = env.GITHUB_CLIENT_ID;
    const clientSecret = env.GITHUB_CLIENT_SECRET;

    if (url.pathname === '/health') {
      return Response.json({
        ok: Boolean(clientId && clientSecret),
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
