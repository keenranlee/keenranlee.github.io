import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts';
import './styles/base.css';
import './styles/home.css';
import { ThemeProvider } from '@/lib/theme';
import { I18nProvider } from '@/i18n';
import { Home } from '@/pages/Home';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <Home />
      </I18nProvider>
    </ThemeProvider>
  </StrictMode>,
);
