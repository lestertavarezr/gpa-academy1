import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

type Pt = { x: number; y: number };
type Api = { proyectar: (p: Pt) => [number, number]; trazo: Pt[]; piezas: { poly: Pt[]; transform: { kind: 'rotate'; pivot: Pt; angle: number } | { kind: 'translate'; vec: Pt } }[] };

/** Primer número del texto de avance («54° / 180°» → 54). */
const num = (t: string) => parseFloat(t.replace(',', '.'));

const api = (page: Page) => page.evaluate(() => { const a = (document.querySelector('canvas, [data-testid="visor-plano-guiado"]') as unknown as { __guiado: { trazo: unknown; piezas: unknown } }).__guiado; return { trazo: a.trazo, piezas: a.piezas }; }) as Promise<Pick<Api, 'trazo' | 'piezas'>>;
const proj = (page: Page, p: Pt) => page.evaluate((q) => (document.querySelector('canvas, [data-testid="visor-plano-guiado"]') as unknown as { __guiado: Api }).__guiado.proyectar(q), p);

async function abrir(page: Page, id: string, plano = false) {
  await login(page);
  await page.goto(`/app/laboratorio/${id}${plano ? '?plano=1' : ''}`);
  await expect(page.getByTestId('escenario-guiado')).toBeVisible({ timeout: 30_000 });
  if (plano) await expect(page.getByTestId('visor-plano-guiado')).toBeVisible();
  else { await expect(page.locator('canvas')).toHaveCount(1, { timeout: 30_000 }); await page.waitForTimeout(2500); } // carga del modelo de cabeza y primer fotograma
}

async function hastaIncision(page: Page) {
  await page.getByTestId('paso-siguiente').click();
  for (let i = 0; i < 3; i++) await page.getByTestId('plan-siguiente').click();
  await expect(page.getByTestId('titulo-paso')).toHaveText('Traza la incisión');
}

/** Recorrido completo de la rotación con gestos de ratón (sirve para la vista plana y para la vista por software). */
async function recorrerRotacion(page: Page) {
    await hastaIncision(page);
    const { trazo, piezas } = await api(page);
    const pts: Pt[] = [];
    for (let i = 0; i < trazo.length - 1; i++) for (let k = 0; k < 5; k++) pts.push({ x: trazo[i].x + ((trazo[i + 1].x - trazo[i].x) * k) / 5, y: trazo[i].y + ((trazo[i + 1].y - trazo[i].y) * k) / 5 });
    pts.push(trazo[trazo.length - 1]);
    const [sx, sy] = await proj(page, pts[0]);
    await page.mouse.move(sx, sy); await page.mouse.down();
    for (const q of pts) { const [x, y] = await proj(page, q); await page.mouse.move(x, y); }
    await page.mouse.up();
    await expect(page.getByTestId('titulo-paso')).toHaveText('Levanta el colgajo', { timeout: 10_000 });
    const poly = piezas[0].poly; const cen = { x: poly.reduce((a, c) => a + c.x, 0) / poly.length, y: poly.reduce((a, c) => a + c.y, 0) / poly.length };
    const [cx, cy] = await proj(page, cen);
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx, cy - 260, { steps: 6 }); await page.mouse.up();
    await expect(page.getByTestId('titulo-paso')).toHaveText('Gira el colgajo', { timeout: 10_000 });
    const t = piezas[0].transform; if (t.kind !== 'rotate') throw new Error('La rotación debe girar');
    const R = Math.hypot(cen.x - t.pivot.x, cen.y - t.pivot.y), a0 = Math.atan2(cen.y - t.pivot.y, cen.x - t.pivot.x);
    await page.mouse.move(cx, cy); await page.mouse.down();
    for (let i = 4; i <= 40; i += 4) { const [x, y] = await proj(page, { x: t.pivot.x + R * Math.cos(a0 + (t.angle * i) / 40), y: t.pivot.y + R * Math.sin(a0 + (t.angle * i) / 40) }); await page.mouse.move(x, y); }
    await page.mouse.up();
    // El colgajo de rotación deja piel abierta donde estaba: hay que cerrarla (no debe quedar piel abierta) y suturarla.
    await expect(page.getByTestId('titulo-paso')).toHaveText('Cierra el defecto donante', { timeout: 10_000 });
    const cierre = await page.evaluate(() => (document.querySelector('canvas, [data-testid="visor-plano-guiado"]') as unknown as { __guiado: { cierre: { center: Pt; minor: Pt; half: number } } }).__guiado.cierre);
    const ini = await proj(page, { x: cierre.center.x + cierre.minor.x * cierre.half * 0.7, y: cierre.center.y + cierre.minor.y * cierre.half * 0.7 });
    const med = await proj(page, cierre.center);
    await page.mouse.move(ini[0], ini[1]); await page.mouse.down(); await page.mouse.move(med[0], med[1], { steps: 8 }); await page.mouse.up();
    expect(num(await page.getByTestId('progreso-valor').innerText())).toBeGreaterThan(40);
    await page.getByTestId('escenario-guiado').focus();
    for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('titulo-paso')).toHaveText('Sutura el colgajo y el cierre', { timeout: 10_000 });
    const n = await page.locator('[data-testid^="punto-"]').count();
    expect(n).toBeGreaterThanOrEqual(8); // flap + línea de cierre del defecto donante
    for (let i = 1; i <= n; i++) await page.getByTestId(`punto-${i}`).click();
    await expect(page.getByTestId('titulo-paso')).toHaveText('Revisa el resultado', { timeout: 10_000 });
    // En la revisión el colgajo se puede arrastrar con las pinzas, de ida y vuelta.
    await expect(page.getByTestId('herramienta-forceps')).toHaveAttribute('aria-pressed', 'true');
    const errores: string[] = []; page.on('pageerror', (e) => errores.push(e.message));
    const pz = piezas[0], tt = pz.transform; if (tt.kind !== 'rotate') throw new Error('La rotación debe girar');
    const R2 = Math.hypot(cen.x - tt.pivot.x, cen.y - tt.pivot.y), b0 = Math.atan2(cen.y - tt.pivot.y, cen.x - tt.pivot.x) + tt.angle;
    const [fx, fy] = await proj(page, { x: tt.pivot.x + R2 * Math.cos(b0), y: tt.pivot.y + R2 * Math.sin(b0) });
    await page.mouse.move(fx, fy); await page.mouse.down();
    for (let i = 1; i <= 6; i++) { const [x, y] = await proj(page, { x: tt.pivot.x + R2 * Math.cos(b0 - (tt.angle * i) / 12), y: tt.pivot.y + R2 * Math.sin(b0 - (tt.angle * i) / 12) }); await page.mouse.move(x, y); }
    await page.mouse.up();
    expect(errores).toEqual([]);
}

