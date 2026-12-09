import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

const turndown = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  fence: '```',
  emDelimiter: '*',
  strongDelimiter: '**',
});

turndown.use(gfm);

turndown.addRule('video', {
  filter: ['video'],
  replacement: (_content, node) => {
    const video = node as HTMLVideoElement;
    const source = video.currentSrc || video.getAttribute('src') || video.querySelector('source')?.getAttribute('src') || '';
    const poster = video.getAttribute('poster');
    return `\n\n<video controls${poster ? ` poster="${poster}"` : ''} src="${source}"></video>\n\n`;
  },
});

turndown.addRule('audio', {
  filter: ['audio'],
  replacement: (_content, node) => {
    const audio = node as HTMLAudioElement;
    const source = audio.currentSrc || audio.getAttribute('src') || audio.querySelector('source')?.getAttribute('src') || '';
    return `\n\n<audio controls src="${source}"></audio>\n\n`;
  },
});

export function htmlToMarkdown(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('.heading-anchor, .code-copy, .code-shell > .code-copy').forEach((node) => node.remove());
  return turndown.turndown(doc.body.innerHTML).replace(/\n{3,}/g, '\n\n').trim();
}

export interface DocxImport {
  markdown: string;
  title: string;
  warnings: string[];
}

export async function docxToMarkdown(file: File): Promise<DocxImport> {
  if (!/\.docx$/i.test(file.name)) throw new Error('Only .docx files are supported for Word import.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Keep Word documents under 15 MB.');

  const module = await import('mammoth');
  const mammoth = ((module as unknown as { default?: typeof module }).default ?? module) as typeof module & {
    convertToHtml: (input: { arrayBuffer: ArrayBuffer }) => Promise<{
      value: string;
      messages: Array<{ type: string; message: string }>;
    }>;
  };

  const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const doc = new DOMParser().parseFromString(result.value, 'text/html');
  const warnings: string[] = [];
  const imageCount = doc.querySelectorAll('img').length;
  if (imageCount) {
    doc.querySelectorAll('img').forEach((img) => img.remove());
    warnings.push(`${imageCount} embedded image${imageCount === 1 ? '' : 's'} were skipped. Upload them manually and insert them where needed.`);
  }

  const heading = doc.querySelector('h1, h2');
  const title = heading?.textContent?.trim() || file.name.replace(/\.docx$/i, '').replace(/[-_]/g, ' ');
  if (heading?.tagName === 'H1') heading.remove();

  const body = turndown.turndown(doc.body.innerHTML).replace(/\n{3,}/g, '\n\n').trim();
  const frontmatter = `---\ntitle: ${JSON.stringify(title)}\ndate: ${new Date().toISOString()}\n---\n\n`;
  return {
    markdown: `${frontmatter}${body}\n`,
    title,
    warnings: [
      ...warnings,
      ...result.messages
        .filter((message) => message.type !== 'warning')
        .map((message) => message.message)
        .slice(0, 4),
    ],
  };
}
