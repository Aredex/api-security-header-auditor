import { adversarialFixture } from './adversarial';
import { boundaryFixture } from './boundary';
import { dependencyDownFixture } from './dependency-down';
import { happyPathFixture } from './happy-path';
import { invalidInputFixture } from './invalid-input';
import type { ScenarioFixture } from './types';

export type { ScenarioFixture } from './types';
export {
  happyPathFixture,
  invalidInputFixture,
  boundaryFixture,
  adversarialFixture,
  dependencyDownFixture,
};

export const FIXTURES: ScenarioFixture[] = [
  happyPathFixture,
  invalidInputFixture,
  boundaryFixture,
  adversarialFixture,
  dependencyDownFixture,
];

export function getFixtureById(id: string): ScenarioFixture | undefined {
  return FIXTURES.find((f) => f.id === id);
}
