import { Marked, type Tokens } from 'marked';
import markedKatex from 'marked-katex-extension';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import 'katex/dist/katex.min.css';
import { slugify } from '@/lib/utils';
import { backendBaseSync } from '@/lib/backend';

export interface TocItem {
  id: string;
  text: string;
  level: number;
}

export interface RenderedMarkdown {
  html: string;
  toc: TocItem[];
}

let mermaidModule: Promise<typeof import('mermaid')> | null = null;

function getMermaid() {
  if (!mermaidModule) mermaidModule = import('mermaid');
  return mermaidModule;
}

function uniqueId(base: string, used: Map<string, number>) {
  const safe = base || 'section';
  const count = used.get(safe) ?? 0;
  used.set(safe, count + 1);
  return count === 0 ? safe : `${safe}-${count + 1}`;
}

function sanitize(html: string) {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, mathMl: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'link', 'meta'],
    FORBID_ATTR: ['srcdoc'],
    ADD_TAGS: ['video', 'source', 'audio'],
    ADD_ATTR: [
      'target',
      'rel',
      'loading',
      'decoding',
      'align',
      'controls',
      'preload',
      'poster',
      'playsinline',
      'loop',
      'muted',
      'download',
    ],
  });
}

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const toc: TocItem[] = [];
  const used = new Map<string, number>();
  const marked = new Marked();
  marked.use(
    markedKatex({
      throwOnError: false,
      nonStandard: true,
    }),
  );

  marked.use({
    renderer: {
      heading(this: { parser: { parseInline: (tokens: Tokens.Generic[]) => string } }, token: Tokens.Heading) {
        const inner = this.parser.parseInline(token.tokens);
        const plain = inner.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim();
        const id = uniqueId(slugify(plain), used);
        if (token.depth >= 2 && token.depth <= 3) {
          toc.push({ id, text: plain, level: token.depth });
        }
        return `<h${token.depth} id="${id}">${inner}<a class="heading-anchor" href="#${id}" aria-label="Link to ${plain.replace(/"/g, '&quot;')}">#</a></h${token.depth}>`;
      },
    },
  });

  const base = backendBaseSync();
  const source = base
    ? markdown.replace(/(^|[^A-Za-z0-9:.])\/uploads\//g, (_match, prefix: string) => `${prefix}${base}/uploads/`)
    : markdown;
  const raw = marked.parse(source, { async: false, gfm: true }) as string;
  return { html: sanitize(raw), toc };
}

interface EnhanceOptions {
  copyLabel: string;
  copiedLabel: string;
  mermaidError?: string;
}

export async function enhanceArticle(element: HTMLElement, options: EnhanceOptions): Promise<() => void> {
  let cancelled = false;

  element.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
    const href = anchor.getAttribute('href') ?? '';
    if (/^(https?:)?\/\//.test(href) && !href.includes('keenran.top') && !href.includes('keenranlee.github.io')) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    if (/^#/.test(href)) anchor.classList.add('anchor-link');
  });

  element.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    img.loading = 'lazy';
    img.decoding = 'async';
  });

  element.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
    if (!table.parentElement?.classList.contains('table-scroll')) {
      const wrapper = document.createElement('div');
      wrapper.className = 'table-scroll';
      table.parentElement?.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    }
  });

  element.querySelectorAll<HTMLPreElement>('pre').forEach((pre) => {
    if (pre.closest('.code-shell')) return;
    const code = pre.querySelector('code');
    if (!code) return;

    const shell = document.createElement('div');
    shell.className = 'code-shell';
    pre.parentNode?.insertBefore(shell, pre);
    shell.appendChild(pre);

    if (!code.classList.contains('language-mermaid') && !code.classList.contains('mermaid')) {
      try {
        hljs.highlightElement(code);
      } catch {
        // highlight.js can be picky about partial code blocks
      }
    }

    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'code-copy';
    copy.textContent = options.copyLabel;
    copy.setAttribute('aria-label', options.copyLabel);
    copy.addEventListener('click', async () => {
      await navigator.clipboard.writeText(code.textContent ?? '');
      copy.textContent = options.copiedLabel;
      copy.classList.add('is-copied');
      window.setTimeout(() => {
        copy.textContent = options.copyLabel;
        copy.classList.remove('is-copied');
      }, 1600);
    });
    shell.appendChild(copy);
  });

  const mermaidBlocks = [...element.querySelectorAll<HTMLElement>('pre code.language-mermaid, pre code.mermaid')];
  if (mermaidBlocks.length) {
    try {
      const mermaid = (await getMermaid()).default;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: document.documentElement.dataset.theme === 'light' ? 'neutral' : 'dark',
        fontFamily: 'Space Grotesk Variable, sans-serif',
        themeVariables: {
          primaryColor: '#b8c7e6',
          primaryTextColor: '#0a0b0e',
          lineColor: '#d3b9d9',
          tertiaryColor: '#141722',
        },
      });
      for (let index = 0; index < mermaidBlocks.length; index++) {
        if (cancelled) return () => undefined;
        const code = mermaidBlocks[index];
        const source = code.textContent ?? '';
        const host = document.createElement('div');
        host.className = 'mermaid-host';
        code.closest<HTMLElement>('.code-shell')?.replaceWith(host);
        try {
          const { svg } = await mermaid.render(`mermaid-${Date.now()}-${index}`, source);
          host.innerHTML = svg;
        } catch {
          host.innerHTML = `<p class="mermaid-error">${options.mermaidError ?? 'Diagram could not be rendered.'}</p>`;
        }
      }
    } catch {
      // Mermaid is optional; the rest of the article should still work.
    }
  }

  return () => {
    cancelled = true;
  };
}
