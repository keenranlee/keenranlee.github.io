import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = 'keenran-toy-v1:';

export function loadToyState<T>(id: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${PREFIX}${id}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveToyState<T>(id: string, value: T) {
  try {
    localStorage.setItem(`${PREFIX}${id}`, JSON.stringify(value));
  } catch {
    // storage can be unavailable in private mode
  }
}

export function clearToyState(id: string) {
  try {
    localStorage.removeItem(`${PREFIX}${id}`);
  } catch {
    // ignore
  }
}

export function useToyStorage<T>(id: string, fallback: T | (() => T)) {
  const initial = useRef<T | null>(null);
  if (initial.current === null) {
    initial.current = loadToyState(id, typeof fallback === 'function' ? (fallback as () => T)() : fallback);
  }
  const [value, setValue] = useState<T>(initial.current as T);

  useEffect(() => {
    saveToyState(id, value);
  }, [id, value]);

  const reset = useCallback(() => {
    const next = typeof fallback === 'function' ? (fallback as () => T)() : fallback;
    setValue(next);
    saveToyState(id, next);
  }, [fallback, id]);

  return [value, setValue, reset] as const;
}
