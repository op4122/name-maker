import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Design } from '../core/design.ts';
import { encodeLink, linkProblem } from '../core/share.ts';
import { Crash, Instead } from './Crash.tsx';
import { Home } from './home/Home.tsx';
import { FACES } from './maker/fontFace.ts';
import { loadStored, type Stored } from './maker/library.ts';
import type { Order } from './order.ts';
import { go, usePage } from './route.ts';
import { useWords } from './words/language.tsx';

type MakerScreen = typeof import('./maker/Maker.tsx').Maker;
const loadMaker = (): Promise<{ Maker: MakerScreen }> => import('./maker/Maker.tsx');

const TRIED = 'name-maker-reloaded';
/**
 * Every update of the site renames its files, so a page that was open for a while can miss the maker screen.
 * Loading the page again brings the new one. Tried once, because without a connection it would never end.
 */
function reloadOnce(order: Order | null): boolean {
  try {
    if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(TRIED)) < 20_000) return false;
    sessionStorage.setItem(TRIED, String(Date.now()));
  } catch {
    return false;
  }
  // What was just begun comes along in the address.
  if (order && linkProblem(order.design) === null) history.replaceState(null, '', `#${encodeLink(order.design)}`);
  location.reload();
  return true;
}

/** Shows the home page or the maker screen. The maker screen stays as it was while the home page is open. */
export function App() {
  const w = useWords();
  const page = usePage();
  const [stored, setStored] = useState<Stored | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [maker, setMaker] = useState<{ Maker: MakerScreen; stored: Stored | null } | null>(null);
  const [making, setMaking] = useState<Design | null>(null);
  const [failed, setFailed] = useState(false);
  const wanted = useRef(order);
  wanted.current = order;

  // Read again on every visit, because the maker screen may have saved something since.
  useEffect(() => {
    if (page === 'home') void loadStored().then(setStored);
  }, [page]);

  const opening = page === 'maker' && maker === null && !failed;
  useEffect(() => {
    if (!opening) return;
    Promise.all([loadMaker(), loadStored()]).then(
      ([{ Maker }, stored]) => setMaker({ Maker, stored }),
      (e: unknown) => {
        console.error(e);
        if (!reloadOnce(wanted.current)) setFailed(true);
      },
    );
  }, [opening]);

  // Whoever moves by keyboard or screen reader goes on from the top of the page that has appeared.
  const top = useRef<HTMLDivElement>(null);
  const seen = useRef(page);
  useLayoutEffect(() => {
    document.title = page === 'home' ? w.home.title : w.app;
    if (seen.current === page) return;
    seen.current = page;
    if (page === 'maker') window.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  }, [page, w]);

  const start = useCallback((next: Order | null) => {
    setOrder(next);
    go('maker');
  }, []);

  return (
    <div ref={top} className="top" tabIndex={-1}>
      <style>{FACES}</style>
      {page === 'home' && <Home stored={stored} making={making} onStart={start} onNear={() => void loadMaker().catch(() => {})} />}
      {maker && (
        <div hidden={page !== 'maker'}>
          <Crash order={order}>
            <maker.Maker stored={maker.stored} order={order} shown={page === 'maker'} onLeave={setMaking} />
          </Crash>
        </div>
      )}
      {page === 'maker' && !maker && <Instead text={failed ? w.notice.offline : w.stage.loading} retry={failed} />}
    </div>
  );
}
