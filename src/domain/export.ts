/**
 * P29-R4 (parte "generar configuración de ejemplo") + evidencia exportable
 * de P29-R1/R2. Genera un informe descargable (Markdown o JSON) a partir de
 * un resultado ya calculado. Nunca incluye valores de cabeceras marcadas
 * como sensibles (se redactan) y nunca incluye secretos del adaptador
 * (que, de todas formas, está desactivado).
 */
import { LIMITS } from './limits';
import type { AuditOutputEnvelope, HttpResponseSample } from './types';

const SENSITIVE_HEADER_NAMES = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'proxy-authorization',
  'x-api-key',
  'x-auth-token',
]);

/** Líneas de cabecera corregidas de ejemplo, una por regla que aplica. No son universales: revisa el contexto real. */
const EXAMPLE_HEADER_LINES: Record<string, string> = {
  'missing-csp':
    "Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'self'",
  'missing-x-content-type-options': 'X-Content-Type-Options: nosniff',
  'missing-frame-protection': "Content-Security-Policy: frame-ancestors 'none'",
  'xfo-csp-conflict':
    "Content-Security-Policy: frame-ancestors 'none'  (retira X-Frame-Options si diverge)",
  'missing-hsts': 'Strict-Transport-Security: max-age=31536000; includeSubDomains',
  'cache-sensitive-content': 'Cache-Control: no-store',
  'cache-control-contradiction': 'Cache-Control: no-store',
  'cookie-insecure-flags': 'Set-Cookie: <nombre>=<valor>; Secure; HttpOnly; SameSite=Lax',
  'cors-wildcard-credentials': 'Access-Control-Allow-Origin: https://tu-origen-explicito.example',
  'missing-referrer-policy': 'Referrer-Policy: strict-origin-when-cross-origin',
  'missing-permissions-policy': 'Permissions-Policy: camera=(), microphone=(), geolocation=()',
  'server-info-disclosure': 'Server: (omitir o sin número de versión)',
};

export type ExportFormat = 'markdown' | 'json';

export interface ExportedReport {
  filename: string;
  content: string;
  mimeType: string;
}

function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const redacted: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    redacted[name] = SENSITIVE_HEADER_NAMES.has(name.toLowerCase()) ? '[REDACTADO]' : value;
  }
  return redacted;
}

function buildSuggestedConfig(result: AuditOutputEnvelope): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const f of result.findings) {
    const example = EXAMPLE_HEADER_LINES[f.ruleId];
    if (example && !seen.has(example)) {
      seen.add(example);
      lines.push(example);
    }
  }
  return lines;
}

function truncateForExport(content: string): string {
  if (content.length <= LIMITS.MAX_EXPORT_BYTES) return content;
  return `${content.slice(0, LIMITS.MAX_EXPORT_BYTES)}\n\n[Contenido truncado: se superó el límite de exportación de 5 MB]`;
}

export function exportReport(
  result: AuditOutputEnvelope,
  sample: HttpResponseSample,
  format: ExportFormat,
): ExportedReport {
  const redactedHeaders = redactHeaders(sample.headers);
  const suggestedConfig = buildSuggestedConfig(result);
  const generatedAt = new Date().toISOString();

  if (format === 'json') {
    const payload = {
      generatedAt,
      disclaimer:
        'Este informe no certifica la seguridad del recurso analizado. Cada hallazgo indica su nivel de confianza y supuestos.',
      runId: result.runId,
      status: result.status,
      summary: result.summary,
      rulesVersion: result.evidence.rulesVersion,
      scenarioId: result.evidence.scenarioId,
      resourceContext: sample.resourceContext,
      redactedHeaders,
      findings: result.findings,
      suggestedConfig,
    };
    return {
      filename: `${result.runId}.json`,
      content: truncateForExport(JSON.stringify(payload, null, 2)),
      mimeType: 'application/json',
    };
  }

  const lines: string[] = [];
  lines.push(`# Informe de auditoría de cabeceras — ${result.runId}`);
  lines.push('');
  lines.push(
    '> Este informe no certifica la seguridad del recurso analizado. Cada hallazgo indica su nivel de confianza y sus supuestos; revísalos en tu contexto real antes de actuar.',
  );
  lines.push('');
  lines.push(`- **Generado:** ${generatedAt}`);
  lines.push(`- **Estado:** ${result.status}`);
  lines.push(`- **Versión de reglas:** ${result.evidence.rulesVersion}`);
  lines.push(`- **Escenario:** ${result.evidence.scenarioId}`);
  lines.push(
    `- **Recurso declarado:** ${sample.resourceContext.resourceType} · sensibilidad ${sample.resourceContext.sensitivity}`,
  );
  lines.push('');
  lines.push(`## Resumen`);
  lines.push('');
  lines.push(result.summary);
  lines.push('');
  lines.push(`## Hallazgos (${result.findings.length})`);
  lines.push('');
  if (result.findings.length === 0) {
    lines.push('Sin hallazgos con las reglas disponibles en esta versión.');
  }
  for (const f of result.findings) {
    lines.push(`### ${f.severity.toUpperCase()} · ${f.ruleId}`);
    lines.push('');
    lines.push(f.message);
    if (f.evidencePath) lines.push(`- Evidencia: \`${f.evidencePath}\``);
    if (f.suggestion) lines.push(`- Sugerencia: ${f.suggestion}`);
    lines.push('');
  }
  lines.push('## Configuración de ejemplo sugerida');
  lines.push('');
  lines.push(
    'Cada línea corresponde a un hallazgo detectado. Es un punto de partida, no una plantilla universal: adapta los valores a tu aplicación real.',
  );
  lines.push('');
  lines.push('```');
  lines.push(...(suggestedConfig.length > 0 ? suggestedConfig : ['(sin cambios sugeridos)']));
  lines.push('```');
  lines.push('');
  lines.push('## Cabeceras de entrada (redactadas)');
  lines.push('');
  lines.push(
    'Los valores de cabeceras potencialmente sensibles (Authorization, Cookie, Set-Cookie, etc.) se omiten.',
  );
  lines.push('');
  lines.push('```');
  for (const [name, value] of Object.entries(redactedHeaders)) {
    lines.push(`${name}: ${value}`);
  }
  lines.push('```');

  return {
    filename: `${result.runId}.md`,
    content: truncateForExport(lines.join('\n')),
    mimeType: 'text/markdown',
  };
}
