import { expect, test } from '@playwright/test';
import { centers, DEMO, login } from './helpers';

test.describe('acceso y panel', () => {
  test('redirige a /entrar sin sesión y rechaza credenciales malas', async ({ page }) => {
    await page.goto('/app');
    await expect(page).toHaveURL(/\/entrar/);
    await page.getByLabel('Correo').fill(DEMO.student);
    await page.getByLabel('Contraseña').fill('incorrecta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText(/incorrect|inválid|no coincide/i)).toBeVisible();
  });

  test('el estudiante entra, ve el aviso de datos de ejemplo y no ve la cohorte', async ({ page }) => {
    await login(page);
    await expect(page.getByText('Datos de ejemplo').first()).toBeVisible();
    await expect(page.getByText('No son resultados reales de un estudiante')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cohorte' })).toHaveCount(0);
    await page.goto('/app/cohorte');
    await expect(page).toHaveURL(/\/app$/);
  });

  test('el instructor sí ve la cohorte, con aviso de ejemplo', async ({ page }) => {
    await login(page, DEMO.instructor);
    await page.getByRole('link', { name: 'Cohorte' }).click();
    await expect(page.getByRole('heading', { name: /Cohorte/ })).toBeVisible();
    await expect(page.getByText(/ejemplo/i).first()).toBeVisible();
  });

  test('el menú ya no muestra Anatomía 3D, Instrumental quirúrgico ni Animaciones, y sus rutas vuelven al panel', async ({ page }) => {
    await login(page);
    for (const nombre of ['Anatomía 3D', 'Instrumental quirúrgico', 'Animaciones']) await expect(page.getByRole('link', { name: nombre })).toHaveCount(0);
    await expect(page.getByText('En desarrollo')).toHaveCount(0);
    for (const ruta of ['anatomia', 'instrumentos', 'animaciones']) {
      await page.goto(`/app/${ruta}`);
      await expect(page).toHaveURL(/\/app$/);
    }
  });
});

test.describe('biblioteca', () => {
  test('74 fichas, filtros y ficha de catálogo sin simulador', async ({ page }) => {
    await login(page);
    await page.goto('/app/tecnicas');
    await expect(page.getByTestId('tarjeta-tecnica')).toHaveCount(74);
    await page.getByLabel('Buscar').first().fill('limberg');
    await expect(page.getByTestId('tarjeta-tecnica')).toHaveCount(1);
    await page.goto('/app/tecnicas/diep');
    await expect(page.getByText('Solo catálogo')).toBeVisible();
    await expect(page.getByText('Limitaciones educativas')).toBeVisible();
    await expect(page.getByText(/Revisión por experto: pendiente/)).toBeVisible();
    await page.goto('/app/laboratorio/diep');
    await expect(page.getByText('Esta técnica no tiene simulador')).toBeVisible();
  });
});

test.describe('laboratorio', () => {
  test('Limberg: el colgajo se mueve arrastrándolo con el ratón (ida y vuelta) en el plano', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/limberg?vista=plano');
    await page.getByTestId('btn-revisar').click();
    for (const [x, y] of await centers(page, '[data-testid=marca-ref]')) await page.mouse.click(x, y);
    await page.getByTestId('btn-confirmar').click();
    const box = (await page.locator('[data-testid^="colgajo-"]').first().boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const leer = async () => parseFloat((await page.getByTestId('indicador').innerText()).replace(/\(.*\)/, '').replace(/[^0-9,]/g, '').replace(',', '.'));
    // el sentido del giro depende del colgajo: se prueba cada dirección hasta que el indicador sube
    let g1 = 0, ida: [number, number] = [0, 0];
    for (const d of [[70, 0], [-70, 0], [0, 70], [0, -70]] as [number, number][]) {
      await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + d[0], cy + d[1], { steps: 12 }); await page.mouse.up();
      g1 = await leer();
      if (g1 > 0) { ida = d; break; }
    }
    expect(g1).toBeGreaterThan(0);
    await expect(page.getByTestId('indicador')).toContainText('Giro');
    // volver hacia atrás deshace el giro: el indicador baja
    const caja = (await page.locator('[data-testid^="colgajo-"]').first().boundingBox())!;
    const mx = caja.x + caja.width / 2, my = caja.y + caja.height / 2;
    await page.mouse.move(mx, my); await page.mouse.down(); await page.mouse.move(mx - ida[0], my - ida[1], { steps: 12 }); await page.mouse.up();
    const g2 = await leer();
    expect(g2).toBeLessThan(g1);
    // arrastrar sobre el colgajo no coloca marcas nuevas
    await expect(page.getByTestId('siguiente-marca')).toHaveCount(0);
  });

  test('colgajo de Limberg de punta a punta en el plano, con puntaje del servidor', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/limberg?vista=plano');
    await page.getByTestId('vista-plano').click();
    await expect(page.getByTestId('consigna')).toContainText('rombo');
    await page.getByTestId('btn-revisar').click();
    await page.getByTestId('btn-ayuda').count(); // en guiado no existe
    const refs = await centers(page, '[data-testid=marca-ref]');
    expect(refs).toHaveLength(2);
    for (const [x, y] of refs) await page.mouse.click(x, y);
    await page.getByTestId('btn-confirmar').click();
    await page.getByTestId('btn-incision').click();
    await page.getByTestId('btn-transferir').click();
    await expect(page.getByTestId('indicador')).toContainText('Giro');
    await page.getByTestId('btn-guardar').click();
    const score = await page.getByTestId('puntaje-oficial').innerText();
    expect(parseFloat(score.replace(',', '.'))).toBeGreaterThanOrEqual(95);
    await expect(page.getByText('Puntaje oficial (servidor)')).toBeVisible();
    // el intento queda en el historial real, sin marca de ejemplo
    await page.goto('/app/progreso');
    await expect(page.getByText('Colgajo de Limberg').first()).toBeVisible();
  });

  test('evaluación: sin pistas ni referencia hasta guardar; entrega vacía = 0', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/limberg?modo=evaluacion&vista=plano');
    await page.getByTestId('vista-plano').click();
    await expect(page.getByTestId('pista')).toHaveCount(0);
    await expect(page.getByTestId('btn-comparar')).toBeDisabled();
    await expect(page.getByTestId('marca-ref')).toHaveCount(0);
    await page.getByTestId('btn-guardar').click();
    await expect(page.getByTestId('puntaje-oficial')).toHaveText('0');
    await expect(page.getByTestId('btn-comparar')).toBeEnabled();
  });

  test('práctica: la pista solo aparece al pedir ayuda contextual', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/limberg?modo=practica&vista=plano');
    await page.getByTestId('vista-plano').click();
    await expect(page.getByTestId('pista')).toHaveCount(0);
    await page.getByTestId('btn-ayuda').click();
    await expect(page.getByTestId('pista')).toBeVisible();
  });

  test('sutura punto simple: pasadas, acercamiento, nudo cuadrado y aguja', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/punto-simple?vista=plano');
    await page.getByTestId('vista-plano').click();
    await page.getByTestId('btn-revisar').click();
    await page.getByTestId('btn-comparar').click();
    await page.getByTestId('slider-angulo').fill('90');
    await page.getByTestId('slider-profundidad').fill('3');
    // los controles están en la columna derecha: al rellenarlos la página puede desplazarse, así que las posiciones se miden después
    await page.getByTestId('plano').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, 0));
    const pts = await centers(page, '[data-testid=comparar-ref] circle');
    expect(pts).toHaveLength(8);
    for (const [x, y] of pts) await page.mouse.click(x, y);
    await page.getByTestId('btn-confirmar').click();
    await page.getByTestId('slider-acercar').fill('6');
    await page.getByTestId('vuelta-simple-1').click();
    await page.getByTestId('vuelta-simple-2').click();
    await page.getByTestId('btn-aguja').click();
    await expect(page.getByTestId('aguja')).toBeVisible();
    await page.getByTestId('btn-guardar').click();
    const score = await page.getByTestId('puntaje-oficial').innerText();
    expect(parseFloat(score.replace(',', '.'))).toBeGreaterThanOrEqual(95);
  });

  test('sutura: repetir el sentido del nudo es nudo de abuela y no se acredita', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/nudo?vista=plano');
    await page.getByTestId('vista-plano').click();
    await page.getByRole('button', { name: 'Nudo cuadrado' }).click();
    await page.getByTestId('vuelta-simple-1').click();
    await page.getByTestId('vuelta-simple-1').click();
    await page.getByTestId('btn-guardar').click();
    await expect(page.getByText(/nudo de abuela/i).first()).toBeVisible();
  });
});

