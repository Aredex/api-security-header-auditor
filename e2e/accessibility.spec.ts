import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const MOBILE_VIEWPORT = { width: 390, height: 844 };

function primaryCta(page: Page) {
  return page.locator('header').getByRole('button', { name: 'Ejecutar escenario' });
}

async function expectNoDocumentOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));

  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
}

async function expectNoSeriousOrCriticalViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const blockingViolations = results.violations.filter(
    ({ impact }) => impact === 'serious' || impact === 'critical',
  );

  expect(blockingViolations).toEqual([]);
}

test.describe('Accesibilidad móvil a 390 × 844', () => {
  test.use({ viewport: MOBILE_VIEWPORT });

  test('el estado inicial no tiene desbordamiento ni violaciones graves o críticas', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoDocumentOverflow(page);
    await expectNoSeriousOrCriticalViolations(page);
  });

  test('el resultado tras la CTA principal no desborda ni introduce violaciones graves o críticas', async ({
    page,
  }) => {
    await page.goto('/');

    await primaryCta(page).click();
    await expect(page.getByText('La ejecución terminó.')).toBeVisible({ timeout: 10_000 });

    await expectNoDocumentOverflow(page);
    await expectNoSeriousOrCriticalViolations(page);
  });

  test('permite recorrer y ejecutar la experiencia principal solo con teclado', async ({
    context,
    page,
  }) => {
    await page.goto('/');

    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Saltar al contenido' });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();

    const journeyPage = await context.newPage();
    await journeyPage.goto('/');
    await journeyPage.keyboard.press('Tab');
    await journeyPage.keyboard.press('Tab');
    await expect(journeyPage.getByRole('link', { name: 'Privacidad' })).toBeFocused();
    await journeyPage.keyboard.press('Tab');
    await expect(primaryCta(journeyPage)).toBeFocused();
    await journeyPage.keyboard.press('Enter');

    await expect(journeyPage.getByText('La ejecución terminó.')).toBeVisible({ timeout: 10_000 });
    await expect(journeyPage.getByRole('heading', { name: 'Resultado' })).toBeVisible();
  });
});
