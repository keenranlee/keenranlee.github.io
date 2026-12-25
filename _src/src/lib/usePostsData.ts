import { useCallback, useEffect, useRef, useState } from 'react';
import type { PostIndex } from '@/types';
import { loadPosts } from '@/lib/posts';

const REVALIDATE_AFTER_MS = 30_000;

interface PostsState {
  data: PostIndex | null;
  loading: boolean;
  reload: () => Promise<void>;
}

export function usePostsData(): PostsState {
  const [data, setData] = useState<PostIndex | null>(null);
  const [loading, setLoading] = useState(true);
  const inFlightRef = useRef<Promise<PostIndex> | null>(null);
  const lastFetchAtRef = useRef(0);
  const activeRef = useRef(true);

  const fetchPosts = useCallback(() => {
    if (!inFlightRef.current) {
      inFlightRef.current = loadPosts()
        .then((index) => {
          lastFetchAtRef.current = Date.now();
          return index;
        })
        .finally(() => {
          inFlightRef.current = null;
        });
    }
    return inFlightRef.current;
  }, []);

  useEffect(() => {
    activeRef.current = true;
    setLoading(true);
    fetchPosts().then((index) => {
      if (!activeRef.current) return;
      setData(index);
      setLoading(false);
    });

    const revalidateIfStale = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastFetchAtRef.current < REVALIDATE_AFTER_MS) return;
      fetchPosts().then((index) => {
        if (activeRef.current) setData(index);
      });
    };
    const forceRevalidate = () => {
      lastFetchAtRef.current = 0;
      fetchPosts().then((index) => {
        if (activeRef.current) setData(index);
      });
    };
    // Restored from the browser back/forward cache: refresh immediately.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) forceRevalidate();
    };

    document.addEventListener('visibilitychange', revalidateIfStale);
    window.addEventListener('focus', revalidateIfStale);
    window.addEventListener('online', forceRevalidate);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      activeRef.current = false;
      document.removeEventListener('visibilitychange', revalidateIfStale);
      window.removeEventListener('focus', revalidateIfStale);
      window.removeEventListener('online', forceRevalidate);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [fetchPosts]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const index = await fetchPosts();
      if (activeRef.current) setData(index);
    } finally {
      if (activeRef.current) setLoading(false);
    }
  }, [fetchPosts]);

  return { data, loading, reload };
}
