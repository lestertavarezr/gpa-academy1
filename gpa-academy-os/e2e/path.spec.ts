import { expect, test } from '@playwright/test';
import { registerFresh } from './helpers';

test.describe('ruta de aprendizaje', () => {
  test('arranca en cero, recomienda lo más básico y avanza al dominar una técnica', async ({ page }) => {
    await registerFresh(page);
    await page.getByRole('link', { name: 'Ruta de aprendizaje' }).first().click();
    await expect(page).toHaveURL(/\/app\/ruta$/);
    await expect(page.getByTestId('ruta-dominadas')).toHaveText('0/55');
    for (let n = 1; n <= 10; n++) await expect(page.getByTestId(`nivel-${n}`)).toBeVisible();
    // lo primero es lo más básico: el nudo, en modo guiado
    const siguiente = page.getByTestId('ruta-siguiente');
    await expect(siguiente).toContainText('Nudo');
    await expect(siguiente).toContainText('modo guiado');
    await expect(page.getByTestId('paso-nudo')).toBeVisible();

    // Evaluación del nudo (en evaluación el nudo es del cirujano: una vuelta doble y una simple de sentido contrario)
    await page.goto('/app/laboratorio/nudo?modo=evaluacion&vista=plano');
    await page.getByTestId('vista-plano').click();
    await page.getByTestId('btn-revisar').click();
    await page.getByTestId('vuelta-doble-1').click();
    await page.getByTestId('vuelta-simple-2').click();
    await page.getByTestId('btn-confirmar').click();
    await page.getByTestId('btn-aguja').click();
    await page.getByTestId('btn-guardar').click();
    const score = parseFloat((await page.getByTestId('puntaje-oficial').innerText()).replace(',', '.'));
    expect(score).toBeGreaterThanOrEqual(95);
    await expect(page.getByTestId('ruta-tras-guardar')).toContainText('Dominada');
    await expect(page.getByTestId('ruta-tras-guardar')).toContainText('Siguiente en la ruta: Punto simple');

    await page.goto('/app/ruta');
    await expect(page.getByTestId('ruta-dominadas')).toHaveText('1/55');
    await expect(page.getByTestId('ruta-siguiente')).toContainText('Punto simple');
    // el panel resume el avance
    await page.goto('/app');
    await expect(page.getByTestId('tarjeta-ruta')).toContainText('1 de 55');
  });

  test('los intentos de ejemplo no cuentan para la ruta', async ({ page }) => {
    await page.goto('/entrar');
    await page.getByLabel('Correo').fill('estudiante@gpa.example');
    await page.getByLabel('Contraseña').fill('GpaDemo-2026');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/app$/);
    await page.goto('/app/ruta');
    await expect(page.getByText(/intentos de ejemplo no cuentan/)).toBeVisible();
  });
});
