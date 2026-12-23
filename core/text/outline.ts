import type { LoadedFont } from '../fonts/store.ts';
import { CURVE_TOLERANCE, union, type Polygons } from '../geom/poly.ts';

interface Point {
  x: number;
  y: number;
}

/** One glyph as closed outlines in mm, with its own overlaps already merged. */
export function glyphOutline(font: LoadedFont, glyphId: number, scale: number): Polygons {
  const paths: Point[][] = [];
  let path: Point[] = [];
  let at: Point = { x: 0, y: 0 };
  const flush = (): void => {
    if (path.length > 2) paths.push(path);
    path = [];
  };
  const curve = (points: Point[]): void => {
    // The control polygon's bend bounds how far a straight line strays from the curve.
    const n = points.length - 1;
    let bend = 0;
    for (let i = 0; i + 2 <= n; i++) {
      const [a, b, c] = [points[i]!, points[i + 1]!, points[i + 2]!];
      bend = Math.max(bend, Math.hypot(a.x - 2 * b.x + c.x, a.y - 2 * b.y + c.y));
    }
    const steps = Math.max(1, Math.ceil(Math.sqrt(((n * (n - 1)) / 8) * (bend / CURVE_TOLERANCE))));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      let level = points;
      while (level.length > 1) {
        level = level.slice(1).map((p, i) => ({
          x: level[i]!.x + (p.x - level[i]!.x) * t,
          y: level[i]!.y + (p.y - level[i]!.y) * t,
        }));
      }
      path.push(level[0]!);
    }
    at = points[n]!;
  };

  for (const { type, values } of font.hb.glyphToJson(glyphId)) {
    const p: Point[] = [];
    for (let i = 0; i + 1 < values.length; i += 2) p.push({ x: values[i]! * scale, y: values[i + 1]! * scale });
    if (type === 'M') {
      flush();
      at = p[0]!;
      path.push(at);
    } else if (type === 'L') {
      at = p[0]!;
      path.push(at);
    } else if (type === 'Q' || type === 'C') {
      curve([at, ...p]);
    } else if (type === 'Z') {
      flush();
    }
  }
  flush();
  return union(paths);
}
