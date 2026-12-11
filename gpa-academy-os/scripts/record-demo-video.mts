/**
 * Video de presentación de la plataforma, grabado "cuadro a cuadro" (stop-motion) con Playwright:
 * cada acción de la interfaz se captura y se le asigna una duración, de modo que el video sale fluido
 * aunque el 3D se renderice lento (por software). Se superponen un cursor y subtítulos en la página.
 *
 * Requisitos: la app corriendo (npm run start:local), ffmpeg, y Chromium (PW_CHROMIUM opcional).
 * Uso: npx tsx scripts/record-demo-video.mts [salida.mp4]      SCENES=titulo,nudo,... para grabar solo algunas.
 */
import { chromium, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SUTURE_SPECS, referenceSubmission } from '../packages/shared/src/index';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:43123';
const OUT = process.argv[2] ?? 'docs/evidence/video-presentacion.mp4';
const W = 1280, H = 720, FPS = 30;
const only = process.env.SCENES?.split(',');
const log = (m: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);

// ---------------------------------------------------------------- cuadros
const dir = mkdtempSync(join(tmpdir(), 'gpa-video-'));
const frames: { file: string; dur: number }[] = [];
let recording = true;
let page: Page;
async function shot(dur: number) {
  if (!recording) return;
  const file = join(dir, `${String(frames.length).padStart(6, '0')}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  frames.push({ file, dur });
}
const hold = async (sec: number) => { await page.waitForTimeout(80); await shot(sec); };
/** Ejecuta algo lento (carga del 3D) sin grabar: en el video queda como un corte. */
async function cut<T>(fn: () => Promise<T>): Promise<T> { recording = false; try { return await fn(); } finally { recording = true; } }
/** Graba en tiempo real (cuadro tras cuadro) una animación que corre sola; `scale` ralentiza o acelera su reproducción. */
async function live(maxRealSec: number, scale: number, until?: () => Promise<boolean>) {
  const t0 = Date.now(); let last = t0;
  while (Date.now() - t0 < maxRealSec * 1000) {
    await shot(0); const now = Date.now();
    if (frames.length) frames[frames.length - 1].dur = Math.max(1 / 60, ((now - last) / 1000) * scale); last = now;
    if (until && (await until())) break;
  }
}

// ---------------------------------------------------------------- cursor, subtítulos y tarjetas
// Se inyecta como texto (no como función) para que el transpilador no le añada ayudantes que no existen en la página.
const OVERLAY_JS = String.raw`(function () {
  function init() {
    if (document.getElementById('gpa-cur')) return;
    var css = [
      "#gpa-cur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;display:none;transform:translate(-5px,-3px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.55))}",
      "#gpa-cur.dn svg{transform:scale(.78)}",
      "#gpa-cur.dn:after{content:'';position:absolute;left:-10px;top:-8px;width:34px;height:34px;border-radius:50%;background:rgba(230,197,106,.35);border:2px solid #e6c56a}",
      "#gpa-cap{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483646;pointer-events:none;max-width:78%;text-align:center;padding:10px 20px;border-radius:14px;background:rgba(7,20,38,.9);border:1px solid rgba(0,194,209,.5);color:#fff;font:500 21px 'IBM Plex Sans',sans-serif;display:none;box-shadow:0 8px 30px rgba(0,0,0,.45)}",
      "#gpa-card{position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483645;pointer-events:none;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:60px;background:radial-gradient(circle at 50% 38%,#16406a,#071426 70%);color:#fff;font-family:'Outfit','IBM Plex Sans',sans-serif}",
      "#gpa-card h1{font-size:68px;font-weight:600;letter-spacing:.02em;margin:0} #gpa-card h1 b{color:#00C2D1}",
      "#gpa-card p{font-size:26px;margin:18px 0 0;color:#cfe6ff;max-width:980px;line-height:1.35;font-family:'IBM Plex Sans',sans-serif}",
      "#gpa-card small{margin-top:36px;font-size:17px;color:#e6c56a;max-width:940px;line-height:1.5;font-family:'IBM Plex Sans',sans-serif}"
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
const cap = async (t: string, sec = 0) => { await setCaption(t); if (sec) await hold(sec); };

// ---------------------------------------------------------------- ratón
let mx = 640, my = 380;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
async function moveTo(x: number, y: number, steps = 16) {
  const x0 = mx, y0 = my;
  for (let i = 1; i <= steps; i++) { const k = ease(i / steps); await page.mouse.move(x0 + (x - x0) * k, y0 + (y - y0) * k); await shot(1 / 30); }
  mx = x; my = y;
}
async function clickAt(x: number, y: number, steps = 16) { await moveTo(x, y, steps); await page.mouse.down(); await shot(0.1); await page.mouse.up(); await page.waitForTimeout(70); await shot(0.22); }
async function center(sel: string) {
  const loc = page.locator(sel).first(); await loc.scrollIntoViewIfNeeded();
  const b = (await loc.boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const;
}
const click = async (sel: string, steps = 16) => { const [x, y] = await center(sel); await clickAt(x, y, steps); };
async function typeInto(sel: string, text: string) {
  await click(sel, 10);
  for (let i = 0; i < text.length; i += 3) { await page.keyboard.type(text.slice(i, i + 3)); await shot(0.12); }
}
async function scrollBy(total: number, steps = 12, at: [number, number] = [1000, 420]) {
  await moveTo(at[0], at[1], 8);
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, total / steps); await page.waitForTimeout(40); await shot(1 / 24); }
}
/** Posición en pantalla de un punto del plano (coordenadas de la figura, y hacia arriba). */
const planPt = (x: number, y: number) => page.evaluate(([px, py]) => { const svg = document.querySelector('[data-testid=plano]') as SVGSVGElement; const p = new DOMPoint(px, -py).matrixTransform(svg.getScreenCTM()!); return [p.x, p.y] as [number, number]; }, [x, y]);
async function dragRange(sel: string, target: number, max: number, steps = 24) {
  const loc = page.locator(sel).first(); await loc.scrollIntoViewIfNeeded(); const b = (await loc.boundingBox())!;
  const cur = Number(await loc.inputValue());
  const xAt = (v: number) => b.x + 10 + (v / max) * (b.width - 20);
  await moveTo(xAt(cur), b.y + b.height / 2, 10);
  await page.mouse.down(); await shot(0.1);
  const x0 = xAt(cur), x1 = xAt(target);
  for (let i = 1; i <= steps; i++) { const x = x0 + ((x1 - x0) * i) / steps; await page.mouse.move(x, b.y + b.height / 2); mx = x; await page.waitForTimeout(60); await shot(1 / 20); }
  await page.mouse.up();
  await loc.fill(String(target)); await page.waitForTimeout(80); await shot(0.3);
}
/** Acerca (o aleja) la cámara 3D con la rueda, en pasos suaves. */
async function zoom(notches: number, dir: 1 | -1 = -1) {
  const b = (await page.locator('canvas').boundingBox())!;
  await moveTo(b.x + b.width / 2, b.y + b.height / 2, 8);
  for (let i = 0; i < notches; i++) { await page.mouse.wheel(0, dir * 110); await page.waitForTimeout(60); await shot(1 / 12); }
}
/** Giro suave de la cámara 3D arrastrando sobre la escena. */
async function orbit(dx: number, dy: number, steps: number) {
  const b = (await page.locator('canvas').boundingBox())!;
  await moveTo(b.x + b.width * 0.5, b.y + b.height * 0.72, 10);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) { await page.mouse.move(mx + (dx * i) / steps, my + (dy * i) / steps); await page.waitForTimeout(30); await shot(1 / 24); }
  mx += dx; my += dy; await page.mouse.up();
}

// ---------------------------------------------------------------- escenas
const on = (n: string) => !only || only.includes(n);
const TITLE = '<h1>GPA ACADEMY <b>OS</b></h1><p>Simulador quirúrgico interactivo: colgajos, suturas y ruta de aprendizaje</p><small>GPA Surgical Interactive · GPA Academy · Santo Domingo, República Dominicana</small>';
const OUTRO = '<h1>GPA ACADEMY <b>OS</b></h1><p>Practica cada técnica paso a paso, con retroalimentación inmediata.</p><small>Simulación educativa sobre una figura de práctica: no sustituye la formación quirúrgica ni constituye una recomendación clínica. Contenido pendiente de revisión por experto.</small>';

async function openLab(id: string, mode = 'guiado', view = 'plano') {
  await cut(async () => { await page.goto(`${BASE}/app/laboratorio/${id}?modo=${mode}&vista=${view}`); await page.getByTestId('btn-revisar').waitFor(); await page.waitForTimeout(600); });
}
async function placePasses(id: string, perPass?: (i: number) => Promise<void>) {
  const spec = SUTURE_SPECS[id]; const ref = referenceSubmission(spec);
  for (let i = 0; i < ref.passes.length; i++) {
    if (perPass) await perPass(i);
    const [ex, ey] = await planPt(ref.passes[i].entry.x, ref.passes[i].entry.y);
    await cap(`Pasada ${i + 1} de ${ref.passes.length}: marca la entrada`, 0);
    await clickAt(ex, ey, 18);
    const [sx, sy] = await planPt(ref.passes[i].exit.x, ref.passes[i].exit.y);
    await cap(`Pasada ${i + 1} de ${ref.passes.length}: marca la salida`, 0);
    await clickAt(sx, sy, 18); await hold(0.35);
  }
  return ref;
}
const knotButtons = (kind: string, dir: number) => `[data-testid=vuelta-${kind}-${dir === 1 ? 1 : 2}]`;

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript({ content: OVERLAY_JS });
  page = await ctx.newPage();
  const email = `demo${Date.now() % 100000}@gpa.example`;

  if (on('titulo')) {
    log('escena titulo (' + frames.length + ' cuadros)');
    await page.goto(`${BASE}/entrar`); await page.waitForTimeout(800);
    await setCard(TITLE); await hold(4.5); await setCard('');
  }

  if (on('acceso')) {
    log('escena acceso (' + frames.length + ' cuadros)');
    await cap('Acceso para estudiantes, instructores y administración', 0); await hold(2.2);
    await click('a[href="/registro"]'); await page.waitForURL('**/registro'); await page.waitForTimeout(400);
    await cap('Los estudiantes crean su cuenta en un minuto', 0);
    await typeInto('input[autocomplete=name]', 'Dra. Demostración');
    await typeInto('input[type=email]', email);
    await typeInto('input[type=password]', 'ClaveSegura-2026');
    await hold(0.5); await click('button[type=submit]'); await page.waitForURL('**/app'); await page.waitForTimeout(1200);
    await cap('Panel: minutos, intentos, puntajes y habilidades por reforzar', 0); await hold(3.4);
  }

  if (on('ruta')) {
    log('escena ruta (' + frames.length + ' cuadros)');
    await cap('', 0); await click('nav a[href="/app/ruta"]'); await page.waitForTimeout(700);
    await cap('Ruta de aprendizaje: 53 técnicas, de lo más básico a lo más complejo', 0); await hold(3.4);
    await scrollBy(420, 10, [1000, 420]); await cap('Cada técnica se domina en tres escalones: guiado, práctica y evaluación', 0); await hold(3);
    await scrollBy(-420, 8, [1000, 420]);
  }

  if (on('biblioteca')) {
    log('escena biblioteca (' + frames.length + ' cuadros)');
    await cap('', 0); await click('nav a[href="/app/tecnicas"]'); await page.waitForTimeout(900);
    await cap('Biblioteca de 74 técnicas con búsqueda y filtros', 0); await hold(2.4);
    await typeInto('input[placeholder^="Buscar"]', 'sutura'); await hold(1.2);
    await cap('Cada ficha explica la técnica y sus límites; todo el contenido está pendiente de revisión por experto', 0); await hold(3);
  }

  if (on('nudo')) {
    log('escena nudo (' + frames.length + ' cuadros)');
    await openLab('nudo');
    await cap('Laboratorio: el modo guiado muestra la pista de cada paso', 0); await hold(2.6);
    await cap('Nudo del cirujano: una vuelta doble y una simple en sentido contrario', 0);
    await click('[data-testid=btn-revisar]'); await hold(0.5);
    await click(knotButtons('doble', 1)); await hold(0.6);
    await click(knotButtons('simple', -1)); await hold(0.8);
    await click('[data-testid=btn-confirmar]'); await click('[data-testid=btn-aguja]'); await hold(0.5);
    await click('[data-testid=btn-guardar]'); await page.getByTestId('resultado').waitFor();
    await cap('Puntaje con retroalimentación y controles', 0);
    await scrollBy(520, 12, [1000, 420]); await hold(3.4);
  }

  if (on('punto')) {
    log('escena punto (' + frames.length + ' cuadros)');
    await openLab('punto-simple');
    await cap('Punto simple: entrada y salida de cada pasada, a ambos lados de la herida', 0); await hold(2.4);
    await click('[data-testid=btn-revisar]');
    await placePasses('punto-simple');
    await cap('', 0); await click('[data-testid=btn-confirmar]'); await hold(0.4);
    await cap('La aguja recorre las pasadas (velocidad reducida)', 0);
    await click('button:has-text("0,5×")'); await click('[data-testid=btn-aguja]'); await page.waitForTimeout(300);
    await live(40, 0.5, () => page.getByTestId('btn-pausa').isDisabled());
    await hold(0.6);
    await cap('Vista 3D del tejido en capas', 0);
    await click('[data-testid=vista-3d]');
    await cut(async () => { await page.getByTestId('calidad-3d').selectOption('high'); await page.waitForTimeout(9000); });
    await zoom(4); await hold(2);
    await cap('Al acercar los bordes la herida se cierra', 0);
    await dragRange('[data-testid=slider-acercar]', 6, 8, 22);
    await hold(1.6);
    await cap('Los hilos y la aguja se ven en el modelo; los milímetros son de una figura de práctica', 0);
    await orbit(-110, 45, 26); await hold(1.6);
    await cap('Nudo cuadrado: dos vueltas simples en sentido opuesto', 0);
    await click(knotButtons('simple', 1)); await click(knotButtons('simple', -1)); await hold(0.8);
    await click('[data-testid=btn-guardar]'); await page.getByTestId('resultado').waitFor({ timeout: 30000 });
    await cap('El servidor calcula el puntaje y los controles', 0);
    await scrollBy(560, 12, [1000, 420]); await hold(3.6);
  }

  if (on('colchonero')) {
    log('escena colchonero (' + frames.length + ' cuadros)');
    await openLab('colchonero-vertical');
    await cap('Colchonero vertical: primero la pasada lejana y profunda, luego la cercana y superficial', 0); await hold(2.8);
    await click('[data-testid=btn-revisar]');
    const spec = SUTURE_SPECS['colchonero-vertical'];
    await placePasses('colchonero-vertical', async (i) => { await page.getByTestId('slider-angulo').fill(String(Math.round(spec.passes[i].angle / 5) * 5)); await page.getByTestId('slider-profundidad').fill(String(spec.passes[i].depth)); });
    await cap('', 0); await click('[data-testid=btn-confirmar]');
    await dragRange('[data-testid=slider-acercar]', 6, 8, 12);
    await click(knotButtons('simple', 1)); await click(knotButtons('simple', -1)); await click('[data-testid=btn-aguja]'); await hold(1.2);
    await click('[data-testid=btn-guardar]'); await page.getByTestId('resultado').waitFor();
    await cap('Cada técnica se evalúa con sus propios controles', 0); await scrollBy(560, 12, [1000, 420]); await hold(2.8);
  }

  if (on('kessler')) {
    log('escena kessler (' + frames.length + ' cuadros)');
    await openLab('kessler');
    await cap('Kessler: sutura de tendón sobre un tendón seccionado (dibujo didáctico)', 0); await hold(3);
    await click('[data-testid=btn-revisar]');
    await page.getByTestId('slider-profundidad').fill('2');
    const ref = await placePasses('kessler');
    await cap('Los bucles de bloqueo se marcan en las pasadas del mismo lado', 0);
    for (const i of ref.loops) { await click(`[data-testid=bucle-${i}] `); await hold(0.4); }
    await cap('', 0); await click('[data-testid=btn-confirmar]'); await hold(0.4);
    await click('[data-testid=vista-3d]');
    await cut(async () => { await page.getByTestId('calidad-3d').selectOption('high'); await page.waitForTimeout(9000); });
    await cap('Dos cabos de tendón con los extremos deshilachados y las pasadas del Kessler', 0); await zoom(4); await hold(3);
    await orbit(-90, 35, 24); await hold(1.2);
    await cap('Acercar los cabos cierra la separación', 0);
    await dragRange('[data-testid=slider-acercar]', 6, 8, 22); await hold(2);
    await orbit(140, -20, 24); await hold(1.4);
    await cap('Es un dibujo didáctico: la figura se evalúa como geometría de pasadas, no como reparación real', 0); await hold(3);
  }

  if (on('cierre')) {
    log('escena cierre (' + frames.length + ' cuadros)');
    await cap('', 0);
    await cut(async () => { await page.goto(`${BASE}/app/ruta`); await page.getByTestId('ruta-dominadas').waitFor(); await page.waitForTimeout(900); });
    await cap('Tu ruta se actualiza con cada intento: G indica el modo guiado superado', 0); await hold(3.4);
    await click('nav a[href="/app"]'); await page.waitForTimeout(1500);
    await cap('Y el panel resume tu progreso', 0); await hold(3.4);
    await cap('', 0); await setCard(OUTRO); await hold(6); await setCard('');
  }
  await browser.close();
}

await main().catch(async (e) => { if (process.env.FAIL_SHOT) await page.screenshot({ path: process.env.FAIL_SHOT }).catch(() => {}); throw e; });
log(`${frames.length} cuadros`);
// ---------------------------------------------------------------- ensamblado
const list = frames.map((f) => `file '${f.file}'\nduration ${Math.max(f.dur, 1 / 60).toFixed(4)}`).join('\n') + `\nfile '${frames[frames.length - 1].file}'\n`;
writeFileSync(join(dir, 'lista.txt'), list);
mkdirSync(join(OUT, '..'), { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'lista.txt'), '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
  '-vf', `fps=${FPS},format=yuv420p`, '-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-c:a', 'aac', '-b:a', '64k', '-shortest', '-movflags', '+faststart', OUT]);
const total = frames.reduce((s, f) => s + f.dur, 0);
log(`Video listo: ${OUT} (${total.toFixed(1)} s)`);
rmSync(dir, { recursive: true, force: true });
