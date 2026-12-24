import type { Design } from '../core/design.ts';
import type { FileKind, Preview, Request, Response } from '../worker/protocol.ts';

type WithoutId<T> = T extends unknown ? Omit<T, 'id' | 'siteRoot'> : never;

export class EngineError extends Error {
  readonly reason: 'network' | 'internal';
  constructor(reason: 'network' | 'internal', message: string) {
    super(message);
    this.reason = reason;
  }
}

/**
 * Talks to the geometry worker. While a build is running, only the newest design waits
 * behind it: the ones in between are skipped, so fast typing never piles up work.
 */
export class Engine {
  private readonly siteRoot = new URL(import.meta.env.BASE_URL, document.baseURI).href;
  private readonly waiting = new Map<number, { resolve: (r: Response & { ok: true }) => void; reject: (e: EngineError) => void }>();
  private worker: Worker | null = null;
  private nextId = 1;
  private busy = false;
  private newest: Design | null = null;

  /** Called with each finished build. `current` is false when a newer one is on its way. */
  onPreview: (preview: Preview, current: boolean) => void = () => {};
  onError: (error: EngineError) => void = () => {};

  show(design: Design): void {
    this.newest = design;
    if (!this.busy) void this.run();
  }

  async file(kind: FileKind, design: Design, title: string): Promise<Uint8Array> {
    const answer = await this.ask({ type: 'file', kind, design, title });
    if (answer.type !== 'file') throw new EngineError('internal', 'Unexpected answer');
    return answer.bytes;
  }

  dispose(): void {
    this.worker?.terminate();
  }

  private start(): Worker {
    const worker = new Worker(new URL('../worker/geometry.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', ({ data }: MessageEvent<Response>) => {
      const job = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.ok) job?.resolve(data);
      else if (data.reason === 'start') this.drop(data.message, job);
      else job?.reject(new EngineError(data.reason, data.message));
    });
    worker.addEventListener('error', (e) => this.drop(e.message || 'The 3D engine did not load'));
    return worker;
  }

  /** A worker that failed to load stays broken, so the next request starts a new one. */
  private drop(message: string, job?: { reject: (e: EngineError) => void }): void {
    this.worker?.terminate();
    this.worker = null;
    const error = new EngineError('network', message);
    job?.reject(error);
    for (const other of this.waiting.values()) other.reject(error);
    this.waiting.clear();
  }

  private async run(): Promise<void> {
    this.busy = true;
    while (this.newest) {
      const design = this.newest;
      this.newest = null;
      try {
        const answer = await this.ask({ type: 'build', design });
        if (answer.type === 'build') this.onPreview(answer.preview, this.newest === null);
      } catch (e) {
        if (this.newest === null) this.onError(e as EngineError);
      }
    }
    this.busy = false;
  }

  private ask(request: WithoutId<Request>): Promise<Response & { ok: true }> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker ??= this.start();
      this.worker.postMessage({ ...request, id, siteRoot: this.siteRoot });
    });
  }
}
