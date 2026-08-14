import { LIMITS } from '../domain/limits';
import type { ScenarioFixture } from './types';

/**
 * boundary: un valor de cabecera exactamente en el límite máximo admitido
 * (LIMITS.MAX_HEADER_VALUE_LENGTH caracteres). Debe procesarse con éxito;
 * un carácter más debería producir LIMIT_EXCEEDED (cubierto en pruebas
 * unitarias del parser, no en este fixture visible).
 */
const boundaryValue = 'a'.repeat(LIMITS.MAX_HEADER_VALUE_LENGTH);

export const boundaryFixture: ScenarioFixture = {
  id: 'boundary',
  label: 'Límite — valor de cabecera al máximo permitido',
  description: `Un valor de cabecera de exactamente ${LIMITS.MAX_HEADER_VALUE_LENGTH} caracteres, el máximo admitido. Verifica que el límite se aplica en el borde exacto, no antes ni después.`,
  rawResponseText: [
    'HTTP/1.1 200 OK',
    'Content-Type: application/json',
    "Content-Security-Policy: default-src 'self'",
    'X-Content-Type-Options: nosniff',
    `X-Boundary-Value: ${boundaryValue}`,
  ].join('\n'),
  resourceContext: {
    resourceType: 'json-api',
    sensitivity: 'internal',
  },
};
