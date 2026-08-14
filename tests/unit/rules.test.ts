import { describe, expect, it } from 'vitest';
import { toLowerKeyedHeaders } from '../../src/domain/header-utils';
import {
  ruleCacheContradiction,
  ruleCacheSensitiveContent,
  ruleClickjacking,
  ruleCorsWildcardCredentials,
  ruleInsecureCookie,
  ruleMissingCsp,
  ruleXfoCspConflict,
} from '../../src/domain/rules';
import type { HttpResponseSample } from '../../src/domain/types';

function sample(overrides: Partial<HttpResponseSample>): HttpResponseSample {
  return {
    statusCode: 200,
    headers: {},
    resourceContext: { resourceType: 'html-page', sensitivity: 'public' },
    ...overrides,
  };
}

describe('ruleMissingCsp (P29-R2: considera el recurso y su sensibilidad)', () => {
  it('no marca nada si el recurso no es una página HTML renderizable', () => {
    const s = sample({
      resourceContext: { resourceType: 'json-api', sensitivity: 'confidential' },
    });
    expect(ruleMissingCsp.evaluate(s, {})).toBeNull();
  });

  it('marca "warning" en una página pública sin CSP', () => {
    const s = sample({ resourceContext: { resourceType: 'html-page', sensitivity: 'public' } });
    const finding = ruleMissingCsp.evaluate(s, {});
    expect(finding?.severity).toBe('warning');
    expect(finding?.message).toContain('[Confianza: alta]');
  });

  it('eleva a "critical" el mismo hallazgo si el recurso es confidencial (misma cabecera, distinto contexto)', () => {
    const s = sample({
      resourceContext: { resourceType: 'html-page', sensitivity: 'confidential' },
    });
    const finding = ruleMissingCsp.evaluate(s, {});
    expect(finding?.severity).toBe('critical');
  });

  it('no marca nada si la CSP está presente', () => {
    const headers = toLowerKeyedHeaders({ 'Content-Security-Policy': "default-src 'self'" });
    expect(ruleMissingCsp.evaluate(sample({}), headers)).toBeNull();
  });
});

describe('ruleClickjacking', () => {
  it('no marca nada si el visitante declara que necesita incrustarse', () => {
    const s = sample({
      resourceContext: { resourceType: 'html-page', sensitivity: 'public', requiresFraming: true },
    });
    expect(ruleClickjacking.evaluate(s, {})).toBeNull();
  });

  it('marca error si falta protección de framing en una página HTML', () => {
    const finding = ruleClickjacking.evaluate(sample({}), {});
    expect(finding?.severity).toBe('error');
  });
});

describe('ruleXfoCspConflict', () => {
  it('detecta contradicción entre X-Frame-Options: DENY y frame-ancestors permisivo', () => {
    const headers = toLowerKeyedHeaders({
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'self' https://otro.example",
    });
    const finding = ruleXfoCspConflict.evaluate(sample({}), headers);
    expect(finding?.severity).toBe('critical');
    expect(finding?.ruleId).toBe('xfo-csp-conflict');
  });

  it('no marca nada si ambas cabeceras son coherentes (DENY + frame-ancestors none)', () => {
    const headers = toLowerKeyedHeaders({
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'none'",
    });
    expect(ruleXfoCspConflict.evaluate(sample({}), headers)).toBeNull();
  });
});

describe('ruleCacheSensitiveContent (riesgo priorizado: cache de contenido sensible)', () => {
  it('marca critical cuando un recurso restringido no tiene Cache-Control', () => {
    const s = sample({ resourceContext: { resourceType: 'user-pii', sensitivity: 'restricted' } });
    const finding = ruleCacheSensitiveContent.evaluate(s, {});
    expect(finding?.severity).toBe('critical');
  });

  it('marca critical cuando Cache-Control es "public" en un recurso confidencial', () => {
    const s = sample({
      resourceContext: { resourceType: 'auth-endpoint', sensitivity: 'confidential' },
    });
    const headers = toLowerKeyedHeaders({ 'Cache-Control': 'public, max-age=3600' });
    const finding = ruleCacheSensitiveContent.evaluate(s, headers);
    expect(finding?.severity).toBe('critical');
  });

  it('no marca nada cuando Cache-Control es no-store', () => {
    const s = sample({
      resourceContext: { resourceType: 'auth-endpoint', sensitivity: 'confidential' },
    });
    const headers = toLowerKeyedHeaders({ 'Cache-Control': 'no-store' });
    expect(ruleCacheSensitiveContent.evaluate(s, headers)).toBeNull();
  });

  it('no se aplica a recursos públicos no sensibles', () => {
    const finding = ruleCacheSensitiveContent.evaluate(sample({}), {});
    expect(finding).toBeNull();
  });
});

describe('ruleCacheContradiction', () => {
  it('detecta no-store combinado con public en el mismo valor', () => {
    const headers = toLowerKeyedHeaders({ 'Cache-Control': 'no-store, public' });
    const finding = ruleCacheContradiction.evaluate(sample({}), headers);
    expect(finding?.ruleId).toBe('cache-control-contradiction');
  });
});

describe('ruleInsecureCookie', () => {
  it('marca error si falta Secure/HttpOnly/SameSite', () => {
    const headers = toLowerKeyedHeaders({ 'Set-Cookie': 'session=abc123' });
    const finding = ruleInsecureCookie.evaluate(sample({}), headers);
    expect(finding?.severity).toBe('error');
  });

  it('sube a critical en un flujo autenticado', () => {
    const s = sample({
      resourceContext: {
        resourceType: 'auth-endpoint',
        sensitivity: 'internal',
        isAuthenticated: true,
      },
    });
    const headers = toLowerKeyedHeaders({ 'Set-Cookie': 'session=abc123' });
    const finding = ruleInsecureCookie.evaluate(s, headers);
    expect(finding?.severity).toBe('critical');
  });

  it('no marca nada si la cookie tiene los tres atributos', () => {
    const headers = toLowerKeyedHeaders({
      'Set-Cookie': 'session=abc123; Secure; HttpOnly; SameSite=Lax',
    });
    expect(ruleInsecureCookie.evaluate(sample({}), headers)).toBeNull();
  });
});

describe('ruleCorsWildcardCredentials', () => {
  it('detecta el comodín combinado con credenciales', () => {
    const headers = toLowerKeyedHeaders({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Credentials': 'true',
    });
    const finding = ruleCorsWildcardCredentials.evaluate(sample({}), headers);
    expect(finding?.severity).toBe('critical');
  });

  it('no marca nada si el origen es explícito', () => {
    const headers = toLowerKeyedHeaders({
      'Access-Control-Allow-Origin': 'https://app.example',
      'Access-Control-Allow-Credentials': 'true',
    });
    expect(ruleCorsWildcardCredentials.evaluate(sample({}), headers)).toBeNull();
  });
});

describe('Ningún hallazgo certifica seguridad', () => {
  it('todo mensaje de hallazgo incluye un prefijo de confianza explícito', () => {
    const rules = [ruleMissingCsp, ruleClickjacking, ruleCacheSensitiveContent, ruleInsecureCookie];
    for (const rule of rules) {
      const finding = rule.evaluate(
        sample({ resourceContext: { resourceType: 'user-pii', sensitivity: 'restricted' } }),
        {},
      );
      if (finding) {
        expect(finding.message).toMatch(/^\[Confianza: (alta|media|baja)\]/);
        expect(finding.message.toLowerCase()).not.toContain('certificamos');
        expect(finding.message.toLowerCase()).not.toContain('garantizado');
      }
    }
  });
});
