import type { Design } from '../core/design.ts';
import type { UploadedFont } from '../core/fonts/own.ts';
import type { FileKind, Preview, Request, Response } from '../worker/protocol.ts';

type WithoutId<T> = T extends unknown ? Omit<T, 'id' | 'siteRoot'> : never;

export class EngineError extends Error {
  readonly reason: 'network' | 'internal' | 'upload';
  constructor(reason: 'network' | 'internal' | 'upload', message: string) {
    super(message);
    this.reason = reason;
  }
}

/** A build this long gives way to a newer design, so a huge text never locks anyone out. In milliseconds. */
const PATIENCE = 8000;

/**
 * Talks to the geometry worker. While a build is running, only the newest design waits
 * behind it: the ones in between are skipped, so fast typing never piles up work.
 */
export class Engine {
  private readonly siteRoot = new URL(import.meta.env.BASE_URL, document.baseURI).href;
  private readonly waiting = new Map<number, { resolve: (r: Response & { ok: true }) => void; reject: (e: EngineError) => void }>();
  private worker: Worker | null = null;
  /** Uploaded fonts that the worker already has. They can be megabytes, so each is sent once. */
  private readonly sent = new Set<string>();
  private nextId = 1;
  private busy = false;
  /** When the build that is running began. */
  private since = 0;
  private newest: Design | null = null;

  /** Called with each finished build and the design it shows, which may no longer be the newest. */
  onPreview: (preview: Preview, design: Design) => void = () => {};
  onError: (error: EngineError, design: Design) => void = () => {};

  show(design: Design): void {
    this.newest = design;
    if (!this.busy) void this.run();
    else if (this.waiting.size === 1 && performance.now() - this.since > PATIENCE) this.drop('Took too long');
  }

  async file(kind: FileKind, design: Design, title: string): Promise<Uint8Array> {
    const answer = await this.ask({ type: 'file', kind, design, title });
    if (answer.type !== 'file') throw new EngineError('internal', 'Unexpected answer');
    return answer.bytes;
  }

  /** Checks an uploaded font. A refusal is an EngineError with reason 'upload' and its code as message. */
  async font(name: string, bytes: Uint8Array): Promise<UploadedFont> {
    const answer = await this.ask({ type: 'font', name, bytes });
    if (answer.type !== 'font') throw new EngineError('internal', 'Unexpected answer');
    return answer.font;
  }

  dispose(): void {
    this.stop();
  }

  private stop(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private start(): Worker {
    this.sent.clear();
    const worker = new Worker(new URL('../worker/geometry.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', ({ data }: MessageEvent<Response>) => {
      const job = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.ok) job?.resolve(data);
      else if (data.reason === 'start') this.drop(data.message, job);
      else {
        job?.reject(new EngineError(data.reason, data.message));
        // The solid engine may be out of memory or half way through something. The next try gets a new one.
        if (data.reason === 'internal' && this.waiting.size === 0) this.stop();
      }
    });
    worker.addEventListener('error', (e) => this.drop(e.message || 'The 3D engine did not load'));
    return worker;
  }

  /** A worker that failed to load stays broken, so the next request starts a new one. */
  private drop(message: string, job?: { reject: (e: EngineError) => void }): void {
    this.stop();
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
      this.since = performance.now();
      try {
        const answer = await this.ask({ type: 'build', design });
        if (answer.type === 'build') this.onPreview(answer.preview, design);
      } catch (e) {
        if (this.newest === null) this.onError(e as EngineError, design);
      }
    }
    this.busy = false;
  }

  private light(design: Design): Design {
    const fonts = design.fonts.map((f) => (this.sent.has(f.id) ? { ...f, data: '' } : f));
    design.fonts.forEach((f) => this.sent.add(f.id));
    return { ...design, fonts };
  }

  private ask(request: WithoutId<Request>): Promise<Response & { ok: true }> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker ??= this.start();
      const message = 'design' in request ? { ...request, design: this.light(request.design) } : request;
      this.worker.postMessage({ ...message, id, siteRoot: this.siteRoot });
    });
  }
}
