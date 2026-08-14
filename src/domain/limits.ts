/**
 * Límites de tamaño/profundidad/cantidad exigidos por 08-seguridad-privacidad.md.
 * Se aplican antes de ejecutar cualquier regla, en el propio hilo de validación.
 */
export const LIMITS = {
  /** Máximo de caracteres en el texto crudo pegado por el visitante. */
  MAX_RAW_TEXT_LENGTH: 20_000,
  /** Máximo de líneas del texto crudo. */
  MAX_RAW_LINES: 400,
  /** Máximo de cabeceras distintas admitidas. */
  MAX_HEADERS: 100,
  /** Máximo de caracteres en el nombre de una cabecera. */
  MAX_HEADER_NAME_LENGTH: 200,
  /** Máximo de caracteres en el valor de una cabecera. */
  MAX_HEADER_VALUE_LENGTH: 4_000,
  /** Máximo de hallazgos visibles (mismo límite que el contrato de salida). */
  MAX_FINDINGS: 1_000,
  /** Presupuesto de tiempo (ms) de una ejecución antes de mostrar progreso/cancelación. */
  SOFT_TIME_BUDGET_MS: 500,
  /** Tamaño máximo de exportación (bytes, aprox. por longitud de string UTF-16). */
  MAX_EXPORT_BYTES: 5 * 1024 * 1024,
} as const;
