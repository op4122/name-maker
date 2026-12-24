import { fontById } from './fonts/catalog.ts';
import { MAX_FONT_BYTES, ownFontId, type UploadedFont } from './fonts/own.ts';

export const DESIGN_VERSION = 6;

export type Align = 'start' | 'center' | 'end';
export type TextDirection = 'auto' | 'rtl' | 'ltr';
/** Where the numbers in a line go, as seen by a reader. */
export type NumberPlace = 'auto' | 'left' | 'middle' | 'right';
/** What joins loose dots and letters into one piece. */
export type Hold = 'backing' | 'bridges' | 'none';

/** All lengths in mm, angles in degrees anticlockwise. */
export interface TextItem {
  id: string;
  text: string;
  fontId: string;
  /** Font for words that `fontId` cannot draw. Null leaves those characters out. */
  fallbackFontId: string | null;
  size: number;
  color: string;
  /** Centre of the item. */
  x: number;
  y: number;
  rotation: number;
  /** How far in front of the back it begins, and how far it reaches from there. */
  start: number;
  height: number;
  /** False leaves the backing out behind this text. */
  backed: boolean;
  letterSpacing: number;
  /** Multiple of the font's own line height. */
  lineSpacing: number;
  align: Align;
  direction: TextDirection;
  numbers: NumberPlace;
  /** Added to every edge, to make thin strokes printable. */
  thicken: number;
  fillGaps: boolean;
}

/** The ways to arrange several texts that the app can work out by itself. */
export const LAYOUTS = ['across', 'overlap', 'cross', 'stack', 'row'] as const;
export type LayoutId = (typeof LAYOUTS)[number];

export type ProductKind = 'plain' | 'keychain' | 'stand';
/** What the design is made into. The settings of the other kinds are kept, for switching back. */
export interface Product {
  kind: ProductKind;
  ring: { place: 'top' | 'left' | 'right'; hole: number; wall: number };
  /** One plate to stand on, small feet under some letters, or the letters' own lower edge cut straight. */
  foot: { style: FootStyle; depth: number; thickness: number; under: LetterRef[] };
}
export type FootStyle = 'plate' | 'feet' | 'flat';
/** A letter of an item, counted from 0 in reading order. An empty list lets the app choose. */
export interface LetterRef {
  item: string;
  letter: number;
}

export interface Design {
  app: 'name-maker';
  version: typeof DESIGN_VERSION;
  name: string;
  mode: 'fused';
  /** Uploaded fonts that the items use. */
  fonts: UploadedFont[];
  items: TextItem[];
  hold: Hold;
  backing: { margin: number; thickness: number; color: string };
  bridge: { width: number; heightRatio: number };
  /** A rim around the letters, in its own colour. */
  outline: { show: boolean; margin: number; height: number; color: string };
  product: Product;
  /** The layout that the texts keep following while they are retyped. Null once one is moved by hand. */
  arrange: LayoutId | null;
}

export type DesignErrorCode = 'not-a-design' | 'newer-version' | 'damaged';

export class DesignError extends Error {
  readonly code: DesignErrorCode;
  constructor(code: DesignErrorCode) {
    super(code);
    this.name = 'DesignError';
    this.code = code;
  }
}

/** [lowest, highest] allowed value of every number a user can set. */
export const RANGE = {
  size: [5, 400],
  position: [-1000, 1000],
  rotation: [-180, 180],
  start: [0, 100],
  height: [0.4, 100],
  letterSpacing: [-20, 50],
  lineSpacing: [0.3, 4],
  thicken: [0, 3],
  backingMargin: [0.5, 30],
  backingThickness: [0.6, 20],
  bridgeWidth: [0.8, 20],
  bridgeHeightRatio: [0.2, 1],
  outlineMargin: [0.6, 8],
  outlineHeight: [0.4, 20],
  ringHole: [2, 20],
  ringWall: [1.6, 10],
  footDepth: [8, 80],
  footThickness: [2, 15],
} as const satisfies Record<string, readonly [number, number]>;

export const MAX_TEXT = 600;
export const MAX_ITEMS = 20;
export const MAX_FEET = 40;
/** No design file can be larger than this, even full of uploaded fonts. */
export const MAX_FILE_BYTES = MAX_ITEMS * MAX_FONT_BYTES * 1.4;

export function newItem(id: string): TextItem {
  return {
    id,
    text: '',
    fontId: 'cairo',
    fallbackFontId: null,
    size: 40,
    color: '#1F4E5F',
    x: 0,
    y: 0,
    rotation: 0,
    start: 0,
    height: 4,
    backed: true,
    letterSpacing: 0,
    lineSpacing: 1,
    align: 'center',
    direction: 'auto',
    numbers: 'auto',
    thicken: 0,
    fillGaps: false,
  };
}

