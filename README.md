# Keenran / Signal

A trilingual (English + Cantonese + Simplified Mandarin) personal website, notebook and private studio for **Keenran Lee / 李鍵宏**.

**Live:** [keenranlee.github.io](https://keenranlee.github.io)  
**Email:** [keenranlee@yeah.net](mailto:keenranlee@yeah.net)  
**GitHub:** [@keenranlee](https://github.com/keenranlee)  
**Bilibili:** [541864556](https://space.bilibili.com/541864556)

> The old `keenran.top` custom domain currently has no DNS record, so GitHub Pages is served from the default `keenranlee.github.io` address. The old design is archived on `legacy-v1`.

## What is in here?

- Editorial single-page portfolio with a WebGL shader, custom cursor, three languages and a dark/light theme.
- Hero, about bento, learning journey, toolbox, live GitHub work, an interactive playground and a skyline of small widget toys.
- NetEase Cloud Music widget, a browser drum machine and a daily signal — the music shelf is configurable from the studio.
- A journal-style blog with a pinned-note carousel, tags, search, reading progress, TOC, KaTeX, Mermaid and copyable code.
- Editable contact channels: add, remove and reorder GitHub, X, Bilibili, TikTok, email or any custom link.
- A private studio with direct editing on the rendered article, local cover upload, a unified image / video / attachment inserter, Word (`.docx`) drag-and-drop import, one-click AI translation and site/music settings.
- Optional GitHub device-flow sign-in and a private `studio-private` repository for translation secrets and other non-public data.
- The published site is built into the repository root; the React/TypeScript source lives in `_src/`.

## Stack

`React` · `TypeScript` · `Vite` · `Framer Motion` · raw `WebGL` · `marked` · `DOMPurify` · `KaTeX` · `Mermaid` · `highlight.js` · `mammoth` · `turndown`

## Local development

```bash
cd _src
npm install
npm run dev
```

The preview is at `http://127.0.0.1:5173`.

## Build and deploy

```bash
cd _src
npm run deploy
```

`npm run deploy` builds the site and copies the production output to the repository root, preserving:

- `posts.json` — the published notebook content
- `site.json` — contact channels, NetEase playlists and account settings
- `oauth.json` — public GitHub OAuth Client ID and Worker URL
- `uploads/` — studio-uploaded images, video, audio and attachments
- `_src/` — source code

Then commit and push. GitHub Pages serves the `main` branch root at `keenranlee.github.io`.

## Content and publishing

Published posts live in `posts.json` at the repository root. Site channels and the NetEase music shelf live in `site.json`. Both files are edited in the hidden studio through the GitHub Contents API.

To publish from the studio, either sign in with GitHub or paste a **fine-grained GitHub token** for this repository with **Contents: Read and write** in Settings. The token is stored only in the browser and is never committed to this repository.

The editor supports:

- three independent language versions per note
- one-click AI translation into the other two languages (DeepSeek or any OpenAI-compatible endpoint)
- direct editing on the rendered preview, then converting it back to Markdown
- local cover image upload, plus image, video and arbitrary attachment insertion at the cursor
- Butterfly Markdown import and Word `.docx` conversion — including drag-and-drop directly onto the editor
- local autosave, exported Butterfly `.md`, and one-click publish

### GitHub sign-in

Normal studio access is **GitHub-only**. Only the `@keenranlee` account is
allowed; any other account is sent back to the public homepage. The password
form is no longer shown by default. A hidden emergency form remains at
`/admin.html?password=1` until OAuth is configured; remove it once GitHub login
is working.

GitHub requires a client secret to exchange an OAuth code, so the repo includes
a tiny Cloudflare Worker proxy in `_src/oauth-worker/`. Create a GitHub OAuth
App, set its callback URL to `https://your-worker.workers.dev/callback`, deploy
the Worker with the Client ID + Secret, then put the public Client ID and Worker
URL into `oauth.json` (or use the setup panel on the login screen). After that,
clicking **Continue with GitHub** redirects to GitHub, you authorise once, and
come back signed in. No code is typed.

The Worker only forwards the two device-flow requests; it stores no tokens and
needs no client secret. See `_src/oauth-worker/README.md` for the exact steps.

### Private data

The translation API key can be saved to the private `keenranlee/studio-private`
repository. The admin reads it into memory on demand with the GitHub token; it
is not written to localStorage when the private repo is reachable. The public
site never fetches this repository.

A NetEase session cookie can also be stored there from **Site & music**. Public
playlists already play for every visitor through the official iframe. To let
visitors play through the owner's VIP account, deploy a Meting-API-Serverless
Worker with `NETEASE_COOKIE_1` and paste its `/api` URL into **Meting / NetEase
API URL** in the studio; the widget then switches from the public iframe to the
private-account player. Sharing a VIP cookie has account and terms-of-service
risks, so keep `METING_TOKEN` and the referrer allow-list configured.

> This is a static site. The studio's password gate is a convenience layer, not server-grade authentication. Treat the GitHub token as the real publishing key. Never commit personal access tokens, `.env` files or passwords.

## Social links

GitHub, X, Bilibili, TikTok and email are live (`@keenranlee` on both X and TikTok). Add, remove and reorder contact channels in **Site & music** in the studio; the same order is used in the hero, contact card and footer. The NetEase account and playlists live in the same panel.

## Archive

The previous CyberSpace version of the site is preserved on the `legacy-v1` branch.

---

Hand-built with curiosity, coffee and an unreasonable number of `console.log`s.
