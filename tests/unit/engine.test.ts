import { describe, expect, it } from 'vitest';
import { auditResponse, prioritizeFindings } from '../../src/domain/engine';
import { AuditError } from '../../src/domain/types';
import type { Finding, HttpResponseSample } from '../../src/domain/types';

const adversarialSample: HttpResponseSample = {
  statusCode: 200,
  headers: {
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "frame-ancestors 'self'",
    'Cache-Control': 'no-store, public',
    'Set-Cookie': 'session=abc123',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Credentials': 'true',
  },
  resourceContext: {
    resourceType: 'auth-endpoint',
    sensitivity: 'restricted',
    isAuthenticated: true,
  },
};

describe('auditResponse (P29-R1 + P29-R2)', () => {
  it('produce un resultado completado con runId, evidencia y hallazgos priorizados', async () => {
    const result = await auditResponse(adversarialSample, 'adversarial');
    expect(result.status).toBe('completed');
    expect(result.runId).toMatch(/^run_adversarial_/);
    expect(result.evidence.scenarioId).toBe('adversarial');
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.summary.toLowerCase()).toContain('no certifica seguridad');
  });

  it('P29-R3: prioriza por severidad, con critical antes que error/warning/info', async () => {
    const result = await auditResponse(adversarialSample, 'adversarial');
    const ranks = result.findings.map((f) => f.severity);
    const order = ['critical', 'error', 'warning', 'info'];
    let lastIndex = -1;
    for (const severity of ranks) {
      const idx = order.indexOf(severity);
      expect(idx).toBeGreaterThanOrEqual(lastIndex);
      lastIndex = idx;
    }
  });

  it('P29-R4: cada hallazgo con corrección trae un "suggestion" no vacío (configuración de ejemplo)', async () => {
    const result = await auditResponse(adversarialSample, 'adversarial');
    for (const f of result.findings) {
      expect(f.suggestion && f.suggestion.length).toBeTruthy();
    }
  });

  it('se puede cancelar mediante AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      auditResponse(adversarialSample, 'adversarial', { signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'RUN_CANCELLED' });
  });

  it('no produce ningún hallazgo para un recurso público bien configurado (happy path)', async () => {
    const happy: HttpResponseSample = {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/html',
        'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'self'",
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'Cache-Control': 'no-cache',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      },
      resourceContext: { resourceType: 'html-page', sensitivity: 'public' },
    };
    const result = await auditResponse(happy, 'happy-path');
    expect(result.findings).toHaveLength(0);
    expect(result.status).toBe('completed');
  });
});

describe('prioritizeFindings', () => {
  it('es determinista: mismo input produce mismo orden en ejecuciones repetidas', () => {
    const findings: Finding[] = [
      { ruleId: 'missing-referrer-policy', severity: 'info', message: 'a' },
      { ruleId: 'cache-sensitive-content', severity: 'critical', message: 'b' },
      { ruleId: 'xfo-csp-conflict', severity: 'critical', message: 'c' },
      { ruleId: 'missing-x-content-type-options', severity: 'warning', message: 'd' },
    ];
    const first = prioritizeFindings(findings).map((f) => f.ruleId);
    const second = prioritizeFindings(findings).map((f) => f.ruleId);
    expect(first).toEqual(second);
    expect(first[0]).toBe('cache-sensitive-content');
    expect(first.at(-1)).toBe('missing-referrer-policy');
  });
});

describe('AuditError', () => {
  it('expone code, message y details tipados', () => {
    const err = new AuditError('LIMIT_EXCEEDED', 'demasiado grande', [{ path: 'x', reason: 'y' }]);
    expect(err.code).toBe('LIMIT_EXCEEDED');
    expect(err.details).toHaveLength(1);
  });
});