test.describe('práctica guiada sobre la cabeza', () => {
  test('Z-plastia: se corta, levanta, gira y sutura con gestos de ratón, y luego se responde la comprobación', async ({ page }) => {
    test.setTimeout(240_000); // WebGL por software: cada movimiento del puntero cuesta un fotograma

    await abrir(page, 'z-plastia');
    await expect(page.getByTestId('contador-paso')).toHaveText(/^01 \/ \d\d$/);
    await expect(page.getByTestId('herramienta-scalpel')).toBeDisabled();
    await page.getByTestId('angulo-45').click(); // el ángulo del caso se elige en el plan y reinicia el recorrido
    await page.getByTestId('angulo-60').click();
    await hastaIncision(page);
    await expect(page.getByTestId('herramienta-scalpel')).toHaveAttribute('aria-pressed', 'true');

    const { trazo, piezas } = await api(page);
    // Incisión: se arrastra el bisturí sobre la línea; el avance se mide y no se puede saltar un tramo.
    const pts: Pt[] = [];
    for (let i = 0; i < trazo.length - 1; i++) for (let k = 0; k < 5; k++) pts.push({ x: trazo[i].x + ((trazo[i + 1].x - trazo[i].x) * k) / 5, y: trazo[i].y + ((trazo[i + 1].y - trazo[i].y) * k) / 5 });
    pts.push(trazo[trazo.length - 1]);
    const [sx, sy] = await proj(page, pts[0]);
    await page.mouse.move(sx, sy); await page.mouse.down();
    for (const q of pts) { const [x, y] = await proj(page, q); await page.mouse.move(x, y); }
    await page.mouse.up();
    await expect(page.getByTestId('titulo-paso')).toHaveText('Levanta los colgajos', { timeout: 10_000 });

    // Levantar con las pinzas.
    const poly = piezas[0].poly; const cen = { x: poly.reduce((a, c) => a + c.x, 0) / poly.length, y: poly.reduce((a, c) => a + c.y, 0) / poly.length };
    const [cx, cy] = await proj(page, cen);
    await page.mouse.move(cx, cy); await page.mouse.down();
    await page.mouse.move(cx, cy - 90, { steps: 3 });
    const mid = num(await page.getByTestId('progreso-valor').innerText());
    expect(mid).toBeGreaterThan(30); expect(mid).toBeLessThan(90);
    await page.mouse.move(cx, cy - 230, { steps: 4 }); await page.mouse.up();
    await expect(page.getByTestId('titulo-paso')).toHaveText('Transpón los colgajos', { timeout: 10_000 });

    // Transponer: el puntero recorre el arco del colgajo alrededor de su propio punto de giro (ida hasta la mitad, vuelta parcial y ida completa).
    const t = piezas[0].transform; if (t.kind !== 'rotate') throw new Error('Z-plastia debe girar');
    const R = Math.hypot(cen.x - t.pivot.x, cen.y - t.pivot.y), a0 = Math.atan2(cen.y - t.pivot.y, cen.x - t.pivot.x);
    const at = async (f: number) => proj(page, { x: t.pivot.x + R * Math.cos(a0 + t.angle * f), y: t.pivot.y + R * Math.sin(a0 + t.angle * f) });
    await page.mouse.move(cx, cy); await page.mouse.down();
    for (let i = 5; i <= 25; i += 5) { const [x, y] = await at(i / 50); await page.mouse.move(x, y); }
    await expect(page.getByTestId('progreso-valor')).toContainText('15°'); // la mitad del giro de 30° de cada colgajo
    for (let i = 20; i >= 15; i -= 5) { const [x, y] = await at(i / 50); await page.mouse.move(x, y); } // retroceder deshace
    const back = num(await page.getByTestId('progreso-valor').innerText());
    expect(back).toBeLessThan(90);
    for (let i = 20; i <= 50; i += 5) { const [x, y] = await at(i / 50); await page.mouse.move(x, y); }
    await page.mouse.up();
    await expect(page.getByTestId('titulo-paso')).toHaveText('Fija con puntos', { timeout: 10_000 });

    // Sutura: solo el siguiente punto está activo, y hay que colocarlos en orden.
    await expect(page.getByTestId('punto-1')).toBeVisible({ timeout: 15_000 });
    const n = await page.locator('[data-testid^="punto-"]').count();
    expect(n).toBeGreaterThanOrEqual(6);
    await expect(page.getByTestId('punto-1')).toBeEnabled();
    await expect(page.getByTestId('punto-2')).toBeDisabled();
    for (let i = 1; i <= n; i++) await page.getByTestId(`punto-${i}`).click();
    await expect(page.getByTestId('titulo-paso')).toHaveText('Revisa el resultado', { timeout: 10_000 });

    await page.getByTestId('respuesta-1').click();
    await expect(page.getByTestId('respuesta-texto')).toContainText('No:');
    await page.getByTestId('respuesta-0').click();
    await expect(page.getByTestId('respuesta-texto')).toContainText('Correcto');
    await page.getByTestId('paso-siguiente').click();
    await expect(page.getByTestId('terminado')).toBeVisible();
    await expect(page.getByTestId('terminado')).toContainText('no genera puntaje');
  });

  test('colgajo de rotación con teclado: deshacer, reiniciar y vista oblicua', async ({ page }) => {
    await abrir(page, 'rotacion');
    await hastaIncision(page);
    const escenario = page.getByTestId('escenario-guiado');
    await escenario.focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    const v1 = num(await page.getByTestId('progreso-valor').innerText());
    expect(v1).toBeGreaterThan(0);
    await page.keyboard.press('ArrowLeft');
    const v2 = num(await page.getByTestId('progreso-valor').innerText());
    expect(v2).toBeLessThan(v1);
    await page.getByTestId('guiado-deshacer').click();
    await expect(page.getByTestId('progreso-valor')).toHaveText('0 %');
    await escenario.focus();
    for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('titulo-paso')).toHaveText('Levanta el colgajo', { timeout: 10_000 });
    await page.getByTestId('vista-oblique').click();
    await expect(page.getByTestId('vista-oblique')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('guiado-reiniciar').click();
    await expect(page.getByTestId('contador-paso')).toHaveText(/^01 \/ \d\d$/);
    await expect(page.getByTestId('titulo-paso')).toHaveText('Colgajo de rotación');
  });

  test('el interruptor lleva al laboratorio clásico con puntaje y de vuelta', async ({ page }) => {
    await abrir(page, 'z-plastia');
    await page.getByTestId('lab-clasico').click();
    await expect(page).toHaveURL(/lab=clasico/);
    await expect(page.getByTestId('consigna')).toBeVisible({ timeout: 30_000 }); // sin GPU, montar la otra escena 3D bloquea unos segundos
    await page.getByTestId('lab-guiado').click();
    await expect(page.getByTestId('escenario-guiado')).toBeVisible({ timeout: 30_000 });
  });

  test('sin WebGL (vista plana 2D) el recorrido de la rotación se hace igual con gestos de ratón', async ({ page }) => {
    await abrir(page, 'rotacion', true);
    await expect(page.getByTestId('vista-3d')).toBeVisible();
    await recorrerRotacion(page);
    await page.getByTestId('vista-3d').click();
    await expect(page.locator('canvas')).toHaveCount(1, { timeout: 20_000 });
  });

  test('demostración automática: el programa hace la técnica y luego el usuario la practica', async ({ page }) => {
    test.setTimeout(180_000);
    await abrir(page, 'z-plastia', true);
    await expect(page.getByTestId('ver-demo')).toBeVisible();
    await page.getByTestId('ver-demo').click();
    await expect(page.getByTestId('demo-banner')).toBeVisible();
    await page.getByTestId('demo-vel-2').click();
    await page.getByTestId('demo-pausa').click(); // pausa: el avance se detiene
    const antes = await page.getByTestId('contador-paso').innerText();
    await page.waitForTimeout(1500);
    expect(await page.getByTestId('contador-paso').innerText()).toBe(antes);
    await page.getByTestId('demo-pausa').click();
    // Recorre sola todos los pasos hasta el final y ofrece pasar a la práctica.
    await expect(page.getByTestId('demo-hazlo')).toBeVisible({ timeout: 120_000 });
    await expect(page.getByTestId('titulo-paso')).toHaveText('Revisa el resultado');
    await page.getByTestId('demo-hazlo').click();
    await expect(page.getByTestId('demo-banner')).toHaveCount(0);
    await expect(page.getByTestId('contador-paso')).toHaveText(/^02 \/ \d\d$/);
    // Ahora el usuario puede avanzar el plan y cortar él mismo (los gestos ya no están bloqueados).
    for (let i = 0; i < 3; i++) await page.getByTestId('plan-siguiente').click();
    await expect(page.getByTestId('titulo-paso')).toHaveText('Traza la incisión');
    await page.getByTestId('escenario-guiado').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    expect(num(await page.getByTestId('progreso-valor').innerText())).toBeGreaterThan(0);
  });

  test('«Omitir y practicar» sale de la demostración sin esperar', async ({ page }) => {
    await abrir(page, 'rotacion', true);
    await page.getByTestId('ver-demo').click();
    await page.getByTestId('demo-omitir').click();
    await expect(page.getByTestId('demo-banner')).toHaveCount(0);
    await expect(page.getByTestId('contador-paso')).toHaveText(/^02 \/ \d\d$/);
  });
});

