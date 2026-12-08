# Keenran / Signal

A bilingual (English + Cantonese) personal website, notebook and private studio for **Keenran Lee / 李鍵宏**.

**Live:** [keenranlee.github.io](https://keenranlee.github.io)  
**Email:** [keenranlee@yeah.net](mailto:keenranlee@yeah.net)  
**GitHub:** [@keenranlee](https://github.com/keenranlee)

> The old `keenran.top` custom domain currently has no DNS record, so GitHub Pages is served from the default `keenranlee.github.io` address. The old design is archived on `legacy-v1`.

## What is in here?

- Editorial single-page portfolio with a WebGL shader, custom cursor, bilingual copy and a dark/light theme.
- A journal-style blog with featured posts, tags, search, reading progress, TOC, KaTeX, Mermaid and copyable code.
- A private studio for writing posts, importing Butterfly Markdown, uploading images and publishing through the GitHub API.
- The published site is built into the repository root; the React/TypeScript source lives in `_src/`.

## Stack

`React` · `TypeScript` · `Vite` · `Framer Motion` · raw `WebGL` · `marked` · `DOMPurify` · `KaTeX` · `Mermaid` · `highlight.js`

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
- `uploads/` — images uploaded from the studio
- `_src/` — source code

Then commit and push. GitHub Pages is configured to serve the `main` branch root at `keenranlee.github.io`.

## Content and publishing

Published posts live in `posts.json` at the repository root. The hidden studio edits this file through the GitHub Contents API.

To publish from the studio, paste a **fine-grained GitHub token** for this repository with **Contents: Read and write** in Settings. The token is stored only in the browser and is never committed to this repository.

> This is a static site. The studio's password gate is a convenience layer, not server-grade authentication. Treat the GitHub token as the real publishing key. Never commit personal access tokens, `.env` files or passwords.

## Social links

GitHub and email are live. X, Bilibili and TikTok are intentionally left unlinked until the exact handles are confirmed; the icon slots are already designed and ready.

## Archive

The previous CyberSpace version of the site is preserved on the `legacy-v1` branch.

---

Hand-built with curiosity, coffee and an unreasonable number of `console.log`s.
