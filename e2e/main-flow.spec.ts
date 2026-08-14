import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Recorrido principal (30/90 s, ver 03-ux-flujos-y-contenido.md) + dos
 * casos límite/adversariales, como sustituto automático de las "5 pruebas
 * observadas" que no son posibles sin usuarios humanos disponibles (ver
 * playbook compartido, sección 0). Esto NO reemplaza pruebas con usuarios
 * reales; solo cubre el camino funcional de forma reproducible.
 */

/**
 * El botón "Ejecutar escenario" existe dos veces a propósito (CTA del hero
 * + submit del formulario, misma acción). En los tests usamos siempre el
 * submit del formulario para evitar ambigüedad de selector.
 */
function runScenarioButton(page: Page) {
  return page.getByLabel('Mesa de trabajo').getByRole('button', { name: 'Ejecutar escenario' });
}

test.describe('Camino feliz (0-30 s): ejecutar el fixture precargado', () => {
  test('el visitante ve el hero, ejecuta el escenario y obtiene un resultado', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Haz visible');
    await expect(page.getByText('Aún no hay resultado.')).toBeVisible();

    await runScenarioButton(page).click();

    await expect(page.getByText('La ejecución terminó.')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/no certifica seguridad/i)).toBeVisible();
  });
});

test.describe('90 s: abrir un hallazgo, cambiar un parámetro y exportar', () => {
  test('cambiar de fixture al escenario adversarial revela hallazgos críticos con confianza y evidencia', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByLabel('Escenario de ejemplo').selectOption('adversarial');
    await runScenarioButton(page).click();

    await expect(page.getByText('La ejecución terminó.')).toBeVisible({ timeout: 10_000 });

    const firstFinding = page.locator('details.finding').first();
    await expect(firstFinding).toBeVisible();
    await expect(firstFinding.getByText(/Confianza (alta|media|baja)/i)).toBeVisible();

    // Abrir explícitamente otro hallazgo (además del primero, ya abierto por defecto).
    const secondFinding = page.locator('details.finding').nth(1);
    await secondFinding.locator('summary').click();
    await expect(secondFinding).toHaveAttribute('open', '');
    await expect(secondFinding.getByText(/Evidencia:|Corrección sugerida/).first()).toBeVisible();
  });

  test('exportar genera una descarga con nombre de archivo del runId', async ({ page }) => {
    await page.goto('/');
    await runScenarioButton(page).click();
    await expect(page.getByText('La ejecución terminó.')).toBeVisible({ timeout: 10_000 });

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^run_happy-path_.*\.md$/);
  });
});

test.describe('Casos límite / adversariales', () => {
  test('una entrada inválida muestra un error tipado, enfocado y recuperable sin enviar datos', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByLabel('Escenario de ejemplo').selectOption('invalid-input');
    await runScenarioButton(page).click();

    const errorSummary = page.getByRole('alert');
    await expect(errorSummary).toBeVisible();
    await expect(errorSummary).toContainText('No pudimos procesar esta entrada');
    await expect(errorSummary).toBeFocused();
  });

  test('contenido adversarial (intento de XSS en una cabecera) nunca se ejecuta', async ({
    page,
  }) => {
    let dialogFired = false;
    page.on('dialog', () => {
      dialogFired = true;
    });

    await page.goto('/');
    await page.getByLabel('Escenario de ejemplo').selectOption('adversarial');
    await runScenarioButton(page).click();
    await expect(page.getByText('La ejecución terminó.')).toBeVisible({ timeout: 10_000 });

    expect(dialogFired).toBe(false);
    // El script pegado debe aparecer como texto plano (valor del textarea), no ejecutarse.
    await expect(page.getByLabel('Respuesta HTTP ficticia')).toHaveValue(/<script>/);
  });
});
