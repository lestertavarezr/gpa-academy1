import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

/** Parte de la ventana (0..1) que ocupa la escena sin desplazarse. */
const cuota = async (page: Page, testid: string) => {
  const b = (await page.getByTestId(testid).boundingBox())!, v = page.viewportSize()!;
  return (b.width * Math.max(0, Math.min(v.height, b.y + b.height) - Math.max(0, b.y))) / (v.width * v.height);
};

test.describe('laboratorio a pantalla', () => {
  test('1440×900: el modelo ocupa al menos el 55 % en la práctica guiada y el 45 % con puntaje', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/limberg?plano=1');
    await expect(page.getByTestId('visor-plano-guiado')).toBeVisible();
    expect(await cuota(page, 'escenario-guiado')).toBeGreaterThanOrEqual(0.55);
    for (const id of ['limberg', 'punto-simple']) {
      await page.goto(`/app/laboratorio/${id}?vista=plano`);
      await expect(page.getByTestId('escenario')).toBeVisible();
      expect(await cuota(page, 'escenario'), id).toBeGreaterThanOrEqual(0.45);
    }
  });

  test('un instrumento bloqueado dice en qué paso se usa', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/limberg?plano=1');
    await expect(page.getByTestId('herramienta-scalpel')).toBeDisabled();
    await page.getByTestId('herramienta-scalpel').click({ force: true });
    await expect(page.getByTestId('motivo-bloqueo')).toContainText('Traza la incisión');
    await expect(page.getByTestId('titulo-paso')).toHaveText('Colgajo de Limberg'); // no cambia de paso
  });

  test('pantalla completa y panel plegable amplían el modelo y conservan el estado de revisión', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/limberg?plano=1');
    await expect(page.getByTestId('visor-plano-guiado')).toBeVisible();
    const antes = await cuota(page, 'escenario-guiado');
    await page.getByTestId('lab-panel').click();
    await expect(page.getByTestId('titulo-paso')).toBeHidden();
    expect(await cuota(page, 'escenario-guiado')).toBeGreaterThan(antes);
    await page.getByTestId('lab-pantalla-completa').click();
    await expect.poll(() => cuota(page, 'escenario-guiado')).toBeGreaterThan(0.85);
    await expect(page.getByText('Rev. experto: pendiente')).toBeVisible();
    await page.getByTestId('lab-pantalla-completa').click();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement || !!document.querySelector('.lab[data-full]'))).toBe(false);
  });

  test('móvil sin WebGL: nada tapa los controles ni los vértices del colgajo, y el aviso se puede descartar', async ({ playwright }) => {
    test.setTimeout(120_000);
    const browser = await playwright.chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--disable-3d-apis', '--disable-gpu'] });
    const page = await browser.newPage({ baseURL: 'http://127.0.0.1:43123', viewport: { width: 390, height: 844 }, hasTouch: true });
    await login(page);
    await page.goto('/app/laboratorio/limberg');
    const aviso = page.getByTestId('aviso-3d-software');
    await expect(aviso).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('paso-siguiente').click();
    for (let i = 0; i < 2; i++) await page.getByTestId('plan-siguiente').click();
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => {
      const caja = (t: string) => document.querySelector(`[data-testid="${t}"]`)!.getBoundingClientRect();
      const pisa = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const cv = document.querySelector('[data-testid="visor-guiado"]') as unknown as { __guiado: { piezas: { poly: { x: number; y: number }[] }[]; proyectar: (p: { x: number; y: number }) => [number, number] } };
      const pts = cv.__guiado.piezas[0].poly.map((q) => cv.__guiado.proyectar(q));
      return {
        avisoSobreEscena: pisa(caja('aviso-3d-software'), caja('escenario-guiado')),
        // en cada vértice, lo primero que hay bajo el dedo es el propio modelo
        tapados: pts.filter(([x, y]) => document.elementFromPoint(x, y)?.getAttribute('data-testid') !== 'visor-guiado').length, vertices: pts.length,
        titulo: caja('titulo-paso').bottom <= innerHeight,
        desborde: document.documentElement.scrollWidth - innerWidth,
      };
    });
    expect(r).toEqual({ avisoSobreEscena: false, tapados: 0, vertices: 4, titulo: true, desborde: 0 });
    await aviso.getByRole('button', { name: 'Descartar el aviso' }).click();
    await expect(aviso).toHaveCount(0);
    await browser.close();
  });

  test('todas las tarjetas muestran el estado de revisión sin depender del ratón', async ({ page }) => {
    await login(page);
    await page.goto('/app/tecnicas');
    await expect(page.getByTestId('tarjeta-tecnica')).toHaveCount(74);
    await expect(page.getByTestId('tarjeta-tecnica').getByText('Revisión pendiente')).toHaveCount(74);
  });
});
