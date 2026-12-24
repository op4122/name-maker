import { fontById } from './fonts/catalog.ts';
import { ownFontId, type UploadedFont } from './fonts/own.ts';

export const DESIGN_VERSION = 3;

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
  height: number;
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
  height: [0.4, 100],
  letterSpacing: [-20, 50],
  lineSpacing: [0.3, 4],
  thicken: [0, 3],
  backingMargin: [0.5, 30],
  backingThickness: [0.6, 20],
  bridgeWidth: [0.8, 20],
  bridgeHeightRatio: [0.2, 1],
} as const satisfies Record<string, readonly [number, number]>;

export const MAX_TEXT = 600;
export const MAX_ITEMS = 20;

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
    height: 4,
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
  };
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
    height: num(v.height, d.height, RANGE.height),
    letterSpacing: num(v.letterSpacing, d.letterSpacing, RANGE.letterSpacing),
    lineSpacing: num(v.lineSpacing, d.lineSpacing, RANGE.lineSpacing),
    align: oneOf(v.align, ['start', 'center', 'end'], d.align),
    direction: oneOf(v.direction, ['auto', 'rtl', 'ltr'], d.direction),
    numbers: oneOf(v.numbers, ['auto', 'left', 'middle', 'right'], d.numbers),
    thicken: num(v.thicken, d.thicken, RANGE.thicken),
    fillGaps: v.fillGaps === true,
  };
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
  const backing = isObject(v.backing) ? v.backing : {};
  const bridge = isObject(v.bridge) ? v.bridge : {};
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
    throw new DesignError('damaged');
  }
  return readDesign(value);
}

export function serializeDesign(design: Design): string {
  return JSON.stringify(design, null, 2) + '\n';
}
