---
title: How this site breathes
excerpt: A field note on WebGL auroras, page transitions, a hand-rolled blog, and the tiny details that make a website feel alive.
---

This site is a playground disguised as a homepage.

Under the clean type and the polite spacing, there is a full-screen fragment shader, a particle field you can draw on, a bilingual blog engine, and an admin studio that commits new notes directly to GitHub. It is, objectively, too much. That is the brief.

## Motion with a reason

I like animation, but not animation as decoration. The good kind does three jobs: it tells you where something came from, shows you what changed, and gives an interface a pulse.

The hero title rises line by line. Cards tilt a few degrees under the cursor and return when you leave. The blog cover morphs into the article cover using the browser's View Transitions API, so the page feels continuous instead of replaced. Theme changes reveal outward from the button you clicked. None of it is essential, but the whole thing feels more like a physical object.

The tiny easing curve matters:

$$
\text{easeOutCubic}(t) = 1 - (1 - t)^3
$$

Small numbers, big difference. A 650ms cubic ease can make a cheap transition feel considered.

## A very small aurora

The background is a fragment shader drawn on a WebGL canvas. It layers four octaves of simplex-ish noise, bends the result around the pointer, and mixes three accent colours with the page theme. There is no Three.js — just a fullscreen triangle, a vertex shader, and about 80 lines of GLSL.

The loop is deliberately boring:

```ts
let raf = 0;
const start = performance.now();

function frame(now: number) {
  const time = (now - start) * 0.001;
  gl.uniform1f(timeLocation, time);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  raf = requestAnimationFrame(frame);
}
```

It pauses when the tab is hidden, slows to a still frame when `prefers-reduced-motion` is on, and falls back to a CSS gradient if WebGL is unavailable. A fancy background should never be the reason a page fails.

## The notebook

The blog is a tiny static publishing pipeline. Posts live in a single `posts.json`; the site fetches it, renders Markdown with `marked`, sanitises it with DOMPurify, and highlights code on the client. The admin studio can import Butterfly-style Markdown, preview it, and publish by committing the JSON through the GitHub API.

```mermaid
flowchart LR
  A[Markdown] --> B[marked]
  B --> C[DOMPurify]
  C --> D[Article]
  E[Admin studio] --> F[GitHub API]
  F --> G[posts.json]
  G --> D
```

Extensions are supported where they earn their keep: KaTeX for equations, Mermaid for diagrams, highlight.js for code, and a copy button on every block.

| Layer | Choice | Why |
| --- | --- | --- |
| Build | Vite + React + TypeScript | Fast, boring, reliable |
| Motion | Framer Motion + CSS | The right tool for each moment |
| Background | Raw WebGL | No dependency for one shader |
| Content | JSON + Markdown | Easy to commit from anywhere |

## The boring important bits

Accessibility is not a feature you add at the end. Every interactive thing is reachable with a keyboard. The site has visible focus rings, a skip link, semantic landmarks, and a genuine reduced-motion mode. The custom cursor disappears on touch devices. The page still works if the GitHub API is asleep.

Performance is part of the design too. The shader resolution is capped, Mermaid and the admin bundle only load when needed, fonts are self-hosted with `font-display: swap`, and the blog has a local cache so navigation feels instant.

## Still building

The best thing about a personal site is that it never has to be finished. There are already more experiments waiting: a proper archive, RSS, view transitions for filters, maybe a tiny synthesiser in the playground.

For now, this is enough: a place that feels alive, loads fast, and has a very hidden studio in the back.

> A website is a conversation between the person who made it and the person who happens to be passing by.

Thanks for passing by.
