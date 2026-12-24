import { createRoot } from 'react-dom/client';
import { Maker } from './maker/Maker.tsx';
import { loadStored } from './maker/useMaker.ts';
import './styles.css';
import { LanguageProvider } from './words/language.tsx';

void loadStored().then((stored) =>
  createRoot(document.getElementById('root')!).render(
    <LanguageProvider>
      <Maker stored={stored} />
    </LanguageProvider>,
  ),
);
