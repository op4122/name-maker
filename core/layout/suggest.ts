import { simplifyPathsD } from 'clipper2-ts';
import { PRINT } from '../../config/print.ts';
import { areaOf, boundsOf, intersect, transform, type Bounds, type Polygons } from '../geom/poly.ts';
import type { LayoutId } from '../design.ts';
import { covered, hidesTooMuch, readable, type CoverLimit, type Standing } from './cover.ts';

export interface Placement {
  itemId: string;
  x: number;
  y: number;
  rotation: number;
  height: number;
}

export interface Layout {
  id: LayoutId;
  placements: Placement[];
}

export interface LayoutItem {
  id: string;
  /** The outline, centred on 0,0 and not turned. */
  paths: Polygons;
  height: number;
  /** Reads from right to left, so it comes first on the right. */
  rtl?: boolean;
}

/** Suggestions hide far less than the warning allows: every letter should still read at a glance. */
const GOOD: CoverLimit = { share: 0.1, piece: 0.15 };
/** Enough detail to judge a layout. */
const DETAIL = 0.1;
/** Each name stands this much higher than the one before it. */
const STEP = Math.max(1.2, PRINT.limits.minStep);

const boxOf = (paths: Polygons): Bounds => boundsOf(paths) ?? { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const touch = (a: Bounds, b: Bounds): boolean => a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
const boxOfAll = (placed: Standing[]): Bounds => boxOf(placed.flatMap((p) => p.paths));

/** Moves a finished layout so that its middle is at 0,0. */
function centred(id: LayoutId, items: LayoutItem[], at: Omit<Placement, 'itemId'>[]): Layout {
  const box = boxOfAll(at.map((p, i) => ({ height: p.height, paths: transform(items[i]!.paths, p.x, p.y, p.rotation) })));
  const [dx, dy] = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
  const tidy = (n: number): number => Math.round(n * 100) / 100;
  return { id, placements: at.map((p, i) => ({ ...p, itemId: items[i]!.id, x: tidy(p.x - dx), y: tidy(p.y - dy) })) };
}

/** Slides each name up behind the next until just before it gets hard to read. */
function overlap(items: LayoutItem[], heights: number[]): Omit<Placement, 'itemId'>[] | null {
  const placed: Standing[] = [{ paths: items[0]!.paths, height: heights[0]! }];
  const at = [{ x: 0, y: 0, rotation: 0, height: heights[0]! }];
  for (let k = 1; k < items.length; k++) {
    const { paths } = items[k]!;
    const box = boxOf(paths);
    const boxes = placed.map((p) => boxOf(p.paths));
    const before = boxOfAll(placed);
    const middle = (before.minX + before.maxX) / 2;
    const tall = Math.min(box.maxY - box.minY, before.maxY - before.minY);
    const wide = Math.max(box.maxX - box.minX, before.maxX - before.minX);
    let best: { x: number; y: number; score: number } | null = null;
    for (const aside of [0, 0.06, -0.06, 0.12, -0.12]) {
      for (let depth = 0.08; depth <= 0.7; depth += 0.05) {
        const x = middle + aside * wide;
        const y = before.minY - box.maxY + depth * tall;
        const score = depth - Math.abs(aside);
        if (best && score <= best.score) continue;
        const moved = transform(paths, x, y);
        const touching = areaOf(intersect(moved, placed.at(-1)!.paths));
        const near = { minX: box.minX + x, maxX: box.maxX + x, minY: box.minY + y, maxY: box.maxY + y };
        const around = placed.filter((_, i) => touch(boxes[i]!, near));
        if (touching > 5 && readable([...around, { paths: moved, height: heights[k]! }], GOOD)) best = { x, y, score };
      }
    }
    if (!best) return null;
    placed.push({ paths: transform(paths, best.x, best.y), height: heights[k]! });
    at.push({ x: best.x, y: best.y, rotation: 0, height: heights[k]! });
  }
  // Only neighbours were compared on the way, so look once at the whole.
  return readable(placed) ? at : null;
}

/** A name across a much larger letter, a little below its middle, where it hides the least. */
function across(items: LayoutItem[], heights: number[]): Omit<Placement, 'itemId'>[] | null {
  const [letter, name] = [items[0]!, items[1]!];
  const [a, b] = [boxOf(letter.paths), boxOf(name.paths)];
  const tall = a.maxY - a.minY;
  if (tall < 1.4 * (b.maxY - b.minY)) return null;
  const x = (a.minX + a.maxX - b.minX - b.maxX) / 2;
  let best: { y: number; score: number } | null = null;
  for (let at = 0.25; at <= 0.6; at += 0.025) {
    const y = a.minY + at * tall - (b.minY + b.maxY) / 2;
    const [hidden] = covered([{ paths: letter.paths, height: 0 }, { paths: transform(name.paths, x, y), height: 1 }]);
    if (!hidden || hidesTooMuch(hidden)) continue;
    const score = hidden.share + 0.4 * Math.abs(at - 0.4);
    if (!best || score < best.score) best = { y, score };
  }
  return best && [{ x: 0, y: 0, rotation: 0, height: heights[0]! }, { x, y: best.y, rotation: 0, height: heights[1]! }];
}

/** The second name upright through the first, near its middle, where it hides the least. */
function cross(items: LayoutItem[], heights: number[]): Omit<Placement, 'itemId'>[] | null {
  const [a, b] = [items[0]!, items[1]!];
  const box = boxOf(a.paths);
  const wide = box.maxX - box.minX;
  for (const aside of [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15, 0.2, -0.2, 0.25, -0.25, 0.3, -0.3, 0.35, -0.35]) {
    const x = aside * wide;
    const upright = transform(b.paths, x, 0, 90);
    const pair = [{ paths: a.paths, height: heights[0]! }, { paths: upright, height: heights[1]! }];
    if (areaOf(intersect(a.paths, upright)) > 5 && readable(pair)) {
      return [{ x: 0, y: 0, rotation: 0, height: heights[0]! }, { x, y: 0, rotation: 90, height: heights[1]! }];
    }
  }
  return null;
}

/** Names one after another along an axis, with a small space between them. */
function apart(items: LayoutItem[], axis: 'x' | 'y'): Omit<Placement, 'itemId'>[] {
  const sizes = items.map(({ paths }) => {
    const b = boxOf(paths);
    return { w: b.maxX - b.minX, h: b.maxY - b.minY, cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2 };
  });
  const space = (axis === 'x' ? 0.35 : 0.12) * Math.min(...sizes.map((s) => s.h));
  // Down the page, or along the line in reading direction.
  const forward = axis === 'x' && !items[0]!.rtl ? 1 : -1;
  let edge = 0;
  return items.map(({ height }, i) => {
    const { w, h, cx, cy } = sizes[i]!;
    const length = axis === 'x' ? w : h;
    const centre = edge + (forward * length) / 2;
    edge += forward * (length + space);
    return axis === 'x' ? { x: centre - cx, y: -cy, rotation: 0, height } : { x: -cx, y: centre - cy, rotation: 0, height };
  });
}

/** Ways to combine the names, best first. None when there is only one. */
export function suggestLayouts(all: LayoutItem[]): Layout[] {
  const items = all.filter((i) => i.paths.length > 0).map((i) => ({ ...i, paths: simplifyPathsD(i.paths, DETAIL, true) }));
  if (items.length < 2) return [];
  const heights = items.map((_, i) => Math.round((items[0]!.height + i * STEP) * 100) / 100);
  const found: Layout[] = [];
  const add = (id: LayoutId, at: Omit<Placement, 'itemId'>[] | null): void => {
    if (at) found.push(centred(id, items, at));
  };
  if (items.length === 2) add('across', across(items, heights));
  add('overlap', overlap(items, heights));
  if (items.length === 2) add('cross', cross(items, heights));
  add('stack', apart(items, 'y'));
  add('row', apart(items, 'x'));
  return found;
}
