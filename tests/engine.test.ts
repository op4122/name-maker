import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Design } from '../core/design.ts';
import { single } from './samples.ts';

/** Stands in for the geometry worker, and answers only when told to. */
class FakeWorker {
  static all: FakeWorker[] = [];
  readonly asked: { id: number; type: string; design: Design }[] = [];
  alive = true;
  private readonly hear: Record<string, (e: unknown) => void> = {};
  constructor() {
    FakeWorker.all.push(this);
  }
  addEventListener(name: string, f: (e: unknown) => void): void {
    this.hear[name] = f;
  }
  postMessage(m: { id: number; type: string; design: Design }): void {
    this.asked.push(m);
  }
  terminate(): void {
    this.alive = false;
  }
  answer(more: object): void {
    this.hear.message!({ data: { id: this.asked.at(-1)!.id, ...more } });
  }
}

const settle = (): Promise<void> => vi.advanceTimersByTimeAsync(0).then(() => undefined);
const named = (text: string): Design => single(text);

describe('engine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('document', { baseURI: 'http://localhost/' });
    FakeWorker.all = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const start = async () => {
    const { Engine } = await import('../ui/engine.ts');
    const engine = new Engine();
    const [shown, failed]: [string[], string[]] = [[], []];
    engine.onPreview = (_, d) => shown.push(d.items[0]!.text);
    engine.onError = (_, d) => failed.push(d.items[0]!.text);
    return { engine, shown, failed };
  };

  it('skips the designs in between while a build runs', async () => {
    const { engine, shown } = await start();
    ['A', 'AB', 'ABC'].forEach((t) => engine.show(named(t)));
    const worker = FakeWorker.all[0]!;
    worker.answer({ ok: true, type: 'build', preview: {} });
    await settle();
    expect(worker.asked.map((m) => m.design.items[0]!.text)).toEqual(['A', 'ABC']);
    worker.answer({ ok: true, type: 'build', preview: {} });
    await settle();
    expect(shown).toEqual(['A', 'ABC']);
    expect(FakeWorker.all).toHaveLength(1);
  });

  it('gives up a very long build once there is a newer design', async () => {
    const { engine, shown, failed } = await start();
    engine.show(named('huge'));
    vi.advanceTimersByTime(20_000);
    expect(FakeWorker.all[0]!.alive).toBe(true);
    engine.show(named('short'));
    await settle();
    expect(FakeWorker.all.map((w) => w.alive)).toEqual([false, true]);
    FakeWorker.all[1]!.answer({ ok: true, type: 'build', preview: {} });
    await settle();
    expect(shown).toEqual(['short']);
    expect(failed).toEqual([]);
  });

  it('starts afresh after the 3D engine broke', async () => {
    const { engine, shown, failed } = await start();
    engine.show(named('A'));
    FakeWorker.all[0]!.answer({ ok: false, reason: 'internal', message: 'memory access out of bounds' });
    await settle();
    expect(failed).toEqual(['A']);
    expect(FakeWorker.all[0]!.alive).toBe(false);
    engine.show(named('A'));
    FakeWorker.all[1]!.answer({ ok: true, type: 'build', preview: {} });
    await settle();
    expect(shown).toEqual(['A']);
  });
});
