import type { TextItem } from '../../core/design.ts';
import type { PreviewItem } from '../../worker/protocol.ts';
import { toBed, type Point } from '../preview/grab.ts';

export interface Shape {
  id: string;
  color: string;
  paths: Point[][];
}

/** The outlines of the texts, each where `at` puts it. */
export function shapesOf(items: TextItem[], built: PreviewItem[], at: (item: TextItem) => Pick<TextItem, 'x' | 'y' | 'rotation'> | undefined = (i) => i): Shape[] {
  return items.flatMap((item) => {
    const b = built.find((p) => p.id === item.id);
    const to = at(item);
    if (!b || !to) return [];
    return [{ id: item.id, color: item.color, paths: b.paths.map((path) => path.map((p) => toBed(p, { x: to.x, y: to.y, rotation: to.rotation, size: item.size }, b.size))) }];
  });
}

export interface Box {
  left: number;
  right: number;
  low: number;
  high: number;
}
export function boxOf(shapes: Shape[]): Box | null {
  let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of shapes.flatMap((s) => s.paths.flat())) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  return left < right ? { left, right, low, high } : null;
}

/** SVG counts down the page, so up and down change places. */
export const pathOf = ({ paths }: Shape): string => paths.map((path) => `M${path.map((p) => `${p.x.toFixed(1)} ${(-p.y).toFixed(1)}`).join('L')}Z`).join('');
