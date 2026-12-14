import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('práctica de sutura: demostración previa y vista 3D', () => {
  test('la demostración hace las pasadas, el acercamiento y el nudo, y luego deja practicar sin tocar el intento', async ({ page }) => {
    test.setTimeout(120_000);
    await login(page);
    await page.goto('/app/laboratorio/punto-simple?vista=plano');
    await expect(page.getByTestId('ver-demo-sutura')).toBeVisible();
    await expect(page.getByTestId('siguiente-marca')).toContainText('(0/4)');
    await page.getByTestId('ver-demo-sutura').click();
    await expect(page.getByTestId('demo-sutura')).toBeVisible();
    await expect(page.getByTestId('demo-sutura-texto')).toContainText('Pasada 1 de 4');
    await page.getByTestId('demo-sutura-vel-2').click();
    // pausa: el texto no cambia mientras está en pausa
    await page.getByTestId('demo-sutura-pausa').click();
    const antes = await page.getByTestId('demo-sutura-texto').innerText();
    await page.waitForTimeout(1200);
    expect(await page.getByTestId('demo-sutura-texto').innerText()).toBe(antes);
    await page.getByTestId('demo-sutura-pausa').click();
    await expect(page.getByTestId('demo-sutura-hazlo')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('demo-sutura-texto')).toContainText('Ahora hazlo tú');
    await page.getByTestId('demo-sutura-hazlo').click();
    await expect(page.getByTestId('demo-sutura')).toHaveCount(0);
    // el intento del usuario sigue limpio: ninguna pasada registrada
    await expect(page.getByTestId('siguiente-marca')).toContainText('(0/4)');
  });

  test('«Omitir y practicar» sale de la demostración; en evaluación no hay demostración', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/continua?vista=plano');
    await page.getByTestId('ver-demo-sutura').click();
    await page.getByTestId('demo-sutura-omitir').click();
    await expect(page.getByTestId('demo-sutura')).toHaveCount(0);
    await page.goto('/app/laboratorio/continua?modo=evaluacion&vista=plano');
    await expect(page.getByTestId('ver-demo-sutura')).toBeDisabled();
  });
});

test.describe('sin WebGL: vista 3D de sutura por software', () => {
  test('hay vista 3D aunque el navegador no tenga WebGL: se ve el bloque de piel y se marcan pasadas con clic', async ({ playwright }) => {
    test.setTimeout(150_000);
    const browser = await playwright.chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--disable-3d-apis', '--disable-gpu'] });
    const page = await browser.newPage({ baseURL: 'http://127.0.0.1:43123', viewport: { width: 1440, height: 900 } });
    await login(page);
    await page.goto('/app/laboratorio/punto-simple');
    await expect(page.getByTestId('aviso-3d-software')).toBeVisible({ timeout: 30_000 });
    expect(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2') || !!document.createElement('canvas').getContext('webgl'))).toBe(false);
    await expect(page.getByTestId('visor-3d')).toBeVisible();
    // La imagen no está en blanco ni es solo el fondo.
    await expect.poll(() => page.evaluate(() => {
      const c = document.querySelector('[data-testid="visor-3d"]') as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 0; i < d.length; i += 40) if (Math.abs(d[i] - 9) + Math.abs(d[i + 1] - 22) + Math.abs(d[i + 2] - 42) > 60) n++;
      return n / (d.length / 40);
    }), { timeout: 20_000 }).toBeGreaterThan(0.3);
    // Dos clics (entrada y salida) registran una pasada.
    const proj = (q: { x: number; y: number }) => page.evaluate((p) => (document.querySelector('[data-testid="visor-3d"]') as unknown as { __sutura: { proyectar: (q: { x: number; y: number }) => [number, number] } }).__sutura.proyectar(p), q);
    await expect(page.getByTestId('siguiente-marca')).toContainText('(0/4)');
    const [x1, y1] = await proj({ x: -9, y: -6 }); await page.mouse.click(x1, y1);
    await expect(page.getByTestId('siguiente-marca')).toContainText('salida');
    const [x2, y2] = await proj({ x: -9, y: 6 }); await page.mouse.click(x2, y2);
    await expect(page.getByTestId('siguiente-marca')).toContainText('(1/4)');
    // La demostración también funciona en 3D por software.
    await page.getByTestId('ver-demo-sutura').click();
    await page.getByTestId('demo-sutura-vel-2').click();
    await expect(page.getByTestId('demo-sutura-hazlo')).toBeVisible({ timeout: 90_000 });
    await browser.close();
  });
});
