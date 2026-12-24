import { createRoot } from 'react-dom/client';
import { Maker } from './maker/Maker.tsx';
import { loadStored } from './maker/useMaker.ts';
import './styles.css';

void loadStored().then((stored) => createRoot(document.getElementById('root')!).render(<Maker stored={stored} />));
