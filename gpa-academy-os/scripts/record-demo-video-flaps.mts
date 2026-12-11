/**
 * Video "Z-plastia y colgajo de rotación": recorrido interactivo y completo de dos técnicas en el simulador,
 * con marcas colocadas con clic sobre la piel 3D, incisión, transferencia animada, comparación con la referencia,
 * medidas, puntaje y ruta de aprendizaje.
 *
 * Se graba "cuadro a cuadro" con Playwright. Las animaciones del simulador se avanzan con el reloj falso de Playwright
 * (clock.runFor), de modo que salen fluidas aunque el 3D se renderice lento por software.
 *
 * Requisitos: la app corriendo (npm run start:local), ffmpeg y Chromium (PW_CHROMIUM opcional).
 * Uso: npx tsx scripts/record-demo-video-flaps.mts [salida.mp4]    SCENES=titulo,zplastia,... para grabar solo algunas.
 */
import { chromium, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getFlapModel } from '../packages/shared/src/index';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:43123';
const OUT = process.argv[2] ?? 'docs/evidence/video-zplastia-rotacion.mp4';
const W = 1280, H = 720, FPS = 30;
const only = process.env.SCENES?.split(',');
const on = (n: string) => !only || only.includes(n);
const log = (m: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);

// ------------------------------------------------------------ cuadros
const dir = mkdtempSync(join(tmpdir(), 'gpa-video-'));
const frames: { file: string; dur: number }[] = [];
let recording = true;
let page: Page;
let cinema = false;
async function shot(dur: number) {
  if (!recording) return;
  const file = join(dir, `${String(frames.length).padStart(6, '0')}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  frames.push({ file, dur });
}
const hold = async (sec: number) => { await page.waitForTimeout(120); await shot(sec); };
async function cut<T>(fn: () => Promise<T>): Promise<T> { recording = false; try { return await fn(); } finally { recording = true; } }
/** Ejecuta `fn` con el reloj de la página detenido: cada `step()` avanza el tiempo del simulador un cuadro. */
async function paused<T>(fn: (step: (ms: number) => Promise<void>) => Promise<T>): Promise<T> {
  const t = await page.evaluate(() => Date.now());
  for (const lead of [400, 1500, 5000]) { try { await page.clock.pauseAt(t + lead); break; } catch (e) { if (lead === 5000) throw e; } }
  try { return await fn(async (ms) => { await page.clock.runFor(ms); await page.waitForTimeout(70); }); } finally { await page.clock.resume(); }
}
/** Pulsa un botón (con el reloj ya detenido, para que la animación arranque en cero) y graba la animación a `fps` cuadros por segundo. */
async function clickAnimate(sel: string, ms: number, fps = 20) {
  await paused(async (step) => {
    const b = (await page.locator(sel).first().boundingBox())!;
    await clickAt(b.x + b.width / 2, b.y + b.height / 2, 12);
    const n = Math.round((ms / 1000) * fps);
    for (let i = 0; i < n; i++) { await step(1000 / fps); await shot(1 / fps); }
  });
}

// ------------------------------------------------------------ cursor, subtítulos, tarjetas y modo cine
const OVERLAY_JS = String.raw`(function () {
  function init() {
    if (document.getElementById('gpa-cur')) return;
    var css = [
      "#gpa-cur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;display:none;transform:translate(-5px,-3px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.55))}",
      "#gpa-cur.dn svg{transform:scale(.78)}",
      "#gpa-cur.dn:after{content:'';position:absolute;left:-10px;top:-8px;width:34px;height:34px;border-radius:50%;background:rgba(230,197,106,.35);border:2px solid #e6c56a}",
      "#gpa-cap{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483646;pointer-events:none;max-width:80%;text-align:center;padding:10px 20px;border-radius:14px;background:rgba(7,20,38,.9);border:1px solid rgba(0,194,209,.5);color:#fff;font:500 21px 'IBM Plex Sans',sans-serif;display:none;box-shadow:0 8px 30px rgba(0,0,0,.45)}",
      "#gpa-card{position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483645;pointer-events:none;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:60px;background:radial-gradient(circle at 50% 38%,#16406a,#071426 70%);color:#fff;font-family:'Outfit','IBM Plex Sans',sans-serif}",
      "#gpa-card h1{font-size:64px;font-weight:600;letter-spacing:.02em;margin:0} #gpa-card h1 b{color:#00C2D1}",
      "#gpa-card p{font-size:26px;margin:18px 0 0;color:#cfe6ff;max-width:980px;line-height:1.35;font-family:'IBM Plex Sans',sans-serif}",
      "#gpa-card small{margin-top:36px;font-size:17px;color:#e6c56a;max-width:940px;line-height:1.5;font-family:'IBM Plex Sans',sans-serif}",
      /* Modo cine: la escena ocupa toda la pantalla y la barra de acciones queda anclada abajo. */
      ".gpa-cinema aside,.gpa-cinema header.glass,.gpa-cinema [data-gpa-hide]{display:none!important}",
      ".gpa-cinema [data-testid=escenario]{position:fixed!important;left:0;top:0;width:100vw;height:100vh;max-height:none!important;aspect-ratio:auto!important;z-index:40;border-radius:0!important;border:0!important}",
      ".gpa-cinema [data-testid=acciones]{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);width:min(1000px,96vw);z-index:45;background:rgba(7,20,38,.88);backdrop-filter:blur(6px)}",
      ".gpa-cinema [data-testid=medidas]{display:none}"
    ].join('\n');
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var cur = document.createElement('div'); cur.id = 'gpa-cur';
    cur.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l16 9-7 2-3 7z" fill="#fff" stroke="#0B1E3D" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    var cap = document.createElement('div'); cap.id = 'gpa-cap';
    var card = document.createElement('div'); card.id = 'gpa-card';
    document.body.appendChild(cur); document.body.appendChild(cap); document.body.appendChild(card);
    addEventListener('mousemove', function (e) { cur.style.display = 'block'; cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', function () { cur.classList.add('dn'); }, true);
    addEventListener('mouseup', function () { cur.classList.remove('dn'); }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();`;
const setCaption = (t: string) => page.evaluate((x) => { const c = document.getElementById('gpa-cap'); if (c) { c.textContent = x; c.style.display = x ? 'block' : 'none'; } }, t);
const setCard = (html: string) => page.evaluate((x) => { const c = document.getElementById('gpa-card'); const u = document.getElementById('gpa-cur'); if (c) { c.innerHTML = x; c.style.display = x ? 'flex' : 'none'; } if (u && x) u.style.display = 'none'; }, html);
const cap = (t: string) => setCaption(t);
async function setCinema(onOff: boolean) {
  cinema = onOff;
  await page.evaluate((v) => {
    const c = document.querySelector('[data-testid=consigna]');
    const col = c?.closest('.grid > div'); if (col) col.setAttribute('data-gpa-hide', '1');
    document.documentElement.classList.toggle('gpa-cinema', v);
  }, onOff);
  await page.waitForTimeout(1200); // el lienzo cambia de tamaño y se vuelve a dibujar
}

// ------------------------------------------------------------ ratón
let mx = 640, my = 380;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
async function moveTo(x: number, y: number, steps = 16) {
  const s = cinema ? Math.min(steps, 9) : steps, d = cinema ? 1 / 14 : 1 / 30;
  const x0 = mx, y0 = my;
  for (let i = 1; i <= s; i++) { const k = ease(i / s); await page.mouse.move(x0 + (x - x0) * k, y0 + (y - y0) * k); await shot(d); }
  mx = x; my = y;
}
async function clickAt(x: number, y: number, steps = 16) { await moveTo(x, y, steps); await page.mouse.down(); await shot(0.12); await page.mouse.up(); await page.waitForTimeout(120); await shot(0.25); }
async function center(sel: string) { const loc = page.locator(sel).first(); await loc.scrollIntoViewIfNeeded(); const b = (await loc.boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; }
const click = async (sel: string, steps = 16) => { const [x, y] = await center(sel); await clickAt(x, y, steps); };
async function typeInto(sel: string, text: string) { await click(sel, 10); for (let i = 0; i < text.length; i += 3) { await page.keyboard.type(text.slice(i, i + 3)); await shot(0.12); } }
async function scrollBy(total: number, steps = 12, at: [number, number] = [1000, 420]) { await moveTo(at[0], at[1], 8); for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, total / steps); await page.waitForTimeout(50); await shot(1 / 24); } }
/** Giro suave de la cámara 3D arrastrando sobre la escena, con el reloj detenido para que cada paso se dibuje completo. */
async function orbit(dx: number, dy: number, steps: number) {
  const b = (await page.locator('canvas').boundingBox())!;
  await moveTo(b.x + b.width * 0.5, b.y + b.height * 0.62, 10);
  await paused(async (step) => {
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) { await page.mouse.move(mx + (dx * i) / steps, my + (dy * i) / steps); await step(34); await shot(1 / 20); }
    await page.mouse.up();
  });
  mx += dx; my += dy;
}

// ------------------------------------------------------------ proyección de un punto del plano a la pantalla (misma cámara que el Stage)
async function screenOf(id: string, x: number, y: number): Promise<[number, number]> {
  const m = getFlapModel(id)!; const view = m.caseDef(m.defaultParams).view;
  const d = view.half * 3.6;
  const b = (await page.locator('canvas').boundingBox())!;
  const target = [view.cx, 0, -view.cy], eye = [view.cx, d * 0.82, -view.cy + d * 0.62];
  const sub = (a: number[], c: number[]) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const norm = (a: number[]) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a: number[], c: number[]) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const dot = (a: number[], c: number[]) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const zc = norm(sub(eye, target)), xc = norm(cross([0, 1, 0], zc)), yc = cross(zc, xc);
  const p = sub([x, 0.3, -y], eye);
  const vx = dot(p, xc), vy = dot(p, yc), vz = dot(p, zc);
  const f = 1 / Math.tan((34 * Math.PI) / 360), aspect = b.width / b.height;
  const nx = (vx * f) / aspect / -vz, ny = (vy * f) / -vz;
  return [b.x + (nx * 0.5 + 0.5) * b.width, b.y + (1 - (ny * 0.5 + 0.5)) * b.height];
}

// ------------------------------------------------------------ escenas
const TITLE = '<h1>Z-plastia y <b>colgajo de rotación</b></h1><p>Dos técnicas completas, paso a paso, en el simulador GPA ACADEMY OS</p><small>GPA Surgical Interactive · GPA Academy · Santo Domingo, República Dominicana</small>';
const OUTRO = '<h1>GPA ACADEMY <b>OS</b></h1><p>Diseña, marca, corta y transpone: practica cada colgajo con retroalimentación inmediata.</p><small>Simulación educativa sobre una figura de práctica, con movimiento rígido y sin perfusión ni grosor de tejido. No sustituye la formación quirúrgica ni constituye una recomendación clínica. Contenido pendiente de revisión por experto.</small>';
const factor = (deg: number) => Math.sqrt(5 - 4 * Math.cos((deg * Math.PI) / 180)).toFixed(2).replace('.', ',');

async function openLab(id: string, view = 'plano') {
  await cut(async () => { await page.goto(`${BASE}/app/laboratorio/${id}?modo=guiado&vista=${view}`); await page.getByTestId('btn-revisar').waitFor(); await page.waitForTimeout(700); cinema = false; });
}
async function to3D() {
  await click('[data-testid=vista-3d]');
  await cut(async () => { await page.getByTestId('calidad-3d').selectOption('balanced'); await page.waitForTimeout(7000); });
  await setCinema(true);
}
/** Coloca con clic, sobre la piel 3D, las marcas de la figura de referencia. */
async function placeMarks(id: string, captions: string[]) {
  const m = getFlapModel(id)!; const marks = m.referenceMarks(m.defaultParams);
  for (let i = 0; i < marks.length; i++) {
    await cap(captions[i] ?? `Marca ${i + 1}`);
    const [sx, sy] = await screenOf(id, marks[i].x, marks[i].y);
    await clickAt(sx, sy, 14); await hold(0.5);
  }
}
async function playTechnique(id: string, texts: { incision: string; transfer: string; end: string }) {
  await cap('Confirmar el diseño'); await click('[data-testid=btn-confirmar]'); await hold(0.5);
  await cap(texts.incision); await clickAnimate('[data-testid=btn-incision]', 2600); await hold(1);
  await cap(texts.transfer); await clickAnimate('[data-testid=btn-transferir]', 3500); await hold(2.6);
  await cap(texts.end); await orbit(-90, 22, 26); await hold(1.6);
  await cap('Comparar con la referencia: en dorado, el diseño correcto'); await click('[data-testid=btn-comparar]'); await hold(2.8);
  await click('[data-testid=btn-comparar]'); await hold(0.4);
}
async function closeAndSave(label: string) {
  await cap(''); await setCinema(false);
  await cap('Cada control se mide y se compara con la figura'); await hold(2.4);
  await cap(label); await click('[data-testid=btn-guardar]'); await page.getByTestId('resultado').waitFor({ timeout: 30000 });
  await page.waitForTimeout(600);
  await scrollBy(560, 12, [1000, 420]); await hold(3.2);
  await scrollBy(-560, 8, [1000, 420]);
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript({ content: OVERLAY_JS });
  page = await ctx.newPage();
  await page.clock.install();
  const email = `demo${Date.now() % 100000}@gpa.example`;
  // Cuenta nueva (sin grabar): el avance de la ruta empieza en cero.
  await cut(async () => {
    await page.goto(`${BASE}/registro`);
    await page.getByLabel('Nombre completo').fill('Dra. Demostración');
    await page.getByLabel('Correo').fill(email);
    await page.getByLabel('Contraseña').fill('ClaveSegura-2026');
    await page.getByRole('button', { name: 'Crear cuenta' }).click(); await page.waitForURL('**/app'); await page.waitForTimeout(1200);
  });

  if (on('titulo')) { log('escena titulo'); await setCard(TITLE); await hold(5); await setCard(''); }

  if (on('zplastia')) {
    log(`escena zplastia (${frames.length} cuadros)`);
    await cut(async () => { await page.goto(`${BASE}/app/tecnicas/z-plastia`); await page.waitForTimeout(900); });
    await cap('Z-plastia: dos triángulos se intercambian para alargar y reorientar una cicatriz'); await hold(3.2);
    await scrollBy(300, 10); await cap('La ficha explica los pasos, los límites de la simulación y las referencias'); await hold(3.2);
    await scrollBy(-300, 8);
    await openLab('z-plastia');
    await cap('Laboratorio, modo guiado: el eje es la cicatriz; las ramas son iguales al eje, paralelas y en lados opuestos'); await hold(3.4);
    await click('[data-testid=btn-revisar]'); await hold(0.6);
    await cap('El ángulo del caso decide cuánto se alarga la cicatriz');
    for (const a of [30, 45, 60]) { await cap(`${a}°: factor de alargamiento teórico ×${factor(a)}`); await click(`button:text-is("${a}°")`); await hold(1.7); }
    await to3D(); await hold(1.2);
    await placeMarks('z-plastia', ['Marca la punta de la rama 1', 'Marca la punta de la rama 2']);
    await playTechnique('z-plastia', {
      incision: 'Se trazan las incisiones: el eje y las dos ramas forman la Z',
      transfer: 'Se transponen los dos triángulos: cada uno ocupa el lecho del otro',
      end: 'La cicatriz queda más larga y con otra dirección; el borde final se dibuja con la línea de sutura',
    });
    await closeAndSave('Guardar el intento: el servidor calcula el puntaje');
  }

  if (on('rotacion')) {
    log(`escena rotacion (${frames.length} cuadros)`);
    await openLab('rotacion');
    await cap('Colgajo de rotación: un colgajo de borde curvo gira alrededor de un pivote para cubrir el defecto'); await hold(3.6);
    await click('[data-testid=btn-revisar]'); await hold(0.6);
    await cap('El defecto es un triángulo con ángulo recto; el pivote va en ese ángulo'); await hold(2.8);
    await to3D(); await hold(1.2);
    await placeMarks('rotacion', ['Marca el pivote, en el ángulo recto del defecto', 'Marca el extremo del arco (radio 16 mm, giro de 90°)']);
    await playTechnique('rotacion', {
      incision: 'Se traza el arco de la incisión, de radio constante',
      transfer: 'El colgajo gira 90° alrededor del pivote; el arco dorado marca el recorrido y la etiqueta, el ángulo',
      end: 'El colgajo cubre el defecto; el lecho donante queda expuesto en rojo',
    });
    await closeAndSave('Guardar el intento');
  }

  if (on('ruta')) {
    log(`escena ruta (${frames.length} cuadros)`);
    await cut(async () => { await page.goto(`${BASE}/app/ruta`); await page.getByTestId('ruta-dominadas').waitFor(); await page.waitForTimeout(900); cinema = false; });
    await cap('Tu avance queda en la ruta de aprendizaje: la Z-plastia ya tiene el modo guiado superado (G)'); await hold(3.6);
    await scrollBy(300, 10); await hold(2.4);
    await click('button[aria-expanded]:has-text("Rotación, transposición")'); await scrollBy(420, 12); await cap('Y el colgajo de rotación, en el nivel 6'); await hold(3.4);
  }

  if (on('cierre')) { log(`escena cierre (${frames.length} cuadros)`); await cap(''); await setCard(OUTRO); await hold(7); await setCard(''); }
  await browser.close();
}

await main().catch(async (e) => { if (process.env.FAIL_SHOT) await page.screenshot({ path: process.env.FAIL_SHOT }).catch(() => {}); throw e; });
log(`${frames.length} cuadros`);
const list = frames.map((f) => `file '${f.file}'\nduration ${Math.max(f.dur, 1 / 60).toFixed(4)}`).join('\n') + `\nfile '${frames[frames.length - 1].file}'\n`;
writeFileSync(join(dir, 'lista.txt'), list);
mkdirSync(join(OUT, '..'), { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'lista.txt'), '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
  '-vf', `fps=${FPS},format=yuv420p`, '-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-c:a', 'aac', '-b:a', '64k', '-shortest', '-movflags', '+faststart', OUT]);
log(`Video listo: ${OUT} (${frames.reduce((s, f) => s + f.dur, 0).toFixed(1)} s)`);
rmSync(dir, { recursive: true, force: true });
