import { splitConfidence } from '../lib/confidence';
import type { Finding } from '../domain/types';
import { ConfidenceBadge, SeverityBadge } from './Badges';

interface FindingItemProps {
  finding: Finding;
  defaultOpen?: boolean;
}

/**
 * Cada decisión (hallazgo) es un <details> nativo: teclado y lectores de
 * pantalla lo manejan sin ARIA adicional. El contenido siempre se
 * renderiza como texto de React (nunca innerHTML), así que un valor de
 * cabecera hostil pegado por el visitante no puede ejecutarse.
 */
export function FindingItem({ finding, defaultOpen = false }: FindingItemProps) {
  const { confidence, text } = splitConfidence(finding.message);

  return (
    <details className="finding" open={defaultOpen}>
      <summary className="finding__summary">
        <SeverityBadge severity={finding.severity} />
        {confidence ? <ConfidenceBadge confidence={confidence} /> : null}
        <span className="finding__rule-id">{finding.ruleId}</span>
      </summary>
      <div className="finding__body">
        <p>{text}</p>
        {finding.evidencePath ? (
          <p className="finding__evidence">
            Evidencia: <code>{finding.evidencePath}</code>
          </p>
        ) : null}
        {finding.suggestion ? (
          <div className="finding__suggestion">
            <p className="finding__suggestion-label">
              Corrección sugerida (revisa el contexto real):
            </p>
            <p>{finding.suggestion}</p>
          </div>
        ) : null}
      </div>
    </details>
  );
}
