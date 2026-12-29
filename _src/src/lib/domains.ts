export const STUDIO_HOST = 'studio.keenran.top';
export const ADMIN_HOST = 'admin.keenran.top';
export const BLOG_HOST = 'blog.keenran.top';

export const STUDIO_URL = `https://${STUDIO_HOST}`;
export const ADMIN_URL = `https://${ADMIN_HOST}`;
export const BLOG_URL = `https://${BLOG_HOST}`;

export function isKeenranDomainHost(host = typeof window !== 'undefined' ? window.location.hostname : '') {
  const clean = String(host || '').toLowerCase();
  return clean === 'keenran.top' || clean.endsWith('.keenran.top');
}

export function isCustomDomainHost(host = typeof window !== 'undefined' ? window.location.hostname : '') {
  return isKeenranDomainHost(host);
}

export function resolveSiteHref(path: string, lang?: string) {
  if (/^(https?:|mailto:|tel:)/.test(path) || path.startsWith('#')) return path;
  const [beforeHash, ...hashParts] = path.split('#');
  const hash = hashParts.length ? `#${hashParts.join('#')}` : '';
  const qIndex = beforeHash.indexOf('?');
  const rawPath = qIndex >= 0 ? beforeHash.slice(0, qIndex) : beforeHash;
  const rawQuery = qIndex >= 0 ? beforeHash.slice(qIndex + 1) : '';
  const custom = isCustomDomainHost();
  let origin = '';
  let pathname = rawPath || '/';
  if (custom) {
    const normalized = pathname.replace(/^\/+/, '');
    if (normalized === 'blog.html') {
      origin = BLOG_URL;
      pathname = '/';
    } else {
      origin = STUDIO_URL;
      pathname = normalized ? `/${normalized}` : '/';
    }
  } else {
    pathname = pathname.startsWith('/') ? pathname : `/${pathname}`;
  }
  const params = new URLSearchParams(rawQuery);
  if (lang) params.set('lang', lang);
  const query = params.toString();
  return `${origin}${pathname}${query ? `?${query}` : ''}${hash}`;
}

export function adminEntryHref() {
  return isCustomDomainHost() ? `${ADMIN_URL}/login` : 'https://keenran-api.pages.dev/login';
}

export function studioHomeHref() {
  return isCustomDomainHost() ? `${STUDIO_URL}/` : '/';
}
