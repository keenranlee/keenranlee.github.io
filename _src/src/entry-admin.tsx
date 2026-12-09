import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts';
import './styles/base.css';
import './styles/blog.css';
import './styles/admin.css';
import './styles/legibility.css';
import { ThemeProvider } from '@/lib/theme';
import { I18nProvider } from '@/i18n';
import { AdminPage } from '@/pages/Admin';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <AdminPage />
      </I18nProvider>
    </ThemeProvider>
  </StrictMode>,
);
