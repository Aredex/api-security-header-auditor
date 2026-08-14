import type { ScenarioFixture } from './types';

/**
 * invalid-input: texto pegado con varias líneas mal formadas a propósito
 * (sin `:` separador). Debe producir INPUT_INVALID con paths señalados,
 * conservando la edición del visitante para corregir en el sitio.
 */
export const invalidInputFixture: ScenarioFixture = {
  id: 'invalid-input',
  label: 'Entrada inválida — líneas mal formadas',
  description:
    'Contiene líneas sin el formato "Nombre: valor". Sirve para comprobar que el error se explica y señala la línea exacta, sin perder lo que el visitante ya había escrito.',
  rawResponseText: [
    'HTTP/1.1 200 OK',
    'Content-Type: text/html',
    'esta linea no tiene separador de dos puntos',
    'X-Content-Type-Options: nosniff',
  ].join('\n'),
  resourceContext: {
    resourceType: 'html-page',
    sensitivity: 'internal',
  },
};
