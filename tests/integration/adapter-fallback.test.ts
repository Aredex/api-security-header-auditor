/**
 * Integración: el adaptador remoto opcional está desactivado por defecto
 * (kill switch) y la herramienta debe seguir funcionando en modo
 * determinista sin red (Objetivo 4 del PRD, fixture `dependency-down`).
 */
import { describe, expect, it, vi } from 'vitest';
import {
  ADAPTER_ENABLED,
  optionalAdapter,
  tryRemoteRuleset,
} from '../../src/adapter/optional-adapter';
import { AuditError } from '../../src/domain/types';
import { auditResponse } from '../../src/domain/engine';
import { dependencyDownFixture } from '../../src/fixtures';
import { parseRawHttpResponse } from '../../src/domain/parse-headers';

describe('optional-adapter (kill switch)', () => {
  it('está desactivado por defecto en este build', () => {
    expect(ADAPTER_ENABLED).toBe(false);
  });

  it('fetchRuleset() siempre rechaza con DEPENDENCY_UNAVAILABLE cuando está desactivado', async () => {
    await expect(optionalAdapter.fetchRuleset()).rejects.toMatchObject({
      code: 'DEPENDENCY_UNAVAILABLE',
    });
  });

  it('rechaza con un AuditError bien tipado, no un error genérico', async () => {
    try {
      await optionalAdapter.fetchRuleset();
      throw new Error('no debería llegar aquí');
    } catch (err) {
      expect(err).toBeInstanceOf(AuditError);
    }
  });

  it('tryRemoteRuleset() nunca lanza y resuelve null sin hacer red (fallback siempre seguro)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const result = await tryRemoteRuleset();
    expect(result).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('el escenario dependency-down completa igualmente en modo determinista (P29-R1/R2 sin tercero obligatorio)', async () => {
    await tryRemoteRuleset();
    const parsed = parseRawHttpResponse(dependencyDownFixture.rawResponseText);
    const sample = {
      statusCode: parsed.statusCode ?? 200,
      headers: parsed.headers,
      resourceContext: dependencyDownFixture.resourceContext,
    };
    const result = await auditResponse(sample, dependencyDownFixture.id);
    expect(result.status).toBe('completed');
    expect(result.evidence.scenarioId).toBe('dependency-down');
  });
});
