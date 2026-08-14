import { forwardRef } from 'react';
import type { AuditErrorDetail } from '../domain/types';

interface ErrorSummaryProps {
  id: string;
  message: string;
  details?: AuditErrorDetail[];
}

export const ErrorSummary = forwardRef<HTMLDivElement, ErrorSummaryProps>(function ErrorSummary(
  { id, message, details },
  ref,
) {
  return (
    <div id={id} ref={ref} role="alert" tabIndex={-1} className="error-summary">
      <p className="error-summary__message">
        No pudimos procesar esta entrada. Tus datos no se enviaron; corrige los campos señalados.
      </p>
      <p className="error-summary__detail">{message}</p>
      {details && details.length > 0 ? (
        <ul className="error-summary__list">
          {details.slice(0, 10).map((detail) => (
            <li key={`${detail.path}-${detail.reason}`}>
              <code>{detail.path}</code>: {detail.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
});
