import { useEffect, useState } from 'react';
import type { PostIndex } from '@/types';
import { loadPosts } from '@/lib/posts';

interface PostsState {
  data: PostIndex | null;
  loading: boolean;
  reload: () => Promise<void>;
}

export function usePostsData(): PostsState {
  const [data, setData] = useState<PostIndex | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async (force = false) => {
    setLoading(true);
    try {
      const index = await loadPosts({ force });
      setData(index);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    loadPosts().then((index) => {
      if (!cancelled) {
        setData(index);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    data,
    loading,
    reload: async () => {
      await load(true);
    },
  };
}
