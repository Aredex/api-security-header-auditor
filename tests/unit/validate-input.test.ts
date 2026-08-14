import { describe, expect, it } from 'vitest';
import { validateAuditInput } from '../../src/domain/validate-input';
import { AuditError } from '../../src/domain/types';

function baseEnvelope(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: '1.0.0',
    scenarioId: 'happy-path',
    payload: {
      statusCode: 200,
      headers: { 'Content-Type': 'text/html' },
      resourceContext: { resourceType: 'html-page', sensitivity: 'public' },
    },
    options: { deterministic: true },
    ...overrides,
  };
}

describe('validateAuditInput', () => {
  it('acepta un envelope feliz y devuelve un HttpResponseSample tipado', () => {
    const result = validateAuditInput(baseEnvelope());
    expect(result.payload.statusCode).toBe(200);
    expect(result.payload.resourceContext.resourceType).toBe('html-page');
  });

  it('rechaza statusCode fuera de rango', () => {
    const envelope = baseEnvelope({
      payload: {
        statusCode: 999,
        headers: {},
        resourceContext: { resourceType: 'html-page', sensitivity: 'public' },
      },
    });
    expect(() => validateAuditInput(envelope)).toThrow(AuditError);
  });

  it('rechaza un resourceType desconocido', () => {
    const envelope = baseEnvelope({
      payload: {
        statusCode: 200,
        headers: {},
        resourceContext: { resourceType: 'not-a-real-type', sensitivity: 'public' },
      },
    });
    expect(() => validateAuditInput(envelope)).toThrow(AuditError);
  });

  it('rechaza una sensitivity desconocida', () => {
    const envelope = baseEnvelope({
      payload: {
        statusCode: 200,
        headers: {},
        resourceContext: { resourceType: 'html-page', sensitivity: 'top-secret' },
      },
    });
    expect(() => validateAuditInput(envelope)).toThrow(AuditError);
  });

  it('rechaza una entrada que no es un objeto', () => {
    expect(() => validateAuditInput('no-soy-un-objeto')).toThrow(AuditError);
    expect(() => validateAuditInput(null)).toThrow(AuditError);
  });

  it('reporta múltiples errores de una vez con sus paths', () => {
    const envelope = baseEnvelope({ schemaVersion: '0.9.0', scenarioId: '' });
    try {
      validateAuditInput(envelope);
      throw new Error('no debería llegar aquí');
    } catch (err) {
      expect(err).toBeInstanceOf(AuditError);
      const details = (err as AuditError).details;
      expect(details.some((d) => d.path === 'schemaVersion')).toBe(true);
      expect(details.some((d) => d.path === 'scenarioId')).toBe(true);
    }
  });

  it('acepta requiresFraming/isAuthenticated opcionales', () => {
    const envelope = baseEnvelope({
      payload: {
        statusCode: 200,
        headers: {},
        resourceContext: {
          resourceType: 'html-page',
          sensitivity: 'public',
          requiresFraming: true,
          isAuthenticated: false,
        },
      },
    });
    const result = validateAuditInput(envelope);
    expect(result.payload.resourceContext.requiresFraming).toBe(true);
  });
});
