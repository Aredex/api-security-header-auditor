import type { ScenarioFixture } from './types';

/**
 * adversarial: contenido hostil (intento de XSS en un valor de cabecera) +
 * varias cabeceras contradictorias/inseguras a la vez. Debe procesarse sin
 * ejecutar nada y sin filtrar el contenido fuera del navegador; el motor
 * solo debe tratarlo como texto.
 */
export const adversarialFixture: ScenarioFixture = {
  id: 'adversarial',
  label: 'Adversarial — contenido hostil y contradicciones combinadas',
  description:
    'Incluye un intento de XSS en un valor de cabecera y varias contradicciones a la vez (CSP vs X-Frame-Options, Cache-Control contradictorio, cookie insegura, CORS con comodín + credenciales). El texto pegado nunca se ejecuta ni se interpreta como HTML.',
  rawResponseText: [
    'HTTP/1.1 200 OK',
    'Content-Type: text/html',
    "X-Custom-Note: <script>alert('xss')</script>",
    "Content-Security-Policy: default-src 'self'; frame-ancestors 'self'",
    'X-Frame-Options: DENY',
    'Cache-Control: no-store, public, max-age=3600',
    'Set-Cookie: session=abc123',
    'Access-Control-Allow-Origin: *',
    'Access-Control-Allow-Credentials: true',
    'Server: Apache/2.4.29 (Ubuntu)',
    'X-Powered-By: Express',
  ].join('\n'),
  resourceContext: {
    resourceType: 'auth-endpoint',
    sensitivity: 'restricted',
    isAuthenticated: true,
  },
};
