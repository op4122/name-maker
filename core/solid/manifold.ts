import createManifold, { type ManifoldToplevel, type Manifold } from 'manifold-3d';

export type ManifoldLib = ManifoldToplevel;
export type { Manifold };

let loading: Promise<ManifoldLib> | null = null;

/** Starts the solid engine once. The browser passes the address of its .wasm file. */
export function loadManifold(wasmUrl?: string): Promise<ManifoldLib> {
  loading ??= createManifold(wasmUrl ? { locateFile: () => wasmUrl } : undefined).then((lib) => {
    lib.setup();
    return lib;
  });
  return loading;
}
