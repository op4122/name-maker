import { readDesign, type Design } from '../../core/design.ts';
import type { UploadedFont } from '../../core/fonts/own.ts';

/** A design with the id it keeps through every change, so saving again updates the right one. */
export interface Doc {
  id: string;
  design: Design;
}
export interface SavedDesign extends Doc {
  name: string;
  picture: Blob | null;
  savedAt: number;
}
export interface Stored {
  /** What was on screen, kept without asking so that closing the page loses nothing. */
  draft: Doc | null;
  /** Newest first. */
  saved: SavedDesign[];
  fonts: UploadedFont[];
}

// Other sites on the same github.io address share this storage, so the name says whose it is.
const NAME = 'name-maker';
const DESIGNS = 'designs';
const FONTS = 'fonts';
const DRAFT = 'draft';
/** Some browsers never answer when storage is locked. The app must open anyway. */
const PATIENCE = 4000;

let opening: Promise<IDBDatabase> | null = null;
function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(DESIGNS, { keyPath: 'id' });
      request.result.createObjectStore(FONTS, { keyPath: 'id' });
      request.result.createObjectStore(DRAFT);
    };
    request.onsuccess = () => {
      // Lets a newer version of the app in another tab upgrade the storage.
      request.result.onversionchange = () => {
        request.result.close();
        opening = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    setTimeout(() => reject(new Error('Storage does not answer')), PATIENCE);
  });
  opening.catch(() => (opening = null));
  return opening;
}

/** Runs one all-or-nothing transaction. Only its end counts: a full disk shows up there. */
async function run(mode: IDBTransactionMode, work: (store: (name: string) => IDBObjectStore) => void): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([DESIGNS, FONTS, DRAFT], mode);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('Not stored'));
    work((name) => transaction.objectStore(name));
  });
}

/** Uploaded fonts are stored once and shared by all designs, instead of inside each. */
const known = new Set<string>();
async function write(name: string, entry: Doc, key?: string): Promise<void> {
  const fonts = entry.design.fonts.filter((f) => !known.has(f.id));
  await run('readwrite', (store) => {
    fonts.forEach((f) => store(FONTS).put(f));
    store(name).put({ ...entry, design: { ...entry.design, fonts: [] } }, key);
  });
  fonts.forEach((f) => known.add(f.id));
}

/** Reads a stored design through the same checks and upgrades as a file. */
function revive<T extends Doc>(entry: T, fonts: UploadedFont[]): T[] {
  try {
    const items = JSON.stringify(entry.design.items);
    return [{ ...entry, design: readDesign({ ...entry.design, fonts: fonts.filter((f) => items.includes(f.id)) }) }];
  } catch {
    return [];
  }
}

/** What the browser kept. Null if it keeps nothing. */
export const loadStored = (): Promise<Stored | null> =>
  readStored().catch((e: unknown) => {
    console.error(e);
    return null;
  });

async function readStored(): Promise<Stored> {
  let draft: IDBRequest<Doc | undefined>;
  let saved: IDBRequest<SavedDesign[]>;
  let fonts: IDBRequest<UploadedFont[]>;
  await run('readonly', (store) => {
    draft = store(DRAFT).get(DRAFT);
    saved = store(DESIGNS).getAll();
    fonts = store(FONTS).getAll();
  });
  const own = fonts!.result;
  own.forEach((f) => known.add(f.id));
  return {
    draft: draft!.result ? (revive(draft!.result, own)[0] ?? null) : null,
    saved: saved!.result.flatMap((s) => revive({ ...s, picture: unpack(s.picture) }, own)).sort((a, b) => b.savedAt - a.savedAt),
    fonts: own,
  };
}

/** Safari's private windows cannot store a Blob, so the picture goes in as plain bytes. */
interface StoredPicture {
  type: string;
  bytes: ArrayBuffer;
}
const unpack = (p: Blob | StoredPicture | null): Blob | null => (p === null || p instanceof Blob ? p : new Blob([p.bytes], { type: p.type }));

export async function saveDesign(entry: SavedDesign): Promise<void> {
  const { picture } = entry;
  const stored: StoredPicture | null = picture && { type: picture.type, bytes: await picture.arrayBuffer() };
  await write(DESIGNS, { ...entry, picture: stored } as Doc);
}
export const deleteDesign = (id: string): Promise<void> => run('readwrite', (store) => store(DESIGNS).delete(id));

/** Keeps the newest draft. While one is being written, only the latest waits behind it. */
export function draftKeeper(failed: (e: unknown) => void): (draft: Doc) => void {
  let next: Doc | null = null;
  let busy = false;
  const work = async (): Promise<void> => {
    busy = true;
    while (next) {
      const now: Doc = next;
      next = null;
      await write(DRAFT, now, DRAFT).catch(failed);
    }
    busy = false;
  };
  return (draft) => {
    next = draft;
    if (!busy) void work();
  };
}
