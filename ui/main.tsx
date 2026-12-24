import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';
import { LanguageProvider } from './words/language.tsx';

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>,
);
