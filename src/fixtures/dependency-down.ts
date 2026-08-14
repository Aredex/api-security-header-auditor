import type { ScenarioFixture } from './types';

/**
 * dependency-down: ilustra que la herramienta sigue funcionando en modo
 * determinista aunque el adaptador remoto opcional no esté disponible. En
 * este proyecto el adaptador está desactivado por defecto (kill switch), así
 * que este escenario documenta ese fallback explícitamente en vez de
 * simular una llamada de red real.
 */
export const dependencyDownFixture: ScenarioFixture = {
  id: 'dependency-down',
  label: 'Adaptador no disponible — fallback determinista',
  description:
    'El adaptador remoto opcional está desactivado por defecto (kill switch): esta app nunca depende de un tercero para funcionar. Este escenario ejecuta el mismo motor local que los demás y lo deja explícito en el resumen.',
  rawResponseText: [
    'HTTP/1.1 200 OK',
    'Content-Type: application/json',
    'Cache-Control: private, no-cache',
    'X-Content-Type-Options: nosniff',
  ].join('\n'),
  resourceContext: {
    resourceType: 'json-api',
    sensitivity: 'confidential',
  },
};
