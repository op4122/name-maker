import type { UploadErrorCode } from '../core/fonts/upload.ts';
import { NetworkError, type Request, type Response } from './protocol.ts';

// The shaping library is still loading when its module is imported, and messages that arrive
// before anyone listens are lost. So this file listens at once and waits for the rest.
const service = import('./service.ts');
service.catch(() => {});

// One at a time: two builds must never share the solid engine half way through.
let queue: Promise<void> = Promise.resolve();
self.addEventListener('message', ({ data }: MessageEvent<Request>) => {
  queue = queue.then(async () => {
    let started = false;
    try {
      const { answer } = await service;
      started = true;
      self.postMessage(await answer(data));
    } catch (e) {
      if (e instanceof Error && e.name === 'UploadError') {
        self.postMessage({ id: data.id, ok: false, reason: 'upload', message: e.message as UploadErrorCode } satisfies Response);
        return;
      }
      const reason = !started ? 'start' : e instanceof NetworkError ? 'network' : 'internal';
      self.postMessage({ id: data.id, ok: false, reason, message: e instanceof Error ? e.message : String(e) } satisfies Response);
    }
  });
});
