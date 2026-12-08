import { useCallback, useEffect, useState } from 'react';

export function useLocalTime() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const time = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);

  const zone =
    new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' })
      .formatToParts(now)
      .find((part) => part.type === 'timeZoneName')?.value ?? 'local';

  return { now, time, zone };
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );

  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

export function useDocumentEvent<T extends keyof DocumentEventMap>(
  type: T,
  handler: (event: DocumentEventMap[T]) => void,
  enabled = true,
) {
  const cb = useCallback(handler, [handler]);
  useEffect(() => {
    if (!enabled) return;
    document.addEventListener(type, cb);
    return () => document.removeEventListener(type, cb);
  }, [type, cb, enabled]);
}
