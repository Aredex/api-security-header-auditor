import type {
  AuditErrorCode,
  AuditErrorDetail,
  AuditOutputEnvelope,
  HttpResponseSample,
} from '../domain/types';

export interface WorkerRunRequest {
  type: 'run';
  jobId: string;
  scenarioId: string;
  sample: HttpResponseSample;
}

export interface WorkerCancelRequest {
  type: 'cancel';
  jobId: string;
}

export type WorkerRequest = WorkerRunRequest | WorkerCancelRequest;

export interface WorkerProgressMessage {
  type: 'progress';
  jobId: string;
  fraction: number;
}

export interface WorkerResultMessage {
  type: 'result';
  jobId: string;
  result: AuditOutputEnvelope;
}

export interface WorkerErrorMessage {
  type: 'error';
  jobId: string;
  code: AuditErrorCode;
  message: string;
  details: AuditErrorDetail[];
}

export interface WorkerCancelledMessage {
  type: 'cancelled';
  jobId: string;
}

export type WorkerResponse =
  WorkerProgressMessage | WorkerResultMessage | WorkerErrorMessage | WorkerCancelledMessage;
