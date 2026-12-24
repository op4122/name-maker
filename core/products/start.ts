import { newItem, nextId, RANGE, type Design, type TextItem } from '../design.ts';
import { fontById } from '../fonts/catalog.ts';

export const STARTS = ['stand', 'two-names', 'initial', 'keychain', 'plain'] as const;
export type StartId = (typeof STARTS)[number];

export interface Start {
  design: Design;
  /** An empty text that the user should fill in next. */
  typeInto: string | null;
}

const ARABIC = /\p{Script=Arabic}/u;
const isArabic = (i: TextItem): boolean => ARABIC.test(i.text);
const isEmpty = (i: TextItem): boolean => i.text.trim() === '';
const tidy = (n: number): number => Math.round(n * 100) / 100;

/** The first letter of a name, with its marks. */
export const initialOf = (text: string): string => (text.trim().match(/^\P{M}\p{M}*/u)?.[0] ?? '').toUpperCase();

/** Resizes everything together, so the largest text gets the wanted font size. */
export function resized(items: TextItem[], largest: number): TextItem[] {
  const by = largest / Math.max(...items.map((i) => i.size));
  return items.map((i) => ({ ...i, size: Math.max(RANGE.size[0], tidy(i.size * by)), x: tidy(i.x * by), y: tidy(i.y * by), letterSpacing: tidy(i.letterSpacing * by) }));
}

/** Gives the lowest item one height and each higher one a step more, keeping their order. */
function stepped(items: TextItem[], lowest: number, step: number): TextItem[] {
  const levels = [...new Set(items.map((i) => i.height))].sort((a, b) => a - b);
  return items.map((i) => ({ ...i, start: 0, height: tidy(lowest + step * levels.indexOf(i.height)) }));
}

const OTHER_COLORS = ['#D9A441', '#1F4E5F', '#C62F3B', '#6B4FA0'];
const differentFrom = (color: string): string => OTHER_COLORS.find((c) => c !== color)!;

/** Fonts that flow, for names in two languages. A font the user chose stays if it suits the language. */
function fontFor(item: TextItem, arabic: boolean, usual: string): string {
  const font = fontById(item.fontId);
  if (!font) return item.fontId;
  return font.script === (arabic ? 'arabic' : 'latin') && font.id !== newItem('').fontId ? font.id : usual;
}

/** True if the first text is nothing but the other one's first letter. */
const hasInitial = ([letter, name]: TextItem[]): boolean =>
  letter !== undefined && name !== undefined && letter.size > name.size && [...letter.text.trim()].length > 0 && letter.text === initialOf(letter.text);

/** Which product a design looks like now. */
export function startOf({ product, items, arrange }: Design): StartId {
  if (product.kind !== 'stand') return product.kind;
  if (items.length < 2) return 'stand';
  if (arrange === 'across' || hasInitial(items)) return 'initial';
  return items[0]!.size >= 1.5 * items[1]!.size ? 'two-names' : 'stand';
}

