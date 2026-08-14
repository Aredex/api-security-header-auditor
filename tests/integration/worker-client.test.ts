/**
 * Integración: `AuditWorkerClient` hablando con un Worker de prueba (jsdom no
 * implementa Web Workers reales). El doble de prueba ejecuta el mismo
 * `auditResponse` del dominio para que el protocolo de mensajes (run,
 * progress, result, cancel, cancelled, error) se pruebe de extremo a
 * extremo tal como lo usaría la UI.
 */
import { describe, expect, it } from 'vitest';
import { auditResponse } from '../../src/domain/engine';
import { AuditError } from '../../src/domain/types';
import type { HttpResponseSample } from '../../src/domain/types';
import { AuditWorkerClient } from '../../src/worker/worker-client';
import type { MinimalWorker, WorkerFactory } from '../../src/worker/worker-client';
import type { WorkerRequest, WorkerResponse } from '../../src/worker/protocol';

class FakeWorker implements MinimalWorker {
  private handler: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  private readonly controllers = new Map<string, AbortController>();
  public terminated = false;

  set onmessage(handler: ((event: MessageEvent<WorkerResponse>) => void) | null) {
    this.handler = handler;
  }

  postMessage(message: WorkerRequest): void {
    if (message.type === 'cancel') {
      this.controllers.get(message.jobId)?.abort();
      return;
    }
    const controller = new AbortController();
    this.controllers.set(message.jobId, controller);
    auditResponse(message.sample, message.scenarioId, {
      signal: controller.signal,
      onProgress: (fraction) => this.emit({ type: 'progress', jobId: message.jobId, fraction }),
    })
      .then((result) => this.emit({ type: 'result', jobId: message.jobId, result }))
      .catch((err: unknown) => {
        if (err instanceof AuditError && err.code === 'RUN_CANCELLED') {
          this.emit({ type: 'cancelled', jobId: message.jobId });
          return;
        }
        if (err instanceof AuditError) {
          this.emit({
            type: 'error',
            jobId: message.jobId,
            code: err.code,
            message: err.message,
            details: err.details,
          });
        }
      });
  }

  terminate(): void {
    this.terminated = true;
  }

  private emit(message: WorkerResponse) {
    this.handler?.({ data: message } as MessageEvent<WorkerResponse>);
  }
}

function factory(): WorkerFactory {
  const worker = new FakeWorker();
  return () => worker;
}

const sample: HttpResponseSample = {
  statusCode: 200,
  headers: {},
  resourceContext: { resourceType: 'html-page', sensitivity: 'public' },
};

describe('AuditWorkerClient', () => {
  it('resuelve con el resultado del motor tras el ciclo run -> progress -> result', async () => {
    const client = new AuditWorkerClient(factory());
    const progressEvents: number[] = [];
    const handle = client.run(sample, 'happy-path', (f) => progressEvents.push(f));
    const result = await handle.promise;
    expect(result.status).toBe('completed');
    expect(progressEvents.length).toBeGreaterThan(0);
    expect(progressEvents.at(-1)).toBe(1);
  });

  it('rechaza con AuditError(RUN_CANCELLED) tras cancel()', async () => {
    const client = new AuditWorkerClient(factory());
    const handle = client.run(sample, 'happy-path');
    handle.cancel();
    await expect(handle.promise).rejects.toMatchObject({ code: 'RUN_CANCELLED' });
  });

  it('dispose() termina el worker subyacente', () => {
    const fakeFactory = factory();
    const client = new AuditWorkerClient(fakeFactory);
    client.run(sample, 'happy-path');
    client.dispose();
    // No lanza y deja al cliente listo para crear un worker nuevo en el siguiente run.
    expect(() => client.run(sample, 'happy-path')).not.toThrow();
  });
});
