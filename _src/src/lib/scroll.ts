export function scrollToHash(hash: string) {
  if (hash === '#top' || hash === '#home') {
    const lenis = (window as Window & { __lenis?: { scrollTo: (target: number | string | HTMLElement, options?: object) => void } }).__lenis;
    if (lenis) lenis.scrollTo(0, { duration: 1.2 });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const element = document.querySelector<HTMLElement>(hash);
  if (!element) return;
  const lenis = (window as Window & { __lenis?: { scrollTo: (target: number | string | HTMLElement, options?: object) => void } }).__lenis;
  if (lenis) {
    lenis.scrollTo(element, { offset: -96, duration: 1.25 });
  } else {
    const top = element.getBoundingClientRect().top + window.scrollY - 96;
    window.scrollTo({ top, behavior: 'smooth' });
  }
}

export function handleHashLink(event: import('react').MouseEvent<HTMLAnchorElement>, hash: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.history.pushState({}, '', hash);
  scrollToHash(hash);
}
