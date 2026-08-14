/**
 * Tipos de dominio de API Security Header Auditor.
 *
 * Estos tipos reflejan `contracts/input.schema.json` y
 * `contracts/output.schema.json` (fuente de verdad). El `payload` del
 * envelope de entrada es un objeto genérico en el contrato; aquí se define
 * su forma concreta para este dominio (HttpResponseSample).
 *
 * IMPORTANTE: ningún hallazgo certifica seguridad. Cada `Finding.message`
 * incluye un nivel de confianza explícito y cada `Finding.suggestion`
 * incluye contexto/supuestos, nunca una afirmación universal.
 */

export const SCHEMA_VERSION = '1.0.0' as const;
export const RULES_VERSION = '1.0.0' as const;

export type Severity = 'info' | 'warning' | 'error' | 'critical';

export type Confidence = 'alta' | 'media' | 'baja';

export type ResourceType =
  'html-page' | 'json-api' | 'static-asset' | 'auth-endpoint' | 'file-download' | 'user-pii';

export type Sensitivity = 'public' | 'internal' | 'confidential' | 'restricted';

/** Contexto de recurso declarado explícitamente por el visitante (no inferido). */
export interface ResourceContext {
  resourceType: ResourceType;
  sensitivity: Sensitivity;
  /** El visitante declara que este recurso necesita poder incrustarse en un iframe legítimo. */
  requiresFraming?: boolean;
  /** El visitante declara que esta respuesta pertenece a un flujo autenticado. */
  isAuthenticated?: boolean;
}

/** Cabeceras HTTP crudas, tal como las pegó el visitante (nombre original preservado). */
export type RawHeaders = Record<string, string>;

export interface HttpResponseSample {
  statusCode: number;
  headers: RawHeaders;
  resourceContext: ResourceContext;
}

// ---------------------------------------------------------------------------
// Envelope de entrada (contracts/input.schema.json)
// ---------------------------------------------------------------------------

export interface AuditInputEnvelope {
  schemaVersion: typeof SCHEMA_VERSION;
  scenarioId: string;
  payload: HttpResponseSample;
  options: {
    deterministic: boolean;
  };
}

// ---------------------------------------------------------------------------
// Envelope de salida (contracts/output.schema.json)
// ---------------------------------------------------------------------------

export type RunStatus = 'completed' | 'partial' | 'failed' | 'cancelled';

export interface Finding {
  ruleId: string;
  severity: Severity;
  /** Incluye siempre un prefijo `[Confianza: alta|media|baja]`. */
  message: string;
  evidencePath?: string;
  /** Corrección de ejemplo + supuestos. Nunca una certificación de seguridad. */
  suggestion?: string;
}

export interface AuditOutputEnvelope {
  schemaVersion: typeof SCHEMA_VERSION;
  runId: string;
  status: RunStatus;
  summary: string;
  findings: Finding[];
  evidence: {
    rulesVersion: string;
    scenarioId: string;
  };
}

// ---------------------------------------------------------------------------
// Errores tipados (07-contratos-interfaces.md)
// ---------------------------------------------------------------------------

export type AuditErrorCode =
  | 'INPUT_INVALID'
  | 'LIMIT_EXCEEDED'
  | 'RUN_CANCELLED'
  | 'DEPENDENCY_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface AuditErrorDetail {
  path: string;
  reason: string;
}

export class AuditError extends Error {
  readonly code: AuditErrorCode;
  readonly details: AuditErrorDetail[];

  constructor(code: AuditErrorCode, message: string, details: AuditErrorDetail[] = []) {
    super(message);
    this.name = 'AuditError';
    this.code = code;
    this.details = details;
  }
}

// ---------------------------------------------------------------------------
// Reglas de dominio
// ---------------------------------------------------------------------------

export interface SecurityRule {
  id: string;
  /** Peso de prioridad determinista dentro de una misma severidad (mayor = más prioritario). */
  priority: number;
  confidence: Confidence;
  evaluate: (sample: HttpResponseSample, headersLower: RawHeaders) => Finding | null;
}
