import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts';
import './styles/base.css';
import './styles/blog.css';
import { ThemeProvider } from '@/lib/theme';
import { I18nProvider } from '@/i18n';
import { BlogPage } from '@/pages/Blog';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <BlogPage />
      </I18nProvider>
    </ThemeProvider>
  </StrictMode>,
);
