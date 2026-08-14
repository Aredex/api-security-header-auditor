import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// `test.globals` está desactivado en vite.config.ts (preferimos imports
// explícitos), así que el auto-cleanup de @testing-library/react no se
// registra solo: hay que desmontar el DOM entre tests explícitamente.
afterEach(() => {
  cleanup();
});
