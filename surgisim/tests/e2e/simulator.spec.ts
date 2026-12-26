import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const url = (mode: string) => `/simulador/practica-de-gestos?modo=${mode}`;
/** The panel may reflow while an answer arrives, so press the label until it takes. */
const tool = (page: Page, name: string) =>
  expect(async () => {
    const radio = page.getByRole('radio', { name, exact: true });
    await page.locator('label').filter({ has: radio }).click({ timeout: 2000 });
    await expect(radio).toBeChecked({ timeout: 500 });
  }).toPass({ timeout: 15_000 });
const answer = async (page: Page, option: RegExp) => {
  await page.getByRole('radio', { name: option }).check();
  await page.getByRole('button', { name: 'Responder' }).click();
};
/** Centre of an element once the scene has settled (it moves when the canvas resizes). */
const center = async (page: Page, selector: string) => {
  let last = '';
  let at = { x: 0, y: 0 };
  await expect(async () => {
    const box = (await page.locator(selector).boundingBox())!;
    at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const previous = last;
    last = `${Math.round(at.x)},${Math.round(at.y)}`;
    expect(at.x).toBeGreaterThan(0);
    expect(last).toBe(previous);
  }).toPass({ intervals: [150], timeout: 10_000 });
  return at;
};

async function dragToPort(page: Page, instrument: string, port: string) {
  const to = await center(page, `[data-port="${port}"]`);
  const from = (await page.getByRole('button', { name: instrument }).boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

/** Pulls the handle in a direction, watching where it goes like a person would. */
async function trace(page: Page, guide: string, dx: number, dy: number, until = 100) {
  const selector = `[data-guide="${guide}"]`;
  const start = await center(page, selector);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let i = 0; i < 60; i++) {
    const now = await page.evaluate((s) => {
      const handle = document.querySelector(s);
      const box = handle?.getBoundingClientRect();
      return box && { x: box.x + box.width / 2, y: box.y + box.height / 2, done: Number(handle!.ariaValueNow) };
    }, selector);
    if (!now || now.done >= until) break;
    await page.mouse.move(now.x + dx, now.y + dy, { steps: 2 });
  }
  await page.mouse.up();
  if (until === 100) await expect(page.locator(selector)).toBeHidden();
}

async function keyTrace(page: Page, name: string) {
  const handle = page.getByRole('slider', { name });
  await handle.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await expect(handle).toBeHidden();
}

async function placeInstruments(page: Page) {
  await page.getByRole('button', { name: 'Continuar' }).click();
  await tool(page, 'Instrumentos');
  for (const [instrument, port] of [['Óptica de 30°', 'Puerto umbilical'], ['Pinza de agarre', 'Puerto subcostal axilar anterior']]) {
    await page.getByRole('button', { name: instrument }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: port }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Correcto.')).toBeVisible();
    await expect(page.getByRole('button', { name: instrument })).toHaveAttribute('aria-pressed', 'false');
  }
  await answer(page, /queda en pausa/);
  await expect(page.getByRole('heading', { name: 'Disección, clips y corte' })).toBeVisible();
}

test('guided run with the mouse, start to finish', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url('guiado'));
  await page.getByRole('button', { name: 'Continuar' }).click();
  await tool(page, 'Instrumentos');
  await dragToPort(page, 'Óptica de 30°', 'port-umbilical');
  await expect(page.getByText(/Ahora lleva la pinza/)).toBeVisible();
  await dragToPort(page, 'Pinza de agarre', 'port-axillary');
  await answer(page, /queda en pausa/);

  await tool(page, 'Disecar y cortar');
  const handle = page.locator('[data-guide="peritoneum-line"]');
  await trace(page, 'peritoneum-line', 0, -10, 40);
  const paused = Number(await handle.getAttribute('aria-valuenow'));
  expect(paused).toBeGreaterThanOrEqual(40);
  await page.getByRole('button', { name: 'Deshacer tramo' }).click();
  await expect(handle).toHaveAttribute('aria-valuenow', '0');
  await trace(page, 'peritoneum-line', 0, -10);

  await tool(page, 'Clips');
  for (const n of [1, 2, 3]) {
    await page.getByRole('button', { name: `Colocar clip: Conducto cístico, punto ${n}` }).click();
    await expect(page.getByRole('button', { name: `Colocar clip: Conducto cístico, punto ${n}` })).toBeHidden();
  }
  await answer(page, /Detiene el caso/);
  await tool(page, 'Disecar y cortar');
  await trace(page, 'cystic-duct-line', 0, 10);

  await expect(page.getByRole('heading', { name: 'Sutura' })).toBeVisible();
  await tool(page, 'Suturar');
  await trace(page, 'umbilical-line', 10, 0);
  await answer(page, /No se mide/);
  await expect(page.getByRole('heading', { name: 'Caso completado' })).toBeFocused();
  expect(errors).toEqual([]);
});

