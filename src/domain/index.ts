/** Punto de entrada público del dominio (ADR-002: núcleo funcional puro). */
export { auditResponse, prioritizeFindings } from './engine';
export { exportReport } from './export';
export type { ExportedReport, ExportFormat } from './export';
export { LIMITS } from './limits';
export { parseRawHttpResponse } from './parse-headers';
export type { ParsedRawResponse } from './parse-headers';
export { ALL_RULES, listRules, RULE_PRIORITY } from './rules';
export * from './types';
export {
  validateAuditInput,
  validateEnvelopeShape,
  validateHttpResponseSample,
} from './validate-input';
