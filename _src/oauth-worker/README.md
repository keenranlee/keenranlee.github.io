# GitHub OAuth proxy for the studio

GitHub's device-flow endpoints do not allow browser CORS, so the studio needs a
tiny proxy. This Worker only forwards two POST requests to GitHub; it does not
store tokens and does not need a client secret.

## 1. Create a GitHub OAuth App

1. GitHub → Settings → Developer settings → OAuth Apps → **New OAuth App**
2. Name: `Keenran Studio`
3. Homepage URL: `https://keenranlee.github.io/`
4. Authorization callback URL: `https://keenranlee.github.io/admin.html`
   (device flow does not use this, but GitHub requires a URL)
5. Create the app, then open it and enable **Device flow**.
6. Copy the **Client ID** (not the client secret).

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

If your site uses another domain, add it to `ALLOWED_ORIGINS` in `worker.js`
before deploying.

## 3. Connect the studio

Either edit `oauth.json` at the repository root:

```json
{
  "clientId": "Iv1.your-client-id",
  "proxyUrl": "https://keenran-oauth.your-name.workers.dev"
}
```

…or open `/admin.html`, click **Set up GitHub login**, and paste the two values
(stored only in that browser). The Client ID and Worker URL are public
configuration, not secrets.

## How it works

The studio asks the Worker for a device code, shows the short code, and polls
the Worker until GitHub returns an access token. The token is stored in the
browser exactly like the previous fine-grained PAT, but you no longer have to
create a new PAT on every device.

The OAuth token requests the `repo` and `read:user` scopes. `repo` is required
only if the studio should read/write a private data repository. If you only
need public publishing, change the scope in `src/admin/oauth.ts` to
`public_repo read:user`.
