/**
 * Pruebas de contrato: comprueban que el validador manual (`validate-input.ts`,
 * escrito a mano por razones de CSP — ver nota en ese archivo) no diverge de
 * `contracts/input.schema.json` / `contracts/output.schema.json`, usando
 * `ajv` SOLO en este archivo de test (nunca en runtime de producción).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { auditResponse } from '../../src/domain/engine';
import { validateAuditInput } from '../../src/domain/validate-input';
import { AuditError } from '../../src/domain/types';
import { FIXTURES } from '../../src/fixtures';
import { parseRawHttpResponse } from '../../src/domain/parse-headers';

// `process.cwd()` es la raíz del proyecto: vitest siempre se ejecuta desde
// ahí (ver "root" implícito de Vite). Evita depender de `import.meta.url`,
// que en este entorno de test no siempre resuelve a un `file://` válido.
const rootDir = process.cwd();

function loadSchema(relativePath: string): object {
  return JSON.parse(readFileSync(path.join(rootDir, relativePath), 'utf-8')) as object;
}

const ajv = new Ajv2020({ strict: true });

describe('contracts/input.schema.json vs validador manual', () => {
  let validateInputAjv: ReturnType<Ajv2020['compile']>;

  beforeAll(() => {
    const schema = loadSchema('contracts/input.schema.json');
    validateInputAjv = ajv.compile(schema);
  });

  it('acepta el mismo envelope válido en ajv y en el validador manual', () => {
    const envelope = {
      schemaVersion: '1.0.0',
      scenarioId: 'happy-path',
      payload: {
        statusCode: 200,
        headers: { 'Content-Type': 'text/html' },
        resourceContext: { resourceType: 'html-page', sensitivity: 'public' },
      },
      options: { deterministic: true },
    };
    expect(validateInputAjv(envelope)).toBe(true);
    expect(() => validateAuditInput(envelope)).not.toThrow();
  });

  it('rechaza en ambos un schemaVersion incorrecto', () => {
    const envelope = {
      schemaVersion: '2.0.0',
      scenarioId: 'happy-path',
      payload: {
        statusCode: 200,
        headers: {},
        resourceContext: { resourceType: 'html-page', sensitivity: 'public' },
      },
      options: { deterministic: true },
    };
    expect(validateInputAjv(envelope)).toBe(false);
    expect(() => validateAuditInput(envelope)).toThrow(AuditError);
  });

  it('rechaza en ambos un scenarioId con mayúsculas (no cumple el patrón)', () => {
    const envelope = {
      schemaVersion: '1.0.0',
      scenarioId: 'Happy-Path',
      payload: {
        statusCode: 200,
        headers: {},
        resourceContext: { resourceType: 'html-page', sensitivity: 'public' },
      },
      options: { deterministic: true },
    };
    expect(validateInputAjv(envelope)).toBe(false);
    expect(() => validateAuditInput(envelope)).toThrow(AuditError);
  });

  it('rechaza en ambos una propiedad no declarada en options', () => {
    const envelope = {
      schemaVersion: '1.0.0',
      scenarioId: 'happy-path',
      payload: {
        statusCode: 200,
        headers: {},
        resourceContext: { resourceType: 'html-page', sensitivity: 'public' },
      },
      options: { deterministic: true, extra: true },
    };
    expect(validateInputAjv(envelope)).toBe(false);
    expect(() => validateAuditInput(envelope)).toThrow(AuditError);
  });

  it('todos los fixtures del proyecto producen un envelope válido según el schema publicado', () => {
    for (const fixture of FIXTURES) {
      if (fixture.id === 'invalid-input') continue; // este fixture prueba el camino de error a propósito.
      const parsed = parseRawHttpResponse(fixture.rawResponseText);
      const envelope = {
        schemaVersion: '1.0.0',
        scenarioId: fixture.id,
        payload: {
          statusCode: parsed.statusCode ?? 200,
          headers: parsed.headers,
          resourceContext: fixture.resourceContext,
        },
        options: { deterministic: true },
      };
      expect(validateInputAjv(envelope)).toBe(true);
    }
  });
});

describe('contracts/output.schema.json vs salida real del motor', () => {
  let validateOutputAjv: ReturnType<Ajv2020['compile']>;

  beforeAll(() => {
    const schema = loadSchema('contracts/output.schema.json');
    validateOutputAjv = ajv.compile(schema);
  });

  it('la salida de auditResponse para cada fixture válido cumple el schema publicado', async () => {
    for (const fixture of FIXTURES) {
      if (fixture.id === 'invalid-input') continue;
      const parsed = parseRawHttpResponse(fixture.rawResponseText);
      const sample = {
        statusCode: parsed.statusCode ?? 200,
        headers: parsed.headers,
        resourceContext: fixture.resourceContext,
      };
      const result = await auditResponse(sample, fixture.id);
      const valid = validateOutputAjv(result);
      if (!valid) {
        throw new Error(
          `Salida inválida para fixture "${fixture.id}": ${JSON.stringify(validateOutputAjv.errors)}`,
        );
      }
      expect(valid).toBe(true);
    }
  });
});
