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
- A journal-style blog with featured posts, tags, search, reading progress, TOC, KaTeX, Mermaid and copyable code.
- A private studio with direct editing on the rendered article, a unified image / video / attachment inserter, Word (`.docx`) import and site/music settings.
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
- `site.json` — social channels, NetEase playlists and account settings
- `uploads/` — studio-uploaded images, video, audio and attachments
- `_src/` — source code

Then commit and push. GitHub Pages serves the `main` branch root at `keenranlee.github.io`.

## Content and publishing

Published posts live in `posts.json` at the repository root. Site channels and the NetEase music shelf live in `site.json`. Both files are edited in the hidden studio through the GitHub Contents API.

To publish from the studio, paste a **fine-grained GitHub token** for this repository with **Contents: Read and write** in Settings. The token is stored only in the browser and is never committed to this repository.

The editor supports:

- three independent language versions per note
- direct editing on the rendered preview, then converting it back to Markdown
- image, video and arbitrary attachment insertion at the cursor
- Butterfly Markdown import and Word `.docx` conversion
- local autosave, exported Butterfly `.md`, and one-click publish

> This is a static site. The studio's password gate is a convenience layer, not server-grade authentication. Treat the GitHub token as the real publishing key. Never commit personal access tokens, `.env` files or passwords.

## Social links

GitHub, Bilibili and email are live. X and TikTok are intentionally left blank until the exact handles are confirmed. The NetEase account and playlists can be edited in **Site & music** in the studio.

## Archive

The previous CyberSpace version of the site is preserved on the `legacy-v1` branch.

---

Hand-built with curiosity, coffee and an unreasonable number of `console.log`s.
