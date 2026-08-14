import type { ResourceContext } from '../domain/types';

export interface ScenarioFixture {
  /** Debe cumplir el patrón de `scenarioId` del contrato: ^[a-z0-9-]+$. */
  id: string;
  label: string;
  description: string;
  /** Texto tal como lo pegaría el visitante (línea de estado opcional + cabeceras). */
  rawResponseText: string;
  resourceContext: ResourceContext;
}
