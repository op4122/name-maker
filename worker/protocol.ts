import type { BuildResult, MeshData, Warning } from '../core/build.ts';
import type { Design } from '../core/design.ts';
import type { Summary } from '../core/export/summary.ts';

/** Something could not be downloaded. Trying again can help. */
export class NetworkError extends Error {}

export type FileKind = '3mf' | 'stl';

/** What the preview needs from a build. Spots arrive as thin plates, ready to draw. */
export interface Preview {
  parts: BuildResult['parts'];
  warnings: Omit<Warning, 'spots'>[];
  /** One entry per warning, or null when there is nothing to point at. */
  spots: (MeshData | null)[];
  exportable: boolean;
  summary: Summary;
}

export type Request =
  | { id: number; type: 'build'; design: Design; siteRoot: string }
  | { id: number; type: 'file'; kind: FileKind; design: Design; title: string; siteRoot: string };

export type Response =
  | { id: number; ok: true; type: 'build'; preview: Preview }
  | { id: number; ok: true; type: 'file'; bytes: Uint8Array }
  | { id: number; ok: false; reason: 'network' | 'start' | 'internal'; message: string };
