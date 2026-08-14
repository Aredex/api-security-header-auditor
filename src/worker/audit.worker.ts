/**
 * Web Worker: ejecuta `auditResponse` fuera del hilo principal y soporta
 * cancelación cooperativa por `jobId`. No hace red ni logging de payloads:
 * solo recibe el `HttpResponseSample` ya validado y devuelve el resultado o
 * un error tipado.
 */
import { auditResponse } from '../domain/engine';
import { AuditError } from '../domain/types';
import type { WorkerRequest, WorkerResponse } from './protocol';

interface MinimalWorkerScope {
  postMessage: (message: WorkerResponse) => void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
}

const ctx = self as unknown as MinimalWorkerScope;

const activeJobs = new Map<string, AbortController>();

ctx.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;

  if (message.type === 'cancel') {
    activeJobs.get(message.jobId)?.abort();
    return;
  }

  if (message.type === 'run') {
    const controller = new AbortController();
    activeJobs.set(message.jobId, controller);

    auditResponse(message.sample, message.scenarioId, {
      signal: controller.signal,
      onProgress: (fraction) => {
        ctx.postMessage({ type: 'progress', jobId: message.jobId, fraction });
      },
    })
      .then((result) => {
        ctx.postMessage({ type: 'result', jobId: message.jobId, result });
      })
      .catch((error: unknown) => {
        if (error instanceof AuditError && error.code === 'RUN_CANCELLED') {
          ctx.postMessage({ type: 'cancelled', jobId: message.jobId });
          return;
        }
        if (error instanceof AuditError) {
          ctx.postMessage({
            type: 'error',
            jobId: message.jobId,
            code: error.code,
            message: error.message,
            details: error.details,
          });
          return;
        }
        ctx.postMessage({
          type: 'error',
          jobId: message.jobId,
          code: 'INTERNAL_ERROR',
          message: 'Fallo no clasificado durante el análisis.',
          details: [],
        });
      })
      .finally(() => {
        activeJobs.delete(message.jobId);
      });
  }
};
