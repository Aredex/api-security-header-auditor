/**
 * Wrapper del hilo principal para hablar con `audit.worker.ts`. Acepta una
 * fábrica de Worker inyectable para poder probarlo con un doble de prueba
 * sin depender de un Worker real (jsdom no implementa Web Workers).
 */
import { AuditError } from '../domain/types';
import type { AuditOutputEnvelope, HttpResponseSample } from '../domain/types';
import type { WorkerRequest, WorkerResponse } from './protocol';

export interface MinimalWorker {
  postMessage: (message: WorkerRequest) => void;
  terminate: () => void;
  set onmessage(handler: ((event: MessageEvent<WorkerResponse>) => void) | null);
}

export type WorkerFactory = () => MinimalWorker;

export function createBrowserWorkerFactory(): WorkerFactory {
  return () =>
    new Worker(new URL('./audit.worker.ts', import.meta.url), {
      type: 'module',
    });
}

function generateJobId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

export interface RunHandle {
  promise: Promise<AuditOutputEnvelope>;
  cancel: () => void;
}

export class AuditWorkerClient {
  private readonly createWorker: WorkerFactory;
  private worker: MinimalWorker | null = null;

  constructor(createWorker: WorkerFactory) {
    this.createWorker = createWorker;
  }

  private ensureWorker(): MinimalWorker {
    this.worker ??= this.createWorker();
    return this.worker;
  }

  run(
    sample: HttpResponseSample,
    scenarioId: string,
    onProgress?: (fraction: number) => void,
  ): RunHandle {
    const worker = this.ensureWorker();
    const jobId = generateJobId();

    const promise = new Promise<AuditOutputEnvelope>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data;
        if (message.jobId !== jobId) return;

        if (message.type === 'progress') {
          onProgress?.(message.fraction);
          return;
        }
        if (message.type === 'result') {
          resolve(message.result);
          return;
        }
        if (message.type === 'cancelled') {
          reject(new AuditError('RUN_CANCELLED', 'La ejecución fue cancelada por el visitante.'));
          return;
        }
        if (message.type === 'error') {
          reject(new AuditError(message.code, message.message, message.details));
        }
      };
      worker.postMessage({ type: 'run', jobId, scenarioId, sample });
    });

    const cancel = () => worker.postMessage({ type: 'cancel', jobId });

    return { promise, cancel };
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
  }
}
