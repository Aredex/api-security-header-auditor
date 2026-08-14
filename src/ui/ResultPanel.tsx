import { useEffect, useRef } from 'react';
import type { AuditErrorDetail, AuditOutputEnvelope } from '../domain/types';
import { ErrorSummary } from './ErrorSummary';
import { FindingItem } from './FindingItem';
import type { ExportFormat } from '../domain/export';

export type ExecutionState = 'idle' | 'processing' | 'cancelled' | 'completed' | 'error';

interface ResultPanelProps {
  state: ExecutionState;
  progress: number;
  result: AuditOutputEnvelope | null;
  errorMessage: string | null;
  errorDetails: AuditErrorDetail[];
  exportFormat: ExportFormat;
  onExportFormatChange: (format: ExportFormat) => void;
  onExport: () => void;
  onClearLocalData: () => void;
  errorSummaryId: string;
}

export function ResultPanel({
  state,
  progress,
  result,
  errorMessage,
  errorDetails,
  exportFormat,
  onExportFormatChange,
  onExport,
  onClearLocalData,
  errorSummaryId,
}: ResultPanelProps) {
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state === 'error') errorRef.current?.focus();
  }, [state]);

  return (
    <section className="result-panel" aria-labelledby="result-heading">
      <div className="result-panel__header">
        <h2 id="result-heading">Resultado</h2>
        <button type="button" className="button button--ghost" onClick={onClearLocalData}>
          Eliminar datos locales
        </button>
      </div>

      <div aria-live="polite" className="result-panel__status">
        {state === 'idle' && (
          <p className="result-panel__empty">
            Aún no hay resultado. Ejecuta el fixture para ver cada decisión.
          </p>
        )}
        {state === 'processing' && (
          <p className="result-panel__processing">
            Procesando… {Math.round(progress * 100)}%
            <span
              className="progress-bar"
              role="progressbar"
              aria-valuenow={Math.round(progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span
                className="progress-bar__fill"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </span>
          </p>
        )}
        {state === 'cancelled' && (
          <p className="result-panel__cancelled">
            Ejecución cancelada. Tus datos no se enviaron a ningún servidor. Puedes reiniciar cuando
            quieras.
          </p>
        )}
        {state === 'error' && errorMessage && (
          <ErrorSummary
            ref={errorRef}
            id={errorSummaryId}
            message={errorMessage}
            details={errorDetails}
          />
        )}
      </div>

      {state === 'completed' && result ? (
        <div className="result-panel__content">
          <p className="result-panel__summary">
            La ejecución terminó. Abre cada decisión para revisar su evidencia.
          </p>
          <p className="result-panel__disclaimer">{result.summary}</p>
          <dl className="result-panel__meta">
            <div>
              <dt>Estado</dt>
              <dd>{result.status}</dd>
            </div>
            <div>
              <dt>Run ID</dt>
              <dd>
                <code>{result.runId}</code>
              </dd>
            </div>
            <div>
              <dt>Versión de reglas</dt>
              <dd>{result.evidence.rulesVersion}</dd>
            </div>
          </dl>

          {result.findings.length === 0 ? (
            <p>Sin hallazgos con las reglas disponibles en esta versión.</p>
          ) : (
            <ul className="finding-list">
              {result.findings.map((finding, index) => (
                <li key={finding.ruleId}>
                  <FindingItem finding={finding} defaultOpen={index === 0} />
                </li>
              ))}
            </ul>
          )}

          <div className="export-controls">
            <label className="field__label" htmlFor="export-format">
              Formato de exportación
            </label>
            <select
              id="export-format"
              className="field__control"
              value={exportFormat}
              onChange={(event) => onExportFormatChange(event.target.value as ExportFormat)}
            >
              <option value="markdown">Markdown</option>
              <option value="json">JSON</option>
            </select>
            <button type="button" className="button button--secondary" onClick={onExport}>
              Exportar
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
