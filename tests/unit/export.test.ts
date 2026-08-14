import { describe, expect, it } from 'vitest';
import { auditResponse } from '../../src/domain/engine';
import { exportReport } from '../../src/domain/export';
import type { HttpResponseSample } from '../../src/domain/types';

const sample: HttpResponseSample = {
  statusCode: 200,
  headers: {
    Authorization: 'Bearer super-secret-token',
    'Set-Cookie': 'session=abc123',
    'Cache-Control': 'public',
  },
  resourceContext: {
    resourceType: 'auth-endpoint',
    sensitivity: 'restricted',
    isAuthenticated: true,
  },
};

describe('exportReport (evidencia exportable, P29-R1/R2/R4)', () => {
  it('redacta cabeceras sensibles en Markdown', async () => {
    const result = await auditResponse(sample, 'export-test');
    const report = exportReport(result, sample, 'markdown');
    expect(report.content).not.toContain('super-secret-token');
    expect(report.content).not.toContain('abc123');
    expect(report.content).toContain('[REDACTADO]');
    expect(report.mimeType).toBe('text/markdown');
    expect(report.filename).toBe(`${result.runId}.md`);
  });

  it('redacta cabeceras sensibles en JSON', async () => {
    const result = await auditResponse(sample, 'export-test');
    const report = exportReport(result, sample, 'json');
    const parsed = JSON.parse(report.content) as { redactedHeaders: Record<string, string> };
    expect(parsed.redactedHeaders.Authorization).toBe('[REDACTADO]');
    expect(parsed.redactedHeaders['Set-Cookie']).toBe('[REDACTADO]');
    expect(report.content).not.toContain('super-secret-token');
  });

  it('incluye un disclaimer explícito de que no certifica seguridad', async () => {
    const result = await auditResponse(sample, 'export-test');
    const md = exportReport(result, sample, 'markdown');
    const json = exportReport(result, sample, 'json');
    expect(md.content.toLowerCase()).toContain('no certifica');
    expect((JSON.parse(json.content) as { disclaimer: string }).disclaimer.toLowerCase()).toContain(
      'no certifica',
    );
  });

  it('incluye una configuración de ejemplo consolidada (P29-R4)', async () => {
    const result = await auditResponse(sample, 'export-test');
    const md = exportReport(result, sample, 'markdown');
    expect(md.content).toContain('Configuración de ejemplo sugerida');
    expect(md.content).toContain('Cache-Control: no-store');
  });
});
