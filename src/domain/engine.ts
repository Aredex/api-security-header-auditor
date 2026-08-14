/**
 * Motor de reglas determinista. Función pura por diseño (ADR-002): sin
 * estado global, sin I/O de red obligatorio. La única "impureza" admitida
 * es la generación del `runId` (aleatorio) y el reloj de progreso, que se
 * pueden inyectar para pruebas.
 */
import { toLowerKeyedHeaders } from './header-utils';
import { LIMITS } from './limits';
import { ALL_RULES, RULE_PRIORITY } from './rules';
import { AuditError, RULES_VERSION, SCHEMA_VERSION } from './types';
import type { AuditOutputEnvelope, Finding, HttpResponseSample, Severity } from './types';

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 3,
  error: 2,
  warning: 1,
  info: 0,
};

/**
 * Prioriza hallazgos (P29-R3): severidad descendente, luego peso de regla
 * descendente, luego `ruleId` ascendente como desempate estable y
 * determinista (misma entrada siempre produce el mismo orden).
 */
export function prioritizeFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => {
    const severityDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (severityDiff !== 0) return severityDiff;
    const priorityDiff = (RULE_PRIORITY[b.ruleId] ?? 0) - (RULE_PRIORITY[a.ruleId] ?? 0);
    if (priorityDiff !== 0) return priorityDiff;
    return a.ruleId.localeCompare(b.ruleId);
  });
}

function generateRunId(scenarioId: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `run_${scenarioId}_${random}`;
}

function buildSummary(findings: Finding[], truncated: boolean): string {
  const critical = findings.filter((f) => f.severity === 'critical').length;
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  const infos = findings.filter((f) => f.severity === 'info').length;

  const parts: string[] = [];
  if (findings.length === 0) {
    parts.push('El motor determinista no encontró hallazgos con las reglas disponibles.');
  } else {
    parts.push(
      `Se encontraron ${findings.length} hallazgo(s): ${critical} crítico(s), ${errors} de error, ${warnings} de advertencia, ${infos} informativo(s).`,
    );
  }
  if (truncated) {
    parts.push(`Se truncó la lista al máximo de ${LIMITS.MAX_FINDINGS} hallazgos visibles.`);
  }
  parts.push(
    'Esto no certifica seguridad: revisa cada hallazgo con su nivel de confianza y contexto.',
  );
  return parts.join(' ').slice(0, 500);
}

export interface AuditRunOptions {
  signal?: AbortSignal;
  /** Hook opcional para reportar progreso (0-1) durante la evaluación de reglas. */
  onProgress?: (fraction: number) => void;
}

/**
 * P29-R1 + P29-R2: analiza una respuesta HTTP ficticia considerando el
 * recurso y su sensibilidad declarados, y devuelve hallazgos ya
 * priorizados (P29-R3). La "configuración de ejemplo corregida" (P29-R4)
 * viaja dentro de `Finding.suggestion` por cada hallazgo, y se consolida
 * además en `exportReport` (ver `export.ts`).
 */
export async function auditResponse(
  sample: HttpResponseSample,
  scenarioId: string,
  runOptions: AuditRunOptions = {},
): Promise<AuditOutputEnvelope> {
  const { signal, onProgress } = runOptions;
  const headersLower = toLowerKeyedHeaders(sample.headers);
  const findings: Finding[] = [];

  for (let i = 0; i < ALL_RULES.length; i += 1) {
    if (signal?.aborted) {
      throw new AuditError('RUN_CANCELLED', 'La ejecución fue cancelada por el visitante.');
    }
    const rule = ALL_RULES[i];
    if (!rule) continue;
    const result = rule.evaluate(sample, headersLower);
    if (result) findings.push(result);
    onProgress?.((i + 1) / ALL_RULES.length);
    // Punto de cesión cooperativo: permite que un `cancel` en curso se aplique
    // incluso si el bucle de reglas es muy rápido (< 1 tarea de microcola).
    await Promise.resolve();
  }

  const prioritized = prioritizeFindings(findings);
  const truncated = prioritized.length > LIMITS.MAX_FINDINGS;
  const visible = truncated ? prioritized.slice(0, LIMITS.MAX_FINDINGS) : prioritized;

  return {
    schemaVersion: SCHEMA_VERSION,
    runId: generateRunId(scenarioId),
    status: truncated ? 'partial' : 'completed',
    summary: buildSummary(visible, truncated),
    findings: visible,
    evidence: {
      rulesVersion: RULES_VERSION,
      scenarioId,
    },
  };
}