test.describe('3D y adaptación', () => {
  test('la vista 3D arranca, expone el nivel de calidad y la escena sigue siendo interactiva', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/z-plastia?lab=clasico');
    await expect(page.locator('canvas')).toHaveCount(1, { timeout: 20_000 });
    await expect.poll(() => page.evaluate(() => document.body.dataset.render), { timeout: 20_000 }).toMatch(/^(reduced|balanced|high)$/);
    await page.getByTestId('btn-revisar').click();
    await expect(page.getByTestId('siguiente-marca')).toContainText('1/');
    // un clic sobre la piel en 3D coloca una marca (la escena interpreta el clic en coordenadas del plano)
    const box = (await page.locator('canvas').boundingBox())!;
    await page.waitForTimeout(1500);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByTestId('siguiente-marca')).toContainText('2/');
  });

  test('en pantalla angosta el menú es un desplegable y arranca en calidad reducida', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await login(page);
    await expect(page.getByRole('button', { name: 'Menú' })).toBeVisible();
    await page.getByRole('button', { name: 'Menú' }).click();
    await page.locator('#menu-movil').getByRole('link', { name: /Laboratorio de simulación/ }).click();
    await expect(page).toHaveURL(/\/app\/laboratorio$/);
    await page.goto('/app/laboratorio/limberg?lab=clasico');
    await expect.poll(() => page.evaluate(() => document.body.dataset.render), { timeout: 20_000 }).toBe('reduced');
    await ctx.close();
  });
});

