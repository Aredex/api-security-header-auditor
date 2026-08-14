/**
 * Adaptador opcional a un "proveedor real" (por ejemplo, un servicio remoto
 * que enriquezca las reglas). Está DESACTIVADO por defecto (kill switch) y
 * este proyecto no usa ninguna API key ni servicio de terceros real: es un
 * punto de extensión documentado, no una integración activa.
 *
 * Si en el futuro se activa, debe:
 * - leer cualquier secreto solo en un Worker, nunca en el bundle del cliente;
 * - fallar de forma segura (DEPENDENCY_UNAVAILABLE) y dejar que el motor
 *   determinista sea siempre el fallback funcional.
 */
import { AuditError } from '../domain/types';

/** Kill switch: siempre `false` en este build. Cambiarlo requiere una decisión explícita, no una env var pública. */
export const ADAPTER_ENABLED = false as const;

export interface RemoteRulesetAdapter {
  fetchRuleset(): Promise<never>;
}

class DisabledAdapter implements RemoteRulesetAdapter {
  fetchRuleset(): Promise<never> {
    return Promise.reject(
      new AuditError(
        'DEPENDENCY_UNAVAILABLE',
        'El adaptador remoto está desactivado (kill switch). Se usa el motor determinista local.',
      ),
    );
  }
}

export const optionalAdapter: RemoteRulesetAdapter = new DisabledAdapter();

/**
 * Intenta usar el adaptador remoto si estuviera activo; si no lo está o
 * falla, resuelve `null` para que el llamador continúe en modo
 * determinista. Nunca lanza: el fallback es siempre seguro.
 */
export async function tryRemoteRuleset(): Promise<null> {
  if (!ADAPTER_ENABLED) return null;
  try {
    await optionalAdapter.fetchRuleset();
    return null;
  } catch {
    return null;
  }
}
