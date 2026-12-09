import { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n, usePageMeta } from '@/i18n';
import { usePostsData } from '@/lib/usePostsData';
import { useSmoothScroll } from '@/lib/useSmoothScroll';
import { SiteNav } from '@/components/SiteNav';
import { SiteFooter } from '@/components/SiteFooter';
import { Preloader } from '@/components/Preloader';
import { Cursor } from '@/components/Cursor';
import { Hero } from '@/components/Hero';
import { Marquee } from '@/components/Marquee';
import { About } from '@/components/About';
import { Journey } from '@/components/Journey';
import { Skills } from '@/components/Skills';
import { Projects } from '@/components/Projects';
import { Playground } from '@/components/Playground';
import { Toys } from '@/components/Toys';
import { BlogPreview } from '@/components/BlogPreview';
import { Contact } from '@/components/Contact';
import { CommandPalette } from '@/components/CommandPalette';
import { ToastHost } from '@/components/Toast';

export function Home() {
  const { t } = useI18n();
  const { data, loading } = usePostsData();
  const [introDone, setIntroDone] = useState(false);

  const skipIntro = useMemo(() => {
    try {
      if (sessionStorage.getItem('keenran-intro-seen') === '1') return true;
    } catch {
      // ignore
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    if (skipIntro) setIntroDone(true);
  }, [skipIntro]);

  const onIntroDone = useCallback(() => {
    setIntroDone(true);
    try {
      sessionStorage.setItem('keenran-intro-seen', '1');
    } catch {
      // ignore
    }
  }, []);

  usePageMeta(t.meta.homeTitle, t.meta.homeDescription);
  useSmoothScroll(introDone);

  return (
    <div className="home-page">
      <Preloader skip={skipIntro} onDone={onIntroDone} />
      <Cursor />
      <SiteNav page="home" />
      <main id="main" tabIndex={-1}>
        <Hero ready={introDone} />
        <Marquee />
        <About posts={data?.posts ?? []} />
        <Journey />
        <Skills />
        <Projects />
        <Playground />
        <Toys />
        <BlogPreview data={data} loading={loading} />
        <Contact />
      </main>
      <SiteFooter />
      <CommandPalette />
      <ToastHost />
    </div>
  );
}
