// Genera las capturas (escritorio y móvil) y un video corto del recorrido en docs/evidence/.
// Requiere la app corriendo (npm run start:local). PW_CHROMIUM opcional para usar un Chromium ya instalado.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:43123';
const OUT = new URL('../docs/evidence/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const launch = { executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };

const centers = (page, sel) => page.locator(sel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
async function login(page) {
  await page.goto(`${BASE}/entrar`);
  await page.getByLabel('Correo').fill('estudiante@gpa.example');
  await page.getByLabel('Contraseña').fill('GpaDemo-2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL('**/app');
}

async function flapScene(page, mobile) {
  await page.goto(`${BASE}/app/laboratorio/limberg`);
  await page.getByTestId('vista-plano').click();
  await page.getByTestId('btn-revisar').click();
  await page.evaluate(() => window.scrollTo(0, 0));
  const refs = await centers(page, '[data-testid=marca-ref]');
  for (const [x, y] of refs) await page.mouse.click(x, y);
  await page.getByTestId('btn-confirmar').click();
  await page.getByTestId('vista-3d').click();
  await page.waitForTimeout(3000);
  await page.getByTestId('btn-transferir').click();
  await page.waitForTimeout(2200);
  await page.waitForTimeout(2500);
}

async function sutureScene(page) {
  await page.goto(`${BASE}/app/laboratorio/punto-simple`);
  await page.getByTestId('vista-plano').click();
  await page.getByTestId('slider-angulo').fill('90');
  await page.getByTestId('slider-profundidad').fill('3');
  await page.getByTestId('btn-revisar').click();
  await page.getByTestId('btn-comparar').click();
  await page.evaluate(() => window.scrollTo(0, 0));
  const pts = await centers(page, '[data-testid=comparar-ref] circle');
  for (const [x, y] of pts) await page.mouse.click(x, y);
  await page.getByTestId('btn-comparar').click();
  await page.getByTestId('btn-confirmar').click();
  await page.getByTestId('slider-acercar').fill('3');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByTestId('vista-3d').click();
  await page.waitForTimeout(3500);
}

// Ruta de aprendizaje con un estudiante nuevo que domina la primera técnica (el nudo) en evaluación.
async function rutaShots(page, tag) {
  const email = `evidencia.${Date.now()}@gpa.example`;
  await page.goto(`${BASE}/registro`);
  await page.getByLabel('Nombre completo').fill('Residente de demostración');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill('ClaveSegura-2026');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL('**/app');
  await page.goto(`${BASE}/app/laboratorio/nudo?modo=evaluacion`);
  await page.getByTestId('vista-plano').click();
  await page.getByTestId('btn-revisar').click();
  await page.getByTestId('vuelta-doble-1').click();
  await page.getByTestId('vuelta-simple-2').click();
  await page.getByTestId('btn-confirmar').click();
  await page.getByTestId('btn-aguja').click();
  await page.getByTestId('btn-guardar').click();
  await page.getByTestId('ruta-tras-guardar').waitFor();
  await page.goto(`${BASE}/app/ruta`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}${tag}-6-ruta-de-aprendizaje.png` });
}

async function run(tag, ctxOpts) {
  const browser = await chromium.launch(launch);
  const ctx = await browser.newContext({ ...ctxOpts, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await login(page);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}${tag}-1-panel.png` });
  await page.goto(`${BASE}/app/tecnicas`); await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}${tag}-2-biblioteca.png` });
  await flapScene(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}${tag}-3-colgajo-limberg-3d.png` });
  await sutureScene(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}${tag}-4-sutura-punto-simple-3d.png` });
  await page.goto(`${BASE}/app/tecnicas/diep`); await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}${tag}-5-ficha-catalogo.png` });
  await page.getByRole('button', { name: /Cerrar sesión|Menú/ }).first().click().catch(() => {});
  await ctx.clearCookies();
  await rutaShots(page, tag);
  await browser.close();
}

// El grabador de video de Playwright no produce cuadros con el Chromium preinstalado de este entorno,
// así que el video se arma con capturas periódicas (unos 4 cuadros por segundo) codificadas con ffmpeg.
async function video() {
  const frames = mkdtempSync(join(tmpdir(), 'gpa-frames-'));
  const browser = await chromium.launch(launch);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  let n = 0, running = true;
  const t0 = Date.now();
  const grabber = (async () => {
    while (running) {
      try { await page.screenshot({ path: join(frames, `${String(n++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 70 }); } catch { /* la página cambia de ruta */ }
      await new Promise((r) => setTimeout(r, 120));
    }
  })();
  await login(page);
  await page.waitForTimeout(1200);
  await page.goto(`${BASE}/app/tecnicas`); await page.waitForTimeout(1200);
  await page.getByLabel('Buscar').first().fill('limberg'); await page.waitForTimeout(1000);
  await flapScene(page);
  await page.getByTestId('btn-guardar').click();
  await page.getByTestId('resultado').scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);
  await sutureScene(page);
  await page.getByTestId('vuelta-simple-1').click();
  await page.getByTestId('vuelta-simple-2').click();
  await page.getByTestId('btn-aguja').click();
  await page.waitForTimeout(4000);
  running = false; await grabber; await browser.close();
  const fps = Math.max(1, n / ((Date.now() - t0) / 1000)).toFixed(2); // reproduce a velocidad real
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', fps, '-i', join(frames, '%05d.jpg'), '-c:v', 'libvpx', '-b:v', '1M', '-pix_fmt', 'yuv420p', `${OUT}recorrido.webm`]);
  rmSync(frames, { recursive: true, force: true });
}

if (!process.env.VIDEO_ONLY) {
  await run('escritorio', { viewport: { width: 1440, height: 900 } });
  await run('movil', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
}
if (!process.env.NO_VIDEO) await video();
console.log('Evidencia en', OUT);
