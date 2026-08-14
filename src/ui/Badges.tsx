import type { Confidence, Severity } from '../domain/types';

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Crítico',
  error: 'Error',
  warning: 'Advertencia',
  info: 'Informativo',
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className={`badge badge--severity-${severity}`}>
      <span aria-hidden="true" className="badge__dot" />
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  alta: 'Confianza alta',
  media: 'Confianza media',
  baja: 'Confianza baja',
};

export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  return (
    <span className={`badge badge--confidence-${confidence}`}>{CONFIDENCE_LABEL[confidence]}</span>
  );
}