export function newDesign(): Design {
  return {
    app: 'name-maker',
    version: DESIGN_VERSION,
    name: '',
    mode: 'fused',
    fonts: [],
    items: [],
    hold: 'backing',
    backing: { margin: 3, thickness: 2.4, color: '#F4EFE6' },
    bridge: { width: 2, heightRatio: 0.5 },
    outline: { show: false, margin: 1.4, height: 1.2, color: '#1B1B1F' },
    product: {
      kind: 'plain',
      ring: { place: 'top', hole: 5.5, wall: 3 },
      foot: { style: 'plate', depth: 30, thickness: 4, under: [] },
    },
    arrange: null,
  };
}

export const isEmpty = (d: Design): boolean => d.items.every((i) => i.text.trim() === '');
export const sameDesign = (a: Design, b: Design): boolean => a === b || fingerprint(a) === fingerprint(b);
/** What the maker screen shows when there is nothing else to show. */
export const sampleDesign = (): Design => ({ ...newDesign(), items: [{ ...newItem('t1'), text: 'منصور' }] });
/** True if nobody has made anything of it yet. */
export const isSample = (d: Design): boolean => isEmpty(d) || sameDesign(d, sampleDesign());
export function titleOf(design: Design): string {
  return design.name.trim() || design.items.map((i) => i.text.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' + ');
}

/** The texts that have a backing behind them. All of them if none is left that should have one. */
export function backedBy(design: Design): Set<string> {
  if (design.hold !== 'backing') return new Set();
  const written = design.items.filter((i) => i.text.trim() !== '');
  const chosen = written.filter((i) => i.backed);
  return new Set((chosen.length > 0 ? chosen : written).map((i) => i.id));
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Upgrades a design by exactly one version. Key N turns version N into N + 1.
 * Never edit an entry after release: old files depend on it.
 */
const UPGRADES: Record<number, (d: Json) => Json> = {
  // Version 2 lets the maker choose where numbers go. Before that, they were always automatic.
  1: (d) => ({ ...d, items: (d.items as unknown[]).map((i) => (isObject(i) ? { ...i, numbers: 'auto' } : i)) }),
  // Version 3 can carry uploaded fonts.
  2: (d) => ({ ...d, fonts: [] }),
  // Version 4 can be a keychain or a stand, and can have an outline in its own colour.
  3: (d) => ({
    ...d,
    outline: { show: false, margin: 1.4, height: 1.2, color: '#1B1B1F' },
    product: { kind: 'plain', ring: { place: 'top', hole: 5.5, wall: 3 }, foot: { style: 'plate', depth: 30, thickness: 4 } },
    arrange: null,
  }),
  // Version 5 lets a text begin in front of the back, and a stand have small feet.
  4: (d) => {
    const product = isObject(d.product) ? d.product : {};
    return {
      ...d,
      items: (d.items as unknown[]).map((i) => (isObject(i) ? { ...i, start: 0 } : i)),
      product: { ...product, foot: { ...(isObject(product.foot) ? product.foot : {}), under: [] } },
    };
  },
  // Version 6 can leave the backing out behind some texts.
  5: (d) => ({ ...d, items: (d.items as unknown[]).map((i) => (isObject(i) ? { ...i, backed: true } : i)) }),
};

function num(v: unknown, fallback: number, [min, max]: readonly [number, number]): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}
function oneOf<T extends string>(v: unknown, options: readonly T[], fallback: T): T {
  return options.includes(v as T) ? (v as T) : fallback;
}
function color(v: unknown, fallback: string): string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : fallback;
}
function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}
function knownFont(v: unknown, own: UploadedFont[]): string | null {
  return typeof v === 'string' && (fontById(v) || own.some((f) => f.id === v)) ? v : null;
}

/** A font whose data does not match its id was damaged or changed on the way. */
function readFonts(v: unknown): UploadedFont[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(isObject)
    .slice(0, MAX_ITEMS)
    .flatMap(({ id, name, data }) => (typeof data === 'string' && id === ownFontId(data) ? [{ id, name: str(name, 60) || 'My font', data }] : []));
}

/** Leaves out uploaded fonts that no item uses. Returns the same design if there are none. */
export function keepUsedFonts(design: Design): Design {
  const used = design.fonts.filter((f) => design.items.some((i) => i.fontId === f.id || i.fallbackFontId === f.id));
  return used.length === design.fonts.length ? design : { ...design, fonts: used };
}

/** Tells two designs apart without going through the megabytes of an uploaded font. */
export function fingerprint(design: Design): string {
  return JSON.stringify({ ...design, fonts: design.fonts.map((f) => f.id) });
}

