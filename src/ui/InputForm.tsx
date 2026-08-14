import { useEffect } from 'react';
import { LIMITS } from '../domain/limits';
import type { ResourceContext } from '../domain/types';

const RESOURCE_TYPE_OPTIONS: { value: ResourceContext['resourceType']; label: string }[] = [
  { value: 'html-page', label: 'Página HTML' },
  { value: 'json-api', label: 'API JSON' },
  { value: 'static-asset', label: 'Activo estático' },
  { value: 'auth-endpoint', label: 'Endpoint de autenticación' },
  { value: 'file-download', label: 'Descarga de archivo' },
  { value: 'user-pii', label: 'Datos personales de usuario' },
];

const SENSITIVITY_OPTIONS: { value: ResourceContext['sensitivity']; label: string }[] = [
  { value: 'public', label: 'Pública' },
  { value: 'internal', label: 'Interna' },
  { value: 'confidential', label: 'Confidencial' },
  { value: 'restricted', label: 'Restringida' },
];

interface InputFormProps {
  rawText: string;
  onRawTextChange: (value: string) => void;
  resourceContext: ResourceContext;
  onResourceContextChange: (value: ResourceContext) => void;
  onSubmit: () => void;
  onCancel: () => void;
  isProcessing: boolean;
  errorSummaryId?: string;
}

export function InputForm({
  rawText,
  onRawTextChange,
  resourceContext,
  onResourceContextChange,
  onSubmit,
  onCancel,
  isProcessing,
  errorSummaryId,
}: InputFormProps) {
  const tooLarge = rawText.length > LIMITS.MAX_RAW_TEXT_LENGTH;

  // Escape recuperable (04-sistema-visual-y-accesibilidad.md): cancela una
  // ejecución en curso desde cualquier punto del documento, no solo desde un
  // elemento interactivo concreto (evita jsx-a11y/no-noninteractive-element-interactions).
  useEffect(() => {
    if (!isProcessing) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isProcessing, onCancel]);

  return (
    <form
      className="input-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="field">
        <label className="field__label" htmlFor="raw-response">
          Respuesta HTTP ficticia
        </label>
        <textarea
          id="raw-response"
          className="field__control field__control--mono"
          rows={12}
          value={rawText}
          onChange={(event) => onRawTextChange(event.target.value)}
          aria-describedby={
            errorSummaryId ? `${errorSummaryId} raw-response-hint` : 'raw-response-hint'
          }
          aria-invalid={tooLarge || undefined}
          spellCheck={false}
        />
        <p id="raw-response-hint" className="field__hint">
          Línea de estado opcional (ej. <code>HTTP/1.1 200 OK</code>) seguida de cabeceras{' '}
          <code>Nombre: valor</code>, una por línea. {rawText.length}/{LIMITS.MAX_RAW_TEXT_LENGTH}{' '}
          caracteres.
        </p>
      </div>

      <fieldset className="field-group">
        <legend>Contexto del recurso (declarado por ti, no inferido)</legend>
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="resource-type">
              Tipo de recurso
            </label>
            <select
              id="resource-type"
              className="field__control"
              value={resourceContext.resourceType}
              onChange={(event) =>
                onResourceContextChange({
                  ...resourceContext,
                  resourceType: event.target.value as ResourceContext['resourceType'],
                })
              }
            >
              {RESOURCE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="sensitivity">
              Sensibilidad
            </label>
            <select
              id="sensitivity"
              className="field__control"
              value={resourceContext.sensitivity}
              onChange={(event) =>
                onResourceContextChange({
                  ...resourceContext,
                  sensitivity: event.target.value as ResourceContext['sensitivity'],
                })
              }
            >
              {SENSITIVITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field-row field-row--checkboxes">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={resourceContext.requiresFraming ?? false}
              onChange={(event) =>
                onResourceContextChange({
                  ...resourceContext,
                  requiresFraming: event.target.checked,
                })
              }
            />
            Necesita incrustarse en un iframe legítimo
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={resourceContext.isAuthenticated ?? false}
              onChange={(event) =>
                onResourceContextChange({
                  ...resourceContext,
                  isAuthenticated: event.target.checked,
                })
              }
            />
            Pertenece a un flujo autenticado
          </label>
        </div>
      </fieldset>

      <div className="input-form__actions">
        <button
          type="submit"
          className="button button--primary"
          disabled={isProcessing || tooLarge}
        >
          {isProcessing ? 'Procesando…' : 'Ejecutar escenario'}
        </button>
        {isProcessing ? (
          <button type="button" className="button button--secondary" onClick={onCancel}>
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  );
}
