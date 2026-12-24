import type { BuildResult, FootSpot, MeshData, Warning } from '../core/build.ts';
import type { Design } from '../core/design.ts';
import type { UploadedFont } from '../core/fonts/own.ts';
import type { UploadErrorCode } from '../core/fonts/upload.ts';
import type { Bounds, Polygons } from '../core/geom/poly.ts';
import type { Layout } from '../core/layout/suggest.ts';
import type { Summary } from '../core/export/summary.ts';

/** Something could not be downloaded. Trying again can help. */
export class NetworkError extends Error {}

export type FileKind = '3mf' | 'stl';

/** An item as it was built, for drawing and grabbing it on screen. */
export interface PreviewItem {
  id: string;
  /** Outline and box around 0,0, before the item is moved or turned. */
  paths: Polygons;
  box: Bounds;
  /** How far its upper face is above the bed. */
  top: number;
  /** Where and how large it was built, so a change can be shown before the next build. */
  x: number;
  y: number;
  rotation: number;
  size: number;
}

/** What the preview needs from a build. Spots arrive as thin plates, ready to draw. */
export interface Preview {
  parts: BuildResult['parts'];
  warnings: Omit<Warning, 'spots'>[];
  /** One entry per warning, or null when there is nothing to point at. */
  spots: (MeshData | null)[];
  exportable: boolean;
  items: PreviewItem[];
  layouts: Layout[];
  /** For something that stands: the level of its lower edge, which becomes the floor. */
  floor: number | null;
  /** The letters of a design on small feet, and which of them have one. */
  feet: FootSpot[] | null;
  /** For a stand that has no small feet yet: how deep they would have to be. */
  feetDepth: number | null;
  summary: Summary;
}

export type Request =
  | { id: number; type: 'build'; design: Design; siteRoot: string }
  | { id: number; type: 'file'; kind: FileKind; design: Design; title: string; siteRoot: string }
  | { id: number; type: 'font'; name: string; bytes: Uint8Array; siteRoot: string };

export type Response =
  | { id: number; ok: true; type: 'build'; preview: Preview }
  | { id: number; ok: true; type: 'file'; bytes: Uint8Array }
  | { id: number; ok: true; type: 'font'; font: UploadedFont }
  | { id: number; ok: false; reason: 'upload'; message: UploadErrorCode }
  | { id: number; ok: false; reason: 'network' | 'start' | 'internal'; message: string };
