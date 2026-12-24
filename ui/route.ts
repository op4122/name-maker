import { useSyncExternalStore } from 'react';
import { hasDesignLink } from '../core/share.ts';

export type Page = 'home' | 'maker';

/** The address of the maker screen, after the site's own. A design link opens it too. */
const MAKER = '#make';
const MOVED = 'name-maker-moved';

export const pageNow = (): Page => (location.hash === MAKER || hasDesignLink(location.hash) ? 'maker' : 'home');
const address = (page: Page): string => location.pathname + location.search + (page === 'maker' ? MAKER : '');

/** Moves to a page as a link would, so the Back button leads back. */
export function go(page: Page): void {
  if (pageNow() !== page) {
    history.pushState(null, '', address(page));
    window.dispatchEvent(new Event(MOVED));
  }
  if (page === 'home') window.scrollTo({ top: 0 });
}

/** Takes a design link out of the address bar and stays on the maker screen. */
export const forgetLink = (): void => history.replaceState(null, '', address('maker'));

function subscribe(changed: () => void): () => void {
  const events = ['popstate', 'hashchange', MOVED];
  events.forEach((e) => window.addEventListener(e, changed));
  return () => events.forEach((e) => window.removeEventListener(e, changed));
}
export const usePage = (): Page => useSyncExternalStore(subscribe, pageNow);
