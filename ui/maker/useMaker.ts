import { useCallback, useEffect, useRef, useState } from 'react';
import { DesignError, newDesign, newItem, parseDesign, serializeDesign, type Design, type TextItem } from '../../core/design.ts';
import { decodeLink, hasDesignLink } from '../../core/share.ts';
import type { FileKind, Preview } from '../../worker/protocol.ts';
import { Engine, EngineError } from '../engine.ts';
import { loadDraft, loadPrevious, saveDraft, savePrevious } from './storage.ts';
import { OPEN_ERROR } from './words.ts';

export type State = 'loading' | 'working' | 'ready' | 'error';
export interface Notice {
  kind: 'info' | 'error';
  text: string;
  action?: { label: string; run: () => void };
}

const sample = (): Design => ({ ...newDesign(), items: [{ ...newItem('t1'), text: 'منصور' }] });
/** The maker screen always has one item to type into. */
const withItem = (d: Design): Design => (d.items.length > 0 ? d : { ...d, items: [newItem('t1')] });

/** Reads the link or the last draft. `replaced` says that a link took the place of other work. */
function start(): { design: Design; notice: Notice | null; replaced: boolean } {
  const draft = loadDraft();
  if (hasDesignLink(location.hash)) {
    try {
      const design = withItem(decodeLink(location.hash));
      const replaced = draft !== null && serializeDesign(draft) !== serializeDesign(design);
      // The next change saves over the draft, so put the earlier work somewhere safe first.
      if (replaced) savePrevious(draft);
      return { design, notice: null, replaced };
    } catch (e) {
      if (!(e instanceof DesignError)) throw e;
      return { design: withItem(draft ?? sample()), notice: { kind: 'error', text: OPEN_ERROR[e.code].link }, replaced: false };
    }
  }
  return { design: withItem(draft ?? sample()), notice: null, replaced: false };
}

export function useMaker() {
  const [first] = useState(start);
  const [design, setDesign] = useState(first.design);
  const [selectedId, setSelectedId] = useState(first.design.items[0]!.id);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [state, setState] = useState<State>('loading');
  const [notice, setNotice] = useState<Notice | null>(first.notice);
  const engine = useRef<Engine | null>(null);
  const latest = useRef(design);
  latest.current = design;

  const item = design.items.find((i) => i.id === selectedId) ?? design.items[0]!;

  const goBack = useCallback(() => {
    const previous = loadPrevious();
    if (previous) setDesign(withItem(previous));
    setNotice(null);
  }, []);

  const sayOpened = useCallback(
    () => setNotice({ kind: 'info', text: 'Design opened.', action: { label: 'Go back to my last design', run: goBack } }),
    [goBack],
  );
  useEffect(() => {
    if (first.replaced) sayOpened();
  }, [first, sayOpened]);

  /** Shows an opened design and keeps the one it replaces within reach. */
  const replace = useCallback(
    (next: Design) => {
      savePrevious(latest.current);
      setDesign(withItem(next));
      sayOpened();
    },
    [sayOpened],
  );

  const openFile = useCallback(
    async (file: File) => {
      try {
        replace(parseDesign(await file.text()));
      } catch (e) {
        const code = e instanceof DesignError ? e.code : 'damaged';
        setNotice({ kind: 'error', text: OPEN_ERROR[code].file });
      }
    },
    [replace],
  );

  const retry = useCallback(() => {
    setNotice(null);
    setState('working');
    engine.current?.show(latest.current);
  }, []);

  useEffect(() => {
    const e = new Engine();
    engine.current = e;
    e.onPreview = (p, current) => {
      setPreview(p);
      if (current) {
        setState('ready');
        setNotice((n) => (n?.action?.label === 'Try again' ? null : n));
      }
    };
    e.onError = (error) => {
      console.error(error);
      setState('error');
      const text =
        error.reason === 'network'
          ? 'Part of Name Maker could not be loaded. Check your connection.'
          : 'This design could not be built. Change the text or font, or try again.';
      setNotice({ kind: 'error', text, action: { label: 'Try again', run: retry } });
    };
    return () => e.dispose();
  }, [retry]);

  useEffect(() => {
    setState((s) => (s === 'loading' ? s : 'working'));
    engine.current?.show(design);
    saveDraft(design);
  }, [design]);

  // The link is in the design now. Leaving it in the address bar would bring it back on reload.
  useEffect(() => {
    const clearHash = (): void => history.replaceState(null, '', location.pathname + location.search);
    if (hasDesignLink(location.hash)) clearHash();
    const onHash = (): void => {
      if (!hasDesignLink(location.hash)) return;
      try {
        replace(decodeLink(location.hash));
      } catch (e) {
        if (e instanceof DesignError) setNotice({ kind: 'error', text: OPEN_ERROR[e.code].link });
      }
      clearHash();
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [replace]);

  const editItem = useCallback((change: Partial<TextItem>) => {
    setDesign((d) => {
      const id = d.items.some((i) => i.id === selectedId) ? selectedId : d.items[0]!.id;
      return { ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...change } : i)) };
    });
  }, [selectedId]);
  const editDesign = useCallback((change: (d: Design) => Design) => setDesign(change), []);

  const makeFile = useCallback(async (kind: FileKind, title: string): Promise<Uint8Array | null> => {
    try {
      return await engine.current!.file(kind, latest.current, title);
    } catch (e) {
      console.error(e);
      const reason = e instanceof EngineError && e.reason === 'network' ? ' Check your connection.' : '';
      setNotice({ kind: 'error', text: `The file could not be made.${reason}` });
      return null;
    }
  }, []);

  return { design, item, preview, state, notice, setNotice, setSelectedId, editItem, editDesign, openFile, makeFile };
}