test.describe('diseño del laboratorio', () => {
  for (const id of ['limberg', 'kessler']) {
    test(`${id}: las acciones y las medidas quedan pegadas al simulador`, async ({ page }) => {
      await login(page);
      await page.goto(`/app/laboratorio/${id}?vista=plano`);
      await page.getByTestId('btn-revisar').click();
      const stage = (await page.getByTestId('escenario').boundingBox())!;
      const actions = (await page.getByTestId('acciones').boundingBox())!;
      const measures = (await page.getByTestId('medidas').boundingBox())!;
      expect(actions.y - (stage.y + stage.height), 'acciones justo debajo de la escena').toBeLessThan(90);
      expect(measures.y - (actions.y + actions.height), 'medidas justo debajo de las acciones').toBeLessThan(30);
      // y en la misma columna que la escena (no en la columna de la derecha)
      expect(Math.abs(actions.x - stage.x)).toBeLessThan(4);
      expect(Math.abs(measures.x - stage.x)).toBeLessThan(4);
    });
  }

  test('Kessler: sin bloque de piel, con un tendón seccionado en el plano y en 3D', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/kessler?vista=plano');
    await expect(page.getByTestId('consigna')).toContainText('tendón seccionado');
    await expect(page.getByTestId('tendon-plano')).toBeVisible();
    await page.getByRole('button', { name: 'Revisar el tendón' }).click();
    await page.goto('/app/laboratorio/kessler');
    await expect(page.locator('canvas')).toHaveCount(1, { timeout: 20_000 });
    // otra técnica de sutura sigue sobre piel (el plano no dibuja tendón)
    await page.goto('/app/laboratorio/punto-simple?vista=plano');
    await expect(page.getByTestId('tendon-plano')).toHaveCount(0);
  });
});

test.describe('revisión clínica', () => {
  test('los colgajos de comparación con una figura avisan; los construidos por reglas no', async ({ page }) => {
    await login(page);
    await page.goto('/app/laboratorio/dufourmentel?vista=plano');
    await expect(page.getByTestId('aviso-figura')).toContainText('Figura de referencia');
    await page.goto('/app/laboratorio/limberg?vista=plano');
    await expect(page.getByTestId('consigna')).toBeVisible();
    await expect(page.getByTestId('aviso-figura')).toHaveCount(0);
  });

  test('la W-plastia y Webster 30° son solo de catálogo, con su descripción corregida', async ({ page }) => {
    await login(page);
    for (const id of ['w-plastia', 'webster-30']) {
      await page.goto(`/app/laboratorio/${id}`);
      await expect(page.getByText('Esta técnica no tiene simulador')).toBeVisible();
    }
    await page.goto('/app/tecnicas/w-plastia');
    await expect(page.getByText(/resecan triángulos alternos/)).toBeVisible();
    await page.goto('/app/tecnicas/donati');
    await expect(page.getByText(/nombre con el que se conoce el colchonero vertical/)).toBeVisible();
  });
});