/** Turns a design into the starting point of a product. Every text the user typed is kept. */
export function startProduct(design: Design, id: StartId): Start {
  const lettered = hasInitial(design.items) && initialOf(design.items[1]!.text) === design.items[0]!.text;
  // The large letter and an empty second name came with another product, so they go with it.
  const typed = design.items.filter((i, k) => !(isEmpty(i) || (lettered && k === 0)));
  const items = typed.length > 0 ? typed : [design.items[0] ?? newItem('t1')];
  const fresh = (): TextItem => newItem(nextId(new Set(items.map((i) => i.id))));

  const make = (made: TextItem[], kind: Design['product']['kind'], margin: number, thickness: number, depth = 30): Design => ({
    ...design,
    items: made,
    hold: 'backing',
    backing: { ...design.backing, margin, thickness },
    // Whoever chose small feet does not want the plate back with every new product.
    product: { ...design.product, kind, foot: { ...design.product.foot, style: design.product.foot.style === 'feet' ? 'feet' : 'plate', depth, under: [] } },
    arrange: made.length > 1 && design.arrange !== 'across' ? design.arrange : null,
  });

  switch (id) {
    case 'plain':
      return { design: make(stepped(resized(items, 40), 4, 1.2), 'plain', 3, 2.4), typeInto: null };
    case 'keychain':
      return { design: make(stepped(resized(items, 22), 2, 0.8), 'keychain', 2.4, 2.4), typeInto: null };
    case 'stand':
      return { design: make(stepped(resized(items, 48), 5, 1.6), 'stand', 3, 3), typeInto: null };
    case 'two-names': {
      // The large name goes behind and the small one in front. Arabic goes behind if only one is Arabic.
      const first = items[0]!;
      const second = items[1] ?? { ...fresh(), color: differentFrom(first.color) };
      const arabicFirst = isEmpty(first) || isArabic(first);
      const arabicSecond = isEmpty(second) ? !arabicFirst : isArabic(second);
      const swap = arabicSecond && !arabicFirst;
      const [back, front] = swap ? [second, first] : [first, second];
      const [arabicBack, arabicFront] = swap ? [arabicSecond, arabicFirst] : [arabicFirst, arabicSecond];
      const pair = [
        { ...back, fontId: fontFor(back, arabicBack, arabicBack ? 'arefruqaa' : 'pacifico'), size: 76, start: 0, height: 5, x: 0, y: 0, rotation: 0 },
        { ...front, fontId: fontFor(front, arabicFront, arabicFront ? 'arefruqaa' : 'pacifico'), size: 38, start: 0, height: 7, x: 0, y: -34, rotation: 0 },
      ];
      if (back.color === front.color) pair[1]!.color = differentFrom(back.color);
      const made = make([...pair, ...items.slice(2)], 'stand', 3, 3, 45);
      return { design: { ...made, arrange: 'overlap' }, typeInto: pair.find(isEmpty)?.id ?? null };
    }
    case 'initial': {
      const own = items.length > 1 && [...items[0]!.text.trim()].length === 1;
      const names = own ? items.slice(1) : items;
      const name = names[0]!;
      const letter = own ? items[0]! : { ...fresh(), text: initialOf(name.text), fontId: name.fontId, color: differentFrom(name.color) };
      const made = make(
        [{ ...letter, size: 110, start: 0, height: 5, x: 0, y: 0, rotation: 0 }, ...names.map((n, k) => ({ ...n, size: 38, start: 0, height: tidy(7 + 1.6 * k), x: 0, y: -10 - 34 * k, rotation: 0 }))],
        'stand', 3, 3, 50,
      );
      return { design: { ...made, arrange: names.length === 1 ? 'across' : 'overlap' }, typeInto: isEmpty(name) ? name.id : null };
    }
  }
}

/** Small feet end where the letters do. Thin letters need feet that reach further than that. */
export function feetDepth(design: Design): number {
  const base = design.hold === 'backing' ? design.backing.thickness : 0;
  const drawn = design.items.filter((i) => i.text.trim() !== '');
  const back = Math.min(...drawn.map((i) => i.start));
  const front = Math.max(0, ...drawn.map((i) => i.start - back + base + i.height));
  return front < 15 ? 35 : Math.min(RANGE.footDepth[1], Math.ceil(front));
}

/** Changes one text. Feet chosen for its old letters go back to automatic. A large initial follows its name for as long as the app arranges them. */
export function retype(design: Design, id: string, text: string): Design {
  const [letter, name] = design.items;
  const follows = design.arrange === 'across' && name?.id === id && letter!.text === initialOf(name.text);
  const { foot } = design.product;
  return {
    ...design,
    product: foot.under.some((f) => f.item === id) ? { ...design.product, foot: { ...foot, under: [] } } : design.product,
    items: design.items.map((i) => (i.id === id ? { ...i, text } : follows && i === letter ? { ...i, text: initialOf(text) } : i)),
  };
}
