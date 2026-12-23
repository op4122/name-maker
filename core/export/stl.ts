import type { MeshData } from '../build.ts';

/** Binary STL of the whole solid. STL has no colours or units; slicers read it as mm. */
export function toStl({ positions, indices }: MeshData): Uint8Array {
  const count = indices.length / 3;
  const bytes = new Uint8Array(84 + 50 * count);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('Name Maker, millimetres'));
  view.setUint32(80, count, true);
  const p = (corner: number, axis: number): number => positions[indices[corner]! * 3 + axis]!;
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [t * 3, t * 3 + 1, t * 3 + 2];
    const u = [0, 1, 2].map((d) => p(b, d) - p(a, d));
    const v = [0, 1, 2].map((d) => p(c, d) - p(a, d));
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const length = Math.hypot(...n) || 1;
    let at = 84 + 50 * t;
    for (const value of [...n.map((x) => x / length), ...[a, b, c].flatMap((k) => [p(k, 0), p(k, 1), p(k, 2)])]) {
      view.setFloat32(at, value, true);
      at += 4;
    }
  }
  return bytes;
}
