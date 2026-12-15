import type { Lang } from '@/types';

const KEY_STORAGE = 'keenran-translate-key';
const ENDPOINT_STORAGE = 'keenran-translate-endpoint';
const MODEL_STORAGE = 'keenran-translate-model';

const DEFAULT_ENDPOINT = 'https://api.deepseek.com/chat/completions';
const DEFAULT_MODEL = 'deepseek-chat';

let runtimeKey = '';
let runtimeEndpoint = '';
let runtimeModel = '';

export function setTranslateRuntime(config: {
  endpoint?: string;
  model?: string;
  key?: string;
}) {
  if (typeof config.endpoint === 'string') runtimeEndpoint = config.endpoint.trim();
  if (typeof config.model === 'string') runtimeModel = config.model.trim();
  if (typeof config.key === 'string') runtimeKey = config.key.trim();
}

export function clearTranslateRuntime() {
  runtimeKey = '';
  runtimeEndpoint = '';
  runtimeModel = '';
}

export interface TranslateConfig {
  endpoint: string;
  model: string;
  hasKey: boolean;
}

const LANG_NAMES: Record<Lang, string> = {
  en: 'English',
  yue: 'Cantonese (Hong Kong, written colloquial Traditional Chinese)',
  zh: 'Simplified Chinese (Mandarin)',
};

const MYMEMORY_CODES: Record<Lang, string> = {
  en: 'en',
  yue: 'zh-TW',
  zh: 'zh-CN',
};

function readStorage(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export function getTranslateEndpoint() {
  return runtimeEndpoint || readStorage(ENDPOINT_STORAGE) || DEFAULT_ENDPOINT;
}

export function getTranslateModel() {
  return runtimeModel || readStorage(MODEL_STORAGE) || DEFAULT_MODEL;
}

export function getTranslateKey() {
  return runtimeKey || readStorage(KEY_STORAGE);
}

let backendUrlCache: Promise<string> | null = null;
let backendUrlValue = '';

function getBackendUrl(): Promise<string> {
  if (!backendUrlCache) {
    backendUrlCache = fetch(`/oauth.json?v=${Date.now()}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        backendUrlValue = String((data as { proxyUrl?: string } | null)?.proxyUrl ?? '')
          .trim()
          .replace(/\/+$/, '');
        return backendUrlValue;
      })
      .catch(() => '');
  }
  return backendUrlCache;
}

if (typeof window !== 'undefined') {
  void getBackendUrl();
}

export function hasTranslateKey() {
  return Boolean(getTranslateKey() || backendUrlValue);
}

export function saveTranslateConfig(
  config: { endpoint: string; model: string; key: string },
  options: { persistKey?: boolean } = {},
) {
  try {
    const endpoint = config.endpoint.trim() || DEFAULT_ENDPOINT;
    const model = config.model.trim() || DEFAULT_MODEL;
    const key = config.key.trim();
    localStorage.setItem(ENDPOINT_STORAGE, endpoint);
    localStorage.setItem(MODEL_STORAGE, model);
    if (options.persistKey === false) {
      localStorage.removeItem(KEY_STORAGE);
    } else if (key) {
      localStorage.setItem(KEY_STORAGE, key);
    }
    setTranslateRuntime({ endpoint, model, ...(key ? { key } : {}) });
    return { endpoint, model, hasKey: Boolean(key || runtimeKey) };
  } catch {
    throw new Error('This browser blocked local storage.');
  }
}

export function clearTranslateKey() {
  try {
    localStorage.removeItem(KEY_STORAGE);
  } catch {
    // ignore
  }
  runtimeKey = '';
}

export function getTranslateConfig(): TranslateConfig {
  return {
    endpoint: getTranslateEndpoint(),
    model: getTranslateModel(),
    hasKey: hasTranslateKey(),
  };
}

function stripFence(value: string) {
  const trimmed = value.trim();
  const match = /^```(?:[a-z]+)?\n([\s\S]*?)\n```$/i.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

async function deepseekTranslate(
  text: string,
  from: Lang,
  to: Lang,
): Promise<string> {
  const key = getTranslateKey();
  if (!key) throw new Error('No translation API key configured.');
  const endpoint = getTranslateEndpoint();
  const model = getTranslateModel();

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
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
            'Do not add notes, explanations or surrounding quotation marks. Return only the translated text.',
        },
        { role: 'user', content: text },
      ],
    }),
  });

  const payload = (await response.json().catch(() => null)) as
    | { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } }
    | null;
  if (!response.ok) {
    throw new Error(payload?.error?.message || `Translation API returned ${response.status}.`);
  }
  const content = payload?.choices?.[0]?.message?.content;
  if (!content?.trim()) throw new Error('The translation API returned an empty response.');
  return stripFence(content);
}

function splitForMyMemory(text: string, max = 900) {
  const parts: string[] = [];
  let current = '';
  for (const paragraph of text.split(/\n{2,}/)) {
    if ((current + '\n\n' + paragraph).length > max && current) {
      parts.push(current);
      current = paragraph;
    } else {
      current = current ? `${current}\n\n${paragraph}` : paragraph;
    }
  }
  if (current) parts.push(current);
  return parts.length ? parts : [text];
}

async function mymemoryTranslate(text: string, from: Lang, to: Lang): Promise<string> {
  if (from === 'yue' || to === 'yue') {
    throw new Error(
      'Cantonese translation needs an AI API key. Add one in Settings → Translation.',
    );
  }
  const langpair = `${MYMEMORY_CODES[from]}|${MYMEMORY_CODES[to]}`;
  const chunks = splitForMyMemory(text);
  const translated: string[] = [];
  for (const chunk of chunks) {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=${encodeURIComponent(langpair)}`;
    const response = await fetch(url);
    const payload = (await response.json().catch(() => null)) as
      | { responseData?: { translatedText?: string }; responseDetails?: string }
      | null;
    if (!response.ok || !payload?.responseData?.translatedText) {
      throw new Error(payload?.responseDetails || 'The free translation service did not respond.');
    }
    translated.push(payload.responseData.translatedText);
  }
  return translated.join('\n\n');
}

async function backendTranslate(text: string, from: Lang, to: Lang): Promise<string | null> {
  const base = await getBackendUrl();
  if (!base) return null;
  const response = await fetch(`${base}/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ text, from, to }),
  });
  if (response.status === 404) return null;
  const payload = (await response.json().catch(() => null)) as
    | { text?: string; error?: string }
    | null;
  if (!response.ok) {
    throw new Error(payload?.error || `Translation Worker returned ${response.status}.`);
  }
  if (!payload?.text?.trim()) throw new Error('Translation Worker returned an empty response.');
  return payload.text;
}

export async function translateText(text: string, from: Lang, to: Lang): Promise<string> {
  if (!text.trim() || from === to) return text;
  try {
    const fromWorker = await backendTranslate(text, from, to);
    if (fromWorker) return fromWorker;
  } catch (workerError) {
    if (!getTranslateKey()) throw workerError;
  }
  if (getTranslateKey()) return deepseekTranslate(text, from, to);
  return mymemoryTranslate(text, from, to);
}