function readItem(v: Json, id: string, own: UploadedFont[]): TextItem {
  const d = newItem(id);
  return {
    id,
    text: str(v.text, MAX_TEXT).replace(/\r\n?/g, '\n'),
    fontId: knownFont(v.fontId, own) ?? d.fontId,
    fallbackFontId: knownFont(v.fallbackFontId, own),
    size: num(v.size, d.size, RANGE.size),
    color: color(v.color, d.color),
    x: num(v.x, d.x, RANGE.position),
    y: num(v.y, d.y, RANGE.position),
    rotation: num(v.rotation, d.rotation, RANGE.rotation),
    start: num(v.start, d.start, RANGE.start),
    height: num(v.height, d.height, RANGE.height),
    backed: v.backed !== false,
    letterSpacing: num(v.letterSpacing, d.letterSpacing, RANGE.letterSpacing),
    lineSpacing: num(v.lineSpacing, d.lineSpacing, RANGE.lineSpacing),
    align: oneOf(v.align, ['start', 'center', 'end'], d.align),
    direction: oneOf(v.direction, ['auto', 'rtl', 'ltr'], d.direction),
    numbers: oneOf(v.numbers, ['auto', 'left', 'middle', 'right'], d.numbers),
    thicken: num(v.thicken, d.thicken, RANGE.thicken),
    fillGaps: v.fillGaps === true,
  };
}

function readFeet(v: unknown, items: TextItem[]): LetterRef[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(isObject)
    .slice(0, MAX_FEET)
    .flatMap(({ item, letter }) => (items.some((i) => i.id === item) && Number.isInteger(letter) && (letter as number) >= 0 ? [{ item: item as string, letter: letter as number }] : []));
}

/** Turns any parsed JSON into a usable design, or throws a DesignError. */
export function readDesign(value: unknown): Design {
  if (!isObject(value) || value.app !== 'name-maker' || !Array.isArray(value.items)) {
    throw new DesignError('not-a-design');
  }
  let v = value;
  if (typeof v.version !== 'number' || !Number.isInteger(v.version) || v.version < 1) {
    throw new DesignError('not-a-design');
  }
  if (v.version > DESIGN_VERSION) throw new DesignError('newer-version');
  for (let from = v.version; from < DESIGN_VERSION; from++) {
    v = { ...UPGRADES[from]!(v), version: from + 1 };
  }

  const own = readFonts(v.fonts);
  const used = new Set<string>();
  const items = (v.items as unknown[])
    .filter(isObject)
    .slice(0, MAX_ITEMS)
    .map((raw) => {
      let id = str(raw.id, 40);
      while (id === '' || used.has(id)) id = nextId(used);
      used.add(id);
      return readItem(raw, id, own);
    });

  const d = newDesign();
  const part = (of: Json, key: string): Json => (isObject(of[key]) ? of[key] : {});
  const backing = part(v, 'backing');
  const bridge = part(v, 'bridge');
  const outline = part(v, 'outline');
  const product = part(v, 'product');
  const [ring, foot] = [part(product, 'ring'), part(product, 'foot')];
  return keepUsedFonts({
    app: 'name-maker',
    version: DESIGN_VERSION,
    name: str(v.name, 120),
    mode: 'fused',
    fonts: own,
    items,
    hold: oneOf(v.hold, ['backing', 'bridges', 'none'], d.hold),
    backing: {
      margin: num(backing.margin, d.backing.margin, RANGE.backingMargin),
      thickness: num(backing.thickness, d.backing.thickness, RANGE.backingThickness),
      color: color(backing.color, d.backing.color),
    },
    bridge: {
      width: num(bridge.width, d.bridge.width, RANGE.bridgeWidth),
      heightRatio: num(bridge.heightRatio, d.bridge.heightRatio, RANGE.bridgeHeightRatio),
    },
    outline: {
      show: outline.show === true,
      margin: num(outline.margin, d.outline.margin, RANGE.outlineMargin),
      height: num(outline.height, d.outline.height, RANGE.outlineHeight),
      color: color(outline.color, d.outline.color),
    },
    product: {
      kind: oneOf(product.kind, ['plain', 'keychain', 'stand'], d.product.kind),
      ring: {
        place: oneOf(ring.place, ['top', 'left', 'right'], d.product.ring.place),
        hole: num(ring.hole, d.product.ring.hole, RANGE.ringHole),
        wall: num(ring.wall, d.product.ring.wall, RANGE.ringWall),
      },
      foot: {
        style: oneOf(foot.style, ['plate', 'feet', 'flat'], d.product.foot.style),
        depth: num(foot.depth, d.product.foot.depth, RANGE.footDepth),
        thickness: num(foot.thickness, d.product.foot.thickness, RANGE.footThickness),
        under: readFeet(foot.under, items),
      },
    },
    arrange: LAYOUTS.find((l) => l === v.arrange) ?? null,
  });
}

export function nextId(used: ReadonlySet<string>): string {
  for (let n = 1; ; n++) if (!used.has(`t${n}`)) return `t${n}`;
}

export function parseDesign(json: string): Design {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    // Some other kind of file, or a design that lost its end on the way.
    throw new DesignError(json.trimStart().startsWith('{') ? 'damaged' : 'not-a-design');
  }
  return readDesign(value);
}

export function serializeDesign(design: Design): string {
  return JSON.stringify(design, null, 2) + '\n';
}
