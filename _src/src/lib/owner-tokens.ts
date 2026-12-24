const STORAGE_KEY = 'keenran-content-owner-v1';

interface OwnerStore {
  guestbook: Record<string, string>;
  comments: Record<string, string>;
}

function read(): OwnerStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<OwnerStore>) : {};
    return {
      guestbook: parsed?.guestbook && typeof parsed.guestbook === 'object' ? parsed.guestbook : {},
      comments: parsed?.comments && typeof parsed.comments === 'object' ? parsed.comments : {},
    };
  } catch {
    return { guestbook: {}, comments: {} };
  }
}

function write(store: OwnerStore) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

export function getOwnerToken(kind: keyof OwnerStore, id: string) {
  return read()[kind][id] || '';
}

export function rememberOwnerToken(kind: keyof OwnerStore, id: string, token: string) {
  if (!id || !token) return;
  const store = read();
  store[kind][id] = token;
  write(store);
}

export function forgetOwnerToken(kind: keyof OwnerStore, id: string) {
  const store = read();
  delete store[kind][id];
  write(store);
}
