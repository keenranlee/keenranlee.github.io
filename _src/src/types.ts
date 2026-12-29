export type Lang = 'en' | 'yue' | 'zh';

export interface PostTranslation {
  title: string;
  excerpt: string;
  content: string;
}

export interface Post {
  slug: string;
  date: string;
  updated?: string;
  tags: string[];
  cover: string;
  featured?: boolean;
  translations: Partial<Record<Lang, PostTranslation>>;
}

export interface PostIndex {
  version: number;
  updatedAt: string;
  posts: Post[];
}

export interface GitHubProfile {
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
  public_repos: number;
  followers: number;
  following: number;
  created_at: string;
}

export interface RepoSummary {
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  updated_at: string;
  fork: boolean;
}

export interface ResolvedTranslation extends PostTranslation {
  lang: Lang;
  fallback: boolean;
  otherLang?: Lang;
}

export interface Project {
  name: string;
  year: string;
  kind: string;
  href: string;
  repo?: string;
  art: string;
  tags: string[];
  summary: Record<Lang, string>;
  featured?: boolean;
}

export interface DraftPost extends Post {
  localKey: string;
  savedAt: string;
  dirty?: boolean;
  originalSlug?: string;
  cloudId?: string;
}
