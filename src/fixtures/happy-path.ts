import type { ScenarioFixture } from './types';

/**
 * happy-path: respuesta razonablemente bien configurada para una página
 * HTML pública. Debe producir un resultado comprensible sin advertencias
 * críticas (aunque puede tener hallazgos menores: ningún fixture "perfecto"
 * finge una certificación).
 */
export const happyPathFixture: ScenarioFixture = {
  id: 'happy-path',
  label: 'Camino feliz — página pública bien configurada',
  description:
    'Una respuesta HTML pública con las cabeceras de seguridad base presentes. Sirve para comprobar que el motor no genera falsos positivos cuando la configuración es razonable.',
  rawResponseText: [
    'HTTP/1.1 200 OK',
    'Content-Type: text/html; charset=utf-8',
    "Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'self'",
    'X-Content-Type-Options: nosniff',
    'X-Frame-Options: DENY',
    'Referrer-Policy: strict-origin-when-cross-origin',
    'Strict-Transport-Security: max-age=31536000; includeSubDomains',
    'Cache-Control: no-cache',
    'Permissions-Policy: camera=(), microphone=(), geolocation=()',
  ].join('\n'),
  resourceContext: {
    resourceType: 'html-page',
    sensitivity: 'public',
    requiresFraming: false,
    isAuthenticated: false,
  },
};
