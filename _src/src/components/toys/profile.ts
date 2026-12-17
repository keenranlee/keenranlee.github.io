import { loadToyState, saveToyState } from './storage';

export interface ToyProfile {
  qq: string;
  nickname: string;
}

const FALLBACK: ToyProfile = { qq: '', nickname: '' };

export function loadProfile(): ToyProfile {
  const raw = loadToyState<Partial<ToyProfile> | null>('profile', null);
  return {
    qq: typeof raw?.qq === 'string' ? raw.qq.replace(/\D/g, '').slice(0, 12) : '',
    nickname: typeof raw?.nickname === 'string' ? raw.nickname.slice(0, 24) : '',
  };
}

export function saveProfile(profile: Partial<ToyProfile>) {
  const previous = loadProfile();
  const next: ToyProfile = {
    qq: profile.qq !== undefined ? profile.qq.replace(/\D/g, '').slice(0, 12) : previous.qq,
    nickname: profile.nickname !== undefined ? profile.nickname.slice(0, 24) : previous.nickname,
  };
  saveToyState('profile', next);
}
