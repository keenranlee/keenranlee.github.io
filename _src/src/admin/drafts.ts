import type { DraftPost } from '@/types';

const KEY = 'keenran-drafts-v1';

export function listDrafts(): DraftPost[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DraftPost[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((draft) => draft?.localKey && draft?.translations);
  } catch {
    return [];
  }
}

export function persistDrafts(drafts: DraftPost[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(drafts));
    return true;
  } catch {
    return false;
  }
}

export function saveDraft(draft: DraftPost) {
  const drafts = listDrafts();
  const next = drafts.filter((item) => item.localKey !== draft.localKey);
  next.unshift({ ...draft, savedAt: new Date().toISOString() });
  persistDrafts(next);
  return next;
}

export function deleteDraft(localKey: string) {
  const next = listDrafts().filter((item) => item.localKey !== localKey);
  persistDrafts(next);
  return next;
}

export function clearDrafts() {
  persistDrafts([]);
}

export function newDraftKey() {
  return `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
