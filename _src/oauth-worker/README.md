# GitHub OAuth proxy for the studio

The studio uses the normal GitHub **redirect** flow: click “Continue with GitHub”,
approve on github.com, and come back signed in. No device code is typed.

GitHub requires a client secret to exchange the temporary `code`, so a browser-only
static page cannot do this safely. This Worker performs the exchange server-side and
redirects the token back to the site in a URL fragment (never sent to the Worker or
GitHub Pages logs). The token is then stored in the browser exactly like the old PAT.

## 1. Create a GitHub OAuth App

1. GitHub → Settings → Developer settings → OAuth Apps → **New OAuth App**
2. Name: `Keenran Studio`
3. Homepage URL: `https://keenranlee.github.io/`
4. **Redirect URIs** → **Add redirect URI**: `https://YOUR-WORKER.workers.dev/callback`
   (GitHub's 2026 UI uses “Redirect URIs”, not the old “Authorization callback URL” label;
   if the creation form only shows name/homepage, register the app and add the Redirect URI
   in the app settings page afterwards.)
5. Create the app, then copy the **Client ID** and **Client Secret**.

## 2. Deploy this Worker

### Cloudflare dashboard

1. Cloudflare → Workers & Pages → Create → Worker.
2. Paste `worker.js` into the editor and deploy.
3. Copy the Worker URL, for example `https://keenran-oauth.your-name.workers.dev`.

### Wrangler

```bash
cd _src/oauth-worker
npx wrangler deploy
```

## 3. Add Worker variables

In Cloudflare → Worker → Settings → Variables and Secrets:

| Name | Value |
| --- | --- |
| `GITHUB_CLIENT_ID` | the OAuth App Client ID |
| `GITHUB_CLIENT_SECRET` | the OAuth App Client Secret (Secret) |
| `SITE_URL` | `https://keenranlee.github.io` (optional) |
| `DEEPSEEK_API_KEY` | DeepSeek API key for `/translate` (Secret, optional) |
| `DEEPSEEK_MODEL` | `deepseek-flash` (optional; defaults to this) |
| `DEEPSEEK_ENDPOINT` | `https://api.deepseek.com/chat/completions` (optional) |

The same Worker also exposes `POST /translate` (CORS-limited to
`https://keenranlee.github.io`). When `oauth.json` has a `proxyUrl`, the studio
sends translation requests there instead of calling DeepSeek from the browser,
so the key stays in Cloudflare and the user never needs to fill an API endpoint
in Settings.

The callback URL shown by `/health` must match a Redirect URI in the GitHub
OAuth App exactly (scheme, host and `/callback` path).

## 4. Connect the studio

Either edit `oauth.json` at the repository root:

```json
{
  "clientId": "Iv1.your-client-id",
  "proxyUrl": "https://keenran-oauth.your-name.workers.dev"
}
```

…or open `/admin.html`, click **Set up GitHub login**, and paste the two values
(stored only in that browser). The Client ID and Worker URL are public
configuration, not secrets; the client secret lives only in the Worker.

## Security notes

- `MUSIC_U` / OAuth tokens are never written to the Worker.
- The OAuth `state` is stored in an HttpOnly cookie and checked on callback.
- The token is returned in a URL fragment and immediately moved into browser
  storage; the fragment is cleared from the address bar.
- Only the `@keenranlee` GitHub account is allowed into the studio.
