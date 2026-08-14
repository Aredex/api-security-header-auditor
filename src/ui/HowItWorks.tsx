import { LIMITS } from '../domain/limits';
import { RULES_VERSION } from '../domain/types';

const REPO_URL = 'https://github.com/Aredex/api-security-header-auditor';

export function HowItWorks() {
  return (
    <section className="how-it-works" aria-labelledby="how-it-works-heading">
      <h2 id="how-it-works-heading">Cómo funciona</h2>

      <div className="how-it-works__grid">
        <div>
          <h3>Contrato</h3>
          <p>
            La entrada y la salida siguen <code>contracts/input.schema.json</code> y{' '}
            <code>contracts/output.schema.json</code> (versión de reglas{' '}
            <code>{RULES_VERSION}</code>). El motor de reglas es una función pura en TypeScript:
            mismas cabeceras y mismo contexto siempre producen el mismo resultado.
          </p>
        </div>
        <div>
          <h3>Límites</h3>
          <ul>
            <li>Hasta {LIMITS.MAX_HEADERS} cabeceras distintas por ejecución.</li>
            <li>
              Hasta {LIMITS.MAX_HEADER_VALUE_LENGTH.toLocaleString('es')} caracteres por valor de
              cabecera.
            </li>
            <li>
              Hasta {LIMITS.MAX_FINDINGS.toLocaleString('es')} hallazgos visibles (con truncado
              explícito).
            </li>
            <li>Exportación máxima de 5 MB.</li>
          </ul>
        </div>
        <div>
          <h3>Arquitectura</h3>
          <p>
            Aplicación 100% estática: React + TypeScript en el navegador, motor determinista
            ejecutado en un Web Worker cancelable. Sin backend propio ni datos que salgan del
            dispositivo. Un adaptador remoto opcional existe como punto de extensión pero está
            desactivado por defecto (kill switch): la herramienta nunca depende de un tercero para
            funcionar.
          </p>
        </div>
      </div>

      <p className="how-it-works__disclaimer">
        <strong>Esto no es una certificación de seguridad.</strong> Cada hallazgo muestra su nivel
        de confianza y su contexto porque una misma cabecera puede ser correcta en un caso y un
        problema en otro; no existe un checklist universal válido para todos los recursos.
      </p>

      <p>
        <a href={REPO_URL} target="_blank" rel="noreferrer noopener">
          Ver el repositorio, contratos y pruebas
        </a>
      </p>
    </section>
  );
}
