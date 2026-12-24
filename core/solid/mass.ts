import { union, type Polygons } from '../geom/poly.ts';

export interface Mass {
  volume: number;
  x: number;
  y: number;
  z: number;
}

/** Area and centre of a merged shape. Holes run the other way round, so they subtract themselves. */
function section(paths: Polygons): { area: number; x: number; y: number } {
  let [twice, x, y] = [0, 0, 0];
  for (const path of paths) {
    let a = path[path.length - 1]!;
    for (const b of path) {
      const cross = a.x * b.y - b.x * a.y;
      twice += cross;
      x += (a.x + b.x) * cross;
      y += (a.y + b.y) * cross;
      a = b;
    }
  }
  return twice === 0 ? { area: 0, x: 0, y: 0 } : { area: twice / 2, x: x / (3 * twice), y: y / (3 * twice) };
}

/** Centre of mass of layers, as if they were filled evenly. */
export function massOf(layers: { paths: Polygons; top: number; bottom?: number }[]): Mass {
  const levels = [...new Set(layers.flatMap((l) => [l.bottom ?? 0, l.top]))].sort((a, b) => a - b);
  const sum = { volume: 0, x: 0, y: 0, z: 0 };
  levels.slice(1).forEach((to, i) => {
    const from = levels[i]!;
    const { area, x, y } = section(union(layers.filter((l) => (l.bottom ?? 0) <= from && l.top >= to).flatMap((l) => l.paths)));
    const volume = area * (to - from);
    sum.volume += volume;
    sum.x += volume * x;
    sum.y += volume * y;
    sum.z += volume * ((from + to) / 2);
  });
  const { volume } = sum;
  return volume === 0 ? sum : { volume, x: sum.x / volume, y: sum.y / volume, z: sum.z / volume };
}
