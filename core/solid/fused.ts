import type { Polygons } from '../geom/poly.ts';
import type { Manifold, ManifoldLib } from './manifold.ts';

export interface MeshData {
  /** x, y, z of each corner, in mm. */
  positions: Float32Array;
  /** Three corners per triangle, anticlockwise from outside. */
  indices: Uint32Array;
}

export interface Part {
  name: string;
  color: string;
  mesh: MeshData;
}

/** A shape with straight sides. Where layers overlap, the earlier one keeps the space. */
export interface Layer {
  name: string;
  color: string;
  paths: Polygons;
  /** Where it begins above the bed. On the bed if left out. */
  bottom?: number;
  top: number;
}

export interface FusedSolid {
  solid: MeshData;
  parts: Part[];
  pieces: number;
  volume: number;
  size: { x: number; y: number; z: number };
}

function toMesh(m: Manifold): MeshData {
  const mesh = m.getMesh();
  return { positions: mesh.vertProperties, indices: mesh.triVerts };
}

/** Levels that are meant to be the same become exactly the same, so layers that meet there join. */
const level = (z: number): number => Math.round(z * 1000) / 1000;

/**
 * Puts every layer at its level and merges them into one solid, plus one part per colour.
 * The parts share faces but no space, so together they are exactly the solid.
 */
export function fuse(lib: ManifoldLib, layers: Layer[]): FusedSolid {
  const made: Manifold[] = [];
  const keep = (m: Manifold): Manifold => {
    made.push(m);
    return m;
  };
  try {
    const raw = layers.map(({ paths, bottom = 0, top }) => {
      const [from, to] = [level(bottom), level(top)];
      const block = keep(lib.Manifold.extrude(paths.map((p) => p.map(({ x, y }): [number, number] => [x, y])), to - from));
      return from === 0 ? block : keep(block.translate(0, 0, from));
    });
    const whole = keep(lib.Manifold.union(raw));

    const colors = [...new Set(layers.map((l) => l.color))];
    const parts = colors.map((color): Part => {
      const own = layers.flatMap((layer, i) => {
        if (layer.color !== color) return [];
        const before = raw.slice(0, i).filter((_, j) => layers[j]!.color !== color);
        return [before.length === 0 ? raw[i]! : keep(raw[i]!.subtract(keep(lib.Manifold.union(before))))];
      });
      const names = [...new Set(layers.filter((l) => l.color === color).map((l) => l.name))];
      return { name: names.join(' + '), color, mesh: toMesh(keep(lib.Manifold.union(own))) };
    });

    const pieces = whole.decompose();
    made.push(...pieces);
    const { min, max } = whole.boundingBox();
    return {
      solid: toMesh(whole),
      parts: parts.filter((p) => p.mesh.indices.length > 0),
      pieces: pieces.length,
      volume: whole.volume(),
      size: { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] },
    };
  } finally {
    // Solids live outside the JavaScript heap and are not freed on their own.
    for (const m of new Set(made)) m.delete();
  }
}
