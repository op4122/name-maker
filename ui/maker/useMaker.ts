import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DesignError, MAX_FILE_BYTES, fingerprint, keepUsedFonts, newDesign, newItem, parseDesign, type Design, type TextItem } from '../../core/design.ts';
import { MAX_FONT_BYTES, type UploadedFont } from '../../core/fonts/own.ts';
import { follow } from '../../core/layout/follow.ts';
import { retype, startProduct, type StartId } from '../../core/products/start.ts';
import { decodeLink, hasDesignLink } from '../../core/share.ts';
import type { FileKind, Preview } from '../../worker/protocol.ts';
import { Engine, EngineError } from '../engine.ts';
import { amend, begin, change, redo, undo, type History } from './history.ts';
import { addItem, removeItem } from './items.ts';
import { deleteDesign, draftKeeper, readStored, saveDesign, type Doc, type SavedDesign, type Stored } from './library.ts';
import type { UploadErrorCode } from '../../core/fonts/upload.ts';
import type { Words } from '../words/language.tsx';

export type State = 'loading' | 'working' | 'ready' | 'error';
export interface Notice {
  kind: 'info' | 'error';
  /** In whatever language is on screen when it shows. */
  text: (w: Words) => string;
  action?: { label: (w: Words) => string; run: () => void };
  /** Goes away by itself once a build works. */
  untilBuilt?: boolean;
}

const NOT_KEEPING: Notice = { kind: 'error', text: (w) => w.notice.notKeeping };

const newId = (): string => crypto.randomUUID();
const sample = (): Design => ({ ...newDesign(), items: [{ ...newItem('t1'), text: 'منصور' }] });
/** The maker screen always has one item to type into. */
const withItem = (d: Design): Design => (d.items.length > 0 ? d : { ...d, items: [newItem('t1')] });
const empty = (d: Design): boolean => d.items.every((i) => i.text.trim() === '');
const sameDesign = (a: Design, b: Design): boolean => a === b || fingerprint(a) === fingerprint(b);

export function titleOf(design: Design): string {
  return design.name.trim() || design.items.map((i) => i.text.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' + ');
}

function merge(fonts: UploadedFont[], more: UploadedFont[]): UploadedFont[] {
  const added = more.filter((f) => !fonts.some((o) => o.id === f.id));
  return added.length > 0 ? [...fonts, ...added] : fonts;
}

/** What the browser kept, read before the first screen. Null if it keeps nothing. */
export const loadStored = (): Promise<Stored | null> =>
  readStored().catch((e: unknown) => {
    console.error(e);
    return null;
  });

/** Opens the link or the last draft. `replaced` is the draft that a link took the place of. */
function start(stored: Stored | null): { history: History<Doc>; notice: Notice | null; replaced: Doc | null } {
  const draft = stored?.draft ? { ...stored.draft, design: withItem(stored.draft.design) } : null;
  const notice = stored ? null : NOT_KEEPING;
  const usual = begin(draft ?? { id: newId(), design: sample() });
  if (!hasDesignLink(location.hash)) return { history: usual, notice, replaced: null };
  try {
    const design = withItem(decodeLink(location.hash));
    if (draft && sameDesign(draft.design, design)) return { history: usual, notice, replaced: null };
    const opened = { id: newId(), design };
    return draft ? { history: change(usual, opened, null, 0), notice, replaced: draft } : { history: begin(opened), notice, replaced: null };
  } catch (e) {
    if (!(e instanceof DesignError)) throw e;
    return { history: usual, notice: { kind: 'error', text: (w) => w.openError[e.code].link }, replaced: null };
  }
}

