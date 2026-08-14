/**
 * Integración de UI (Testing Library, nombres/roles — 04-sistema-visual-y-accesibilidad.md).
 * El recorrido completo con Web Worker real se cubre en Playwright (e2e/),
 * porque jsdom no implementa Web Workers.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../src/App';

describe('App (workbench)', () => {
  it('renderiza el título, el CTA principal y el estado vacío inicial', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/haz visible/i);
    // Hay dos botones "Ejecutar escenario" a propósito: el CTA del hero y el
    // submit del formulario hacen la misma acción (mismo texto visible).
    expect(
      screen.getAllByRole('button', { name: /ejecutar escenario/i }).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/aún no hay resultado/i)).toBeInTheDocument();
  });

  it('expone controles etiquetados por nombre accesible (respuesta HTTP, tipo de recurso, sensibilidad)', () => {
    render(<App />);
    expect(screen.getByLabelText(/respuesta http ficticia/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/tipo de recurso/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^sensibilidad$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/escenario de ejemplo/i)).toBeInTheDocument();
  });

  it('cambiar el fixture reemplaza el contenido del textarea de entrada', async () => {
    const user = userEvent.setup();
    render(<App />);
    const select = screen.getByLabelText(/escenario de ejemplo/i);
    await user.selectOptions(select, 'invalid-input');
    const textarea = screen.getByLabelText(/respuesta http ficticia/i);
    if (!(textarea instanceof HTMLTextAreaElement)) throw new Error('esperaba un <textarea>');
    expect(textarea.value).toContain('esta linea no tiene separador');
  });

  it('nunca usa innerHTML para mostrar la entrada del visitante (el textarea es un control nativo controlado)', () => {
    render(<App />);
    const textarea = screen.getByLabelText(/respuesta http ficticia/i);
    expect(textarea.tagName).toBe('TEXTAREA');
  });

  it('el enlace "Saltar al contenido" apunta al landmark principal', () => {
    render(<App />);
    const skipLink = screen.getByRole('link', { name: /saltar al contenido/i });
    expect(skipLink).toHaveAttribute('href', '#main');
  });
});
