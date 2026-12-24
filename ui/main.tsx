import { createRoot } from 'react-dom/client';
import { Maker } from './maker/Maker.tsx';
import './styles.css';

createRoot(document.getElementById('root')!).render(<Maker />);