/** `snapshot` makes a small picture of the model on screen, for the list of saved designs. */
export function useMaker(stored: Stored | null, snapshot: () => Promise<Blob | null>, words: Words) {
  const unsaved = useRef(words.designs.unsaved);
  unsaved.current = words.designs.unsaved;
  const [first] = useState(() => start(stored));
  const [history, setHistory] = useState(first.history);
  const [selectedId, setSelectedId] = useState(first.history.present.design.items[0]!.id);
  const [saved, setSaved] = useState<SavedDesign[]>(stored?.saved ?? []);
  const [uploads, setUploads] = useState<UploadedFont[]>(stored?.fonts ?? []);
  const [built, setBuilt] = useState<{ preview: Preview; design: Design } | null>(null);
  const [failed, setFailed] = useState<Design | null>(null);
  const [notice, setNotice] = useState<Notice | null>(first.notice);
  /** False until something is changed after opening a design. */
  const [touched, setTouched] = useState(false);
  const engine = useRef<Engine | null>(null);

  const doc = history.present;
  const { design } = doc;
  const item = design.items.find((i) => i.id === selectedId) ?? design.items[0]!;
  const preview = built?.preview ?? null;
  // Worked out from what is on screen, so it can never say "ready" for a design that is not built yet.
  // The outlines of new names are only known once they are built. Then they move into the layout
  // that the design follows. A design that was just opened stays exactly as it was made.
  const arranged = useMemo(() => (touched && built?.design === design ? follow(design, built.preview.layouts) : design), [touched, built, design]);
  const state: State = failed === design ? 'error' : built?.design === design && arranged === design ? 'ready' : built ? 'working' : 'loading';
  useEffect(() => {
    if (arranged !== design) setHistory((h) => (h.present.design === design ? amend(h, { ...h.present, design: arranged }) : h));
  }, [arranged, design]);
  const latest = useRef({ doc, saved, state, item, preview });
  latest.current = { doc, saved, state, item, preview };

  /** Every change goes through here. Changes with the same key soon after each other undo together. */
  const edit = useCallback((change_: (d: Design) => Design, key: string | null = null) => {
    const now = Date.now();
    setTouched(true);
    setHistory((h) => {
      const next = change_(h.present.design);
      return sameDesign(next, h.present.design) ? h : change(h, { ...h.present, design: next }, key, now);
    });
  }, []);
  const editItem = useCallback(
    (change_: Partial<TextItem>, id = latest.current.item.id, key = `${id}:${Object.keys(change_).join()}`) =>
      edit((d) => {
        const byHand = key.startsWith('hold:') || 'x' in change_ || 'y' in change_ || 'rotation' in change_;
        return { ...d, arrange: byHand ? null : d.arrange, items: d.items.map((i) => (i.id === id ? { ...i, ...change_ } : i)) };
      }, key),
    [edit],
  );
  const editText = useCallback((id: string, text: string) => edit((d) => retype(d, id, text), `${id}:text`), [edit]);
  /** Returns the text to type into next, if the product needs one more. */
  const startAs = useCallback((id: StartId): string | null => {
    const { design, typeInto } = startProduct(latest.current.doc.design, id);
    edit(() => design);
    setSelectedId((now) => typeInto ?? (design.items.some((i) => i.id === now) ? now : design.items[0]!.id));
    return typeInto;
  }, [edit]);

  const store = useCallback(async (entry: SavedDesign): Promise<boolean> => {
    try {
      await saveDesign(entry);
      setSaved((list) => [entry, ...list.filter((s) => s.id !== entry.id)].sort((a, b) => b.savedAt - a.savedAt));
      return true;
    } catch (e) {
      console.error(e);
      setNotice({ kind: 'error', text: (w) => w.notice.notSaved });
      return false;
    }
  }, []);

  const picture = useCallback(
    () => (latest.current.state === 'ready' ? snapshot().catch(() => null) : Promise.resolve(null)),
    [snapshot],
  );

  const save = useCallback(async () => {
    const { doc } = latest.current;
    // Asks the browser not to clear saved designs by itself. Safari does so after a week without a visit.
    navigator.storage?.persist?.().catch(() => {});
    await store({ ...doc, name: titleOf(doc.design), picture: await picture(), savedAt: Date.now() });
  }, [store, picture]);

  /**
   * Puts unsaved work among the saved designs before something else takes its place.
   * Returns false when there is nothing new to keep.
   */
  const keep = useCallback(
    ({ id, design }: Doc, image: Promise<Blob | null>): boolean => {
      const { saved } = latest.current;
      if (empty(design) || sameDesign(design, sample()) || saved.some((s) => sameDesign(s.design, design))) return false;
      // Changes to a saved design become a copy: only Save may replace what was saved.
      const changed = saved.some((s) => s.id === id);
      const name = changed ? unsaved.current(titleOf(design)) : titleOf(design);
      void image.then((picture) => store({ id: changed ? newId() : id, name, design, picture, savedAt: Date.now() }));
      return true;
    },
    [store],
  );

  const show = useCallback((next: Doc) => {
    const now = Date.now();
    setTouched(false);
    setHistory((h) => change(h, next, null, now));
    setSelectedId(next.design.items[0]!.id);
  }, []);
  const sayOpened = useCallback(
    (before: Doc) => {
      const back = (): void => {
        show(before);
        setNotice(null);
      };
      setNotice({ kind: 'info', text: (w) => w.notice.opened, action: { label: (w) => w.notice.goBack, run: back } });
    },
    [show],
  );
  const replace = useCallback(
    (next: Design, id = newId()) => {
      const before = latest.current.doc;
      const kept = keep(before, picture());
      show({ id, design: withItem(next) });
      if (empty(before.design)) setNotice(null);
      else sayOpened(before);
      return kept;
    },
    [keep, picture, show, sayOpened],
  );
  useEffect(() => {
    if (!first.replaced) return;
    keep(first.replaced, Promise.resolve(null));
    sayOpened(first.replaced);
  }, [first, keep, sayOpened]);

  const startNew = useCallback(() => {
    const kept = replace({ ...newDesign(), items: [newItem('t1')] });
    setNotice(kept ? { kind: 'info', text: (w) => w.notice.kept } : null);
  }, [replace]);
  const openFile = useCallback(
    async (file: File) => {
      try {
        if (file.size > MAX_FILE_BYTES) throw new DesignError('not-a-design');
        replace(parseDesign(await file.text()));
      } catch (e) {
        const code = e instanceof DesignError ? e.code : 'damaged';
        setNotice({ kind: 'error', text: (w) => w.openError[code].file });
      }
    },
    [replace],
  );
  const openSaved = useCallback((s: SavedDesign) => replace(s.design, s.id), [replace]);

  const remove = useCallback(async (id: string) => {
    try {
      await deleteDesign(id);
      setSaved((list) => list.filter((s) => s.id !== id));
    } catch (e) {
      console.error(e);
      setNotice({ kind: 'error', text: (w) => w.notice.notDeleted });
    }
  }, []);
  /** Another tab may have saved or deleted designs. */
  const refresh = useCallback(async () => {
    const now = await loadStored();
    if (now) setSaved(now.saved);
  }, []);

  const retry = useCallback(() => {
    setNotice(null);
    setFailed(null);
    engine.current?.show(latest.current.doc.design);
  }, []);

  useEffect(() => {
    const e = new Engine();
    engine.current = e;
    e.onPreview = (preview, design) => {
      setBuilt({ preview, design });
      setNotice((n) => (n?.untilBuilt ? null : n));
    };
    e.onError = (error, design) => {
      console.error(error);
      setFailed(design);
      const why = error.reason === 'network' ? 'offline' : 'notBuilt';
      setNotice({ kind: 'error', text: (w) => w.notice[why], action: { label: (w) => w.notice.tryAgain, run: retry }, untilBuilt: true });
    };
    return () => e.dispose();
  }, [retry]);

  const [keepDraft] = useState(() => {
    let told = stored === null;
    return draftKeeper((e) => {
      console.error(e);
      if (!told) setNotice(NOT_KEEPING);
      told = true;
    });
  });
  useEffect(() => engine.current?.show(design), [design]);
  useEffect(() => keepDraft(doc), [doc, keepDraft]);

  // The link is in the design now. Leaving it in the address bar would bring it back on reload.
  useEffect(() => {
    const clearHash = (): void => window.history.replaceState(null, '', location.pathname + location.search);
    if (hasDesignLink(location.hash)) clearHash();
    const onHash = (): void => {
      if (!hasDesignLink(location.hash)) return;
      try {
        replace(decodeLink(location.hash));
      } catch (e) {
        if (e instanceof DesignError) setNotice({ kind: 'error', text: (w) => w.openError[e.code].link });
      }
      clearHash();
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [replace]);

  const goBack = useCallback(() => setHistory(undo), []);
  const goForward = useCallback(() => setHistory(redo), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('dialog[open]')) return;
      // On an Arabic keyboard the Z key types a letter of its own, so go by its place instead.
      const key = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : e.code.replace('Key', '').toLowerCase();
      if (key !== 'z' && !(key === 'y' && !e.shiftKey)) return;
      e.preventDefault();
      if (key === 'y' || e.shiftKey) goForward();
      else goBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goBack, goForward]);

  const add = useCallback(() => {
    const { doc, preview, item } = latest.current;
    const added = addItem(doc.design, preview?.items ?? [], item.id);
    edit(() => added.design);
    setSelectedId(added.id);
  }, [edit]);
  const removeName = useCallback((id: string) => edit((d) => removeItem(d, id)), [edit]);

  const fonts = useMemo(() => merge(uploads, design.fonts), [uploads, design.fonts]);
  const applyFont = useCallback(
    (fontId: string, among: UploadedFont[]) => {
      const { id } = latest.current.item;
      edit((d) =>
        keepUsedFonts({
          ...d,
          fonts: merge(d.fonts, among.filter((f) => f.id === fontId)),
          items: d.items.map((i) => (i.id === id ? { ...i, fontId, fallbackFontId: null } : i)),
        }),
      );
    },
    [edit],
  );
  const pickFont = useCallback((fontId: string) => applyFont(fontId, fonts), [applyFont, fonts]);
  const uploadFont = useCallback(
    async (file: File) => {
      try {
        if (file.size > MAX_FONT_BYTES) throw new EngineError('upload', 'too-big');
        const font = await engine.current!.font(file.name, new Uint8Array(await file.arrayBuffer()));
        setUploads((list) => merge(list, [font]));
        applyFont(font.id, [font]);
        setNotice(null);
      } catch (e) {
        const code = !(e instanceof EngineError) || e.reason === 'internal' ? null : e.reason === 'network' ? 'network' : (e.message as UploadErrorCode);
        setNotice({ kind: 'error', text: (w) => w.uploadError(code) });
      }
    },
    [applyFont],
  );

  const makeFile = useCallback(async (kind: FileKind, title: string): Promise<Uint8Array | null> => {
    try {
      return await engine.current!.file(kind, latest.current.doc.design, title);
    } catch (e) {
      console.error(e);
      const why = e instanceof EngineError && e.reason === 'network' ? 'noFileOffline' : 'noFile';
      setNotice({ kind: 'error', text: (w) => w.notice[why] });
      return null;
    }
  }, []);

  const isSaved = useMemo(() => saved.some((s) => s.id === doc.id && sameDesign(s.design, doc.design)), [saved, doc]);
  return {
    design, item, preview, state, notice, setNotice, select: setSelectedId, edit, editItem, editText, startAs, add, removeName,
    undo: history.past.length > 0 ? goBack : null,
    redo: history.future.length > 0 ? goForward : null,
    fonts, pickFont, uploadFont, openFile, startNew, makeFile,
    saved, isSaved, canSave: !isSaved && !empty(design), save, openSaved, remove, bringBack: store, refresh,
  };
}
