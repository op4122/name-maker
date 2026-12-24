import type { MouseEvent } from 'react';
import { go } from './route.ts';
import { useWords } from './words/language.tsx';

/** The name of the site. It leads to the home page from anywhere. */
export function SiteName() {
  const w = useWords();
  const click = (e: MouseEvent): void => {
    // Opening it in a new tab or window stays possible.
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go('home');
  };
  return (
    <a className="site" href="./" title={w.toHome} aria-label={w.toHome} onClick={click}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M35.4 12L28.7 12L28.7 17.3L35.4 17.3ZM34.1 51.9L35.8 51.7L37.4 51.3L38.2 51L39.6 50.3L40.9 49.5L42 48.6L43 47.5L43.8 46.3L44.2 45.7L44.7 44.4L44.9 43.6L45.1 42.2L45.1 19.4L38.5 19.4L38.4 41.9L38.2 42.9L38.1 43.4L37.7 44.2L37.4 44.6L36.8 45.1L36.4 45.4L35.6 45.8L35.1 46L34.1 46.2L32.9 46.3L31.6 46.3L30.3 46.1L29.2 45.9L28.6 45.7L27.7 45.2L26.9 44.5L26.6 44.2L26.1 43.4L25.9 43L25.6 42.1L25.5 40.7L25.8 38L26.2 34.6L27 29.3L20.4 28.5L19.4 35.6L19 39.8L18.9 41.1L19 42.6L19.3 44L19.6 44.7L20.2 46.1L20.6 46.7L21.6 47.9L22.1 48.4L23.3 49.4L24 49.8L25.4 50.6L26.2 50.9L27.8 51.4L28.7 51.6L30.4 51.9L32.3 52Z" />
      </svg>
      <span>{w.app}</span>
    </a>
  );
}