test('evaluation by keyboard gives no hints and counts slips @mobile', async ({ page }) => {
  await page.goto(url('evaluacion'));
  await expect(page.getByText(/Tiempo 0:0\d de 8:00/)).toBeVisible();
  await placeInstruments(page);
  await expect(page.getByRole('heading', { name: 'Siguiente paso' })).toBeHidden();
  await expect(page.locator('[data-hint="true"]')).toHaveCount(0);

  await tool(page, 'Disecar y cortar');
  await keyTrace(page, 'Cortar: Peritoneo del triángulo');
  await tool(page, 'Clips');
  const clip = (n: number) => page.getByRole('button', { name: `Colocar clip: Conducto cístico, punto ${n}` });
  await clip(3).press('Enter');
  await expect(page.getByText(/no es el siguiente paso/)).toBeVisible();
  for (const n of [1, 2, 3]) {
    await clip(n).press('Enter');
    await expect(clip(n)).toBeHidden();
  }
  await answer(page, /Detiene el caso/);
  await tool(page, 'Disecar y cortar');
  await keyTrace(page, 'Cortar: Conducto cístico');
  await tool(page, 'Suturar');
  await keyTrace(page, 'Suturar: Herida umbilical');
  await answer(page, /Cuenta como cero/);
  await expect(page.getByRole('heading', { name: 'Caso completado' })).toBeVisible();
  await expect(page.getByRole('definition')).toHaveText(['1', '1']);

  await page.getByRole('link', { name: 'Ver reporte' }).click();
  await expect(page.getByRole('heading', { name: 'Resultado' })).toBeVisible();
  await expect(page.getByText('Fuera de orden: Colocar clip: Conducto cístico, punto 3')).toBeVisible();
  await expect(page.getByText(/^Respondiste: Cuenta como cero/)).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  const pdf = await page.request.get(`${page.url()}/pdf`);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  await page.getByRole('link', { name: 'Mis intentos' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
});

test('reloading goes on with the same attempt, and only its owner can', async ({ page, browser }) => {
  await page.goto(url('evaluacion'));
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('Correcto.')).toBeVisible();
  await expect(page).toHaveURL(/intento=/);
  await page.reload();
  await expect(page.getByText('Elige la herramienta y realiza el siguiente paso.')).toBeVisible();
  await page.goto('/intentos');
  await expect(page.getByText('Sin terminar')).toHaveCount(1);
  await page.getByRole('link', { name: /Continuar/ }).click();
  await expect(page.getByText('Elige la herramienta y realiza el siguiente paso.')).toBeVisible();

  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(page.url());
  await expect(stranger.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await stranger.context().close();
});

test('an action made while the server answers is not lost, and a double press counts once', async ({ page }) => {
  await page.goto(url('evaluacion'));
  await tool(page, 'Instrumentos');
  await page.route('**/actions', async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  const put = async (instrument: string, port: string) => {
    await page.getByRole('button', { name: instrument }).press('Enter');
    await page.getByRole('button', { name: port }).press('Enter');
  };
  await page.getByRole('button', { name: 'Continuar' }).click();
  await put('Óptica de 30°', 'Puerto umbilical');
  await expect(page.getByRole('button', { name: 'Óptica de 30°' })).toHaveAttribute('aria-pressed', 'false');

  const sent: string[] = [];
  page.on('request', (r) => r.url().endsWith('/actions') && sent.push(r.postData()!));
  await put('Tijera', 'Puerto umbilical');
  await page.getByRole('button', { name: 'Puerto umbilical' }).press('Enter');
  await expect(page.getByText(/no es el siguiente paso/)).toBeVisible();
  await page.waitForTimeout(500);
  expect(sent).toHaveLength(1);
});

test('cutting the bile duct stops the case', async ({ page }) => {
  await page.goto(url('evaluacion'));
  await placeInstruments(page);
  await tool(page, 'Disecar y cortar');
  await keyTrace(page, 'Cortar: Vía biliar principal');
  await expect(page.getByRole('heading', { name: 'Error crítico: caso detenido' })).toBeVisible();
  await expect(page.getByText('Seccionaste la vía biliar principal.')).toBeVisible();
  await page.getByRole('button', { name: 'Repetir caso' }).click();
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
});

test('evaluation responses do not leak the next step', async ({ request }) => {
  const start = await request.post('/api/attempts', { data: { procedureId: 'practica-de-gestos', mode: 'evaluation' } });
  const { attemptId } = await start.json();
  const step = await request.post(`/api/attempts/${attemptId}/actions`, {
    data: { seq: 0, action: { type: 'acknowledge', stepId: 'bienvenida' } },
  });
  for (const text of [await start.text(), await step.text(), await (await request.get(url('evaluacion'))).text()]) {
    for (const secret of ['port-umbilical', 'cystic-duct-clip', '"correct":', 'rationale', 'sets', 'corte-sin-clips']) expect(text).not.toContain(secret);
  }
  const bad = await request.post(`/api/attempts/${attemptId}/actions`, { data: { seq: 1, action: { type: 'cut' } } });
  expect(bad.status()).toBe(400);
});

test('anatomy layers and 30° scope @mobile', async ({ page }) => {
  await page.goto(url('anatomia'));
  await page.getByRole('checkbox', { name: 'Peritoneo' }).uncheck();
  await page.getByRole('button', { name: 'Arteria cística' }).click();
  await expect(page.getByText(/Suele nacer de la arteria hepática derecha/)).toBeVisible();
  await page.getByRole('button', { name: 'Vista de 30°' }).click();
  await page.getByRole('slider', { name: /Rotar óptica/ }).fill('45');
  await expect(page.getByText('45°')).toBeVisible();
});

// The other tests run on the light graphics: there is no GPU here.
test('detailed graphics render, and the choice is remembered', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url('anatomia'));
  const detail = page.getByRole('checkbox', { name: 'Gráficos detallados' });
  await expect(detail).not.toBeChecked();
  await detail.check();
  await page.getByRole('checkbox', { name: 'Mostrar nombres' }).check();
  await page.reload();
  await expect(detail).toBeChecked();
  await page.getByRole('checkbox', { name: 'Mostrar nombres' }).check();
  await expect(page.locator('.pin').getByText('Arteria cística')).toBeInViewport({ timeout: 20_000 });
  expect(errors).toEqual([]);
});

test('names are not offered in evaluation', async ({ page }) => {
  await page.goto(url('evaluacion'));
  await expect(page.getByRole('checkbox', { name: 'Gráficos detallados' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Mostrar nombres' })).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`accessibility, ${scheme} @mobile`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const check = async () => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
    };
    await page.goto('/');
    await check();
    await page.goto(url('guiado'));
    await page.getByRole('button', { name: 'Continuar' }).click();
    await tool(page, 'Instrumentos');
    await expect(page.locator('[data-port]')).toHaveCount(4);
    await check();
    const { scrollWidth, clientWidth } = await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      return { scrollWidth, clientWidth };
    });
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    await page.goto(url('anatomia'));
    await page.getByRole('button', { name: 'Hígado' }).click();
    await check();
  });
}