test.describe('sin WebGL: vista 3D por software', () => {
  test('el navegador no tiene WebGL pero se ve la cabeza en 3D y el recorrido funciona con el ratón', async ({ playwright }) => {
    test.setTimeout(240_000);
    // Navegador propio con WebGL desactivado de verdad (los flags globales de la configuración lo activan).
    const browser = await playwright.chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--disable-3d-apis', '--disable-gpu'] });
    const page = await browser.newPage({ baseURL: 'http://127.0.0.1:43123', viewport: { width: 1440, height: 900 } });
    await login(page);
    await page.goto('/app/laboratorio/rotacion');
    await expect(page.getByTestId('escenario-guiado')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('aviso-3d-software')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('visor-guiado')).toBeVisible();
    expect(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2') || !!document.createElement('canvas').getContext('webgl'))).toBe(false);
    // La imagen no está en blanco: buena parte de la escena es piel.
    await expect.poll(() => page.evaluate(() => {
      const c = document.querySelector('[data-testid="visor-guiado"]') as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 0; i < d.length; i += 40) if (d[i] > d[i + 2] + 15) n++; // tono cálido de la piel; el fondo es gris azulado
      return n / (d.length / 40);
    }), { timeout: 20_000 }).toBeGreaterThan(0.5);
    await page.getByTestId('vista-oblique').click();
    await page.getByTestId('vista-work').click().catch(() => {});
    await recorrerRotacion(page);
    await browser.close();
  });
});
