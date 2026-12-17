/**
 * VERSIÓN VERTICAL (9:16, 1080×1920) para Instagram Reels y TikTok. Misma historia que record-promo-video.mts, grabada con la
 * app en su diseño móvil (540×960 a escala 2). Uso: npx tsx scripts/record-promo-video-vertical.mts [salida.mp4]
 *
 * Video promocional de GPA ACADEMY OS (≈ 2 min) para redes sociales: recorrido de la plataforma y demostraciones cortas del
 * colgajo de Limberg, el colgajo de avance y el punto colchonero vertical y horizontal. Usa las demostraciones automáticas
 * («Ver cómo se hace») de la práctica guiada y del laboratorio de sutura.
 *
 * Se graba "cuadro a cuadro" con Playwright; las animaciones se avanzan con el reloj falso (clock.runFor), así salen fluidas
 * aunque el 3D se renderice lento por software.
 *
 * Requisitos: la app corriendo (npm run start:local), ffmpeg y Chromium (PW_CHROMIUM opcional).
 * Uso: npx tsx scripts/record-promo-video.mts [salida.mp4]     SCENES=titulo,plataforma,limberg,avance,vertical,horizontal,cierre
 */
import { chromium, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:43123';
const OUT = process.argv[2] ?? 'docs/evidence/video-promocional-vertical.mp4';
const FPS_REC = Number(process.env.FPS_REC ?? 12);
const W = 540, H = 960, FPS = 30;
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
      "#gpa-cap{position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:2147483646;pointer-events:none;width:88%;text-align:center;padding:12px 16px;border-radius:16px;background:rgba(7,20,38,.92);border:1px solid rgba(0,194,209,.55);color:#fff;font:500 19px/1.3 'IBM Plex Sans',sans-serif;display:none;box-shadow:0 8px 30px rgba(0,0,0,.45)}",
      "#gpa-card{position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483645;pointer-events:none;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:34px;background:radial-gradient(circle at 50% 38%,#16406a,#071426 70%);color:#fff;font-family:'Outfit','IBM Plex Sans',sans-serif}",
      "#gpa-card h1{font-size:46px;line-height:1.12;font-weight:600;letter-spacing:.02em;margin:0} #gpa-card h1 b{color:#00C2D1}",
      "#gpa-card p{font-size:22px;margin:20px 0 0;color:#cfe6ff;max-width:440px;line-height:1.35;font-family:'IBM Plex Sans',sans-serif}",
      "#gpa-card small{margin-top:34px;font-size:14px;color:#e6c56a;max-width:440px;line-height:1.5;font-family:'IBM Plex Sans',sans-serif}",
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
let mx = 270, my = 480;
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
async function scrollBy(total: number, steps = 12, at: [number, number] = [270, 520]) { await moveTo(at[0], at[1], 8); for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, total / steps); await page.waitForTimeout(50); await shot(1 / 24); } }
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


// ------------------------------------------------------------ escenas
const TITLE = '<h1>GPA ACADEMY <b>OS</b></h1><p>Aprende cirugía plástica practicando: colgajos y suturas en un simulador interactivo</p><small>GPA Surgical Interactive · GPA Academy · Santo Domingo, República Dominicana</small>';
const OUTRO = '<h1>Practica. Recibe <b>retroalimentación</b>. Mejora.</h1><p>74 técnicas, 53 con simulador interactivo, ruta de aprendizaje y modo evaluación.</p><small>Simulador educativo sobre una figura de práctica: no sustituye la formación quirúrgica ni representa tejido, perfusión ni mecánica reales. Contenido pendiente de revisión por un cirujano.</small>';

const evalClick = (testid: string) => page.evaluate((t) => (document.querySelector(`[data-testid="${t}"]`) as HTMLElement | null)?.click(), testid);
const text = (testid: string) => page.evaluate((t) => document.querySelector(`[data-testid="${t}"]`)?.textContent ?? '', testid);

async function openGuided(id: string) {
  await cut(async () => {
    await page.goto(`${BASE}/app/laboratorio/${id}`);
    await page.getByTestId('escenario-guiado').waitFor({ timeout: 40000 });
    await page.waitForTimeout(8000); // carga de la cabeza y primer fotograma
    await page.evaluate(() => document.querySelector('[data-testid=guiado]')?.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(600);
  });
}
async function openSuture(id: string) {
  await cut(async () => {
    await page.goto(`${BASE}/app/laboratorio/${id}`);
    await page.getByTestId('escenario').waitFor({ timeout: 40000 });
    await page.waitForTimeout(7000);
    await page.evaluate(() => window.scrollTo(0, 150));
  });
}

const stepCaption = (title: string): string => {
  if (/Reconoce el campo/.test(title)) return 'Primero se reconoce el campo: el defecto y las referencias del caso';
  if (/Marcas del diseño/.test(title)) return 'Las marcas definen la geometría del colgajo';
  if (/Contornos/.test(title)) return 'Se ven los contornos del colgajo y la línea de incisión';
  if (/Traza la incisión/.test(title)) return 'La incisión se hace en el sentido en que se moverá el colgajo';
  if (/Levanta/.test(title)) return 'Se levanta el colgajo con las pinzas';
  if (/Gira|Desliza/.test(title)) return 'El colgajo se transpone sobre el defecto';
  if (/Cierra el defecto/.test(title)) return 'La piel que queda abierta donde estaba el colgajo se cierra';
  if (/Sutura|Fija con puntos/.test(title)) return 'Se sutura el colgajo y el cierre: no queda piel abierta';
  if (/Revisa/.test(title)) return 'Resultado final';
  return '';
};

/** «Ver cómo se hace» en la práctica guiada: se graba el piloto automático con el reloj falso. */
async function guidedDemo() {
  const [bx, by] = await center('[data-testid=ver-demo]');
  await paused(async (step) => {
    await clickAt(bx, by, 14);
    await page.evaluate(() => document.querySelector('[data-testid=guiado]')?.scrollIntoView({ block: 'start' })); await page.waitForTimeout(300);
    let last = '', guard = 0, speed = 0;
    while (!(await page.getByTestId('demo-hazlo').isVisible()) && guard++ < 1400) {
      const title = await text('titulo-paso');
      if (title !== last) {
        last = title; await cap(stepCaption(title));
        // Pasan rápido el plan, el levantado, el cierre y las suturas; se ven a ritmo normal la incisión y la transposición.
        const want = /Traza la incisión|Gira|Desliza/.test(title) ? 1 : 2;
        if (want !== speed) { speed = want; await evalClick(`demo-vel-${want}`); }
      }
      await step(1000 / FPS_REC); await shot(1 / FPS_REC);
    }
  });
  await cap('Después lo practicas tú: el mismo recorrido, con tu mouse y retroalimentación'); await hold(2.2);
  await page.evaluate(() => document.querySelector('[data-testid=guiado]')?.scrollIntoView({ block: 'start' }));
  await evalClick('vista-oblique'); await page.waitForTimeout(500); for (let i = 0; i < 5; i++) { await page.waitForTimeout(350); await shot(0.3); }
  await hold(1.2);
}

/** «Ver cómo se hace» en el laboratorio de sutura. */
async function sutureDemo() {
  const [bx, by] = await center('[data-testid=ver-demo-sutura]');
  await paused(async (step) => {
    await clickAt(bx, by, 14);
    await page.evaluate(() => window.scrollTo(0, 150)); await page.waitForTimeout(300);
    let last = '', guard = 0, sp = 0;
    while (!(await page.getByTestId('demo-sutura-hazlo').isVisible()) && guard++ < 1400) {
      const t = await text('demo-sutura-texto');
      const short = t.replace(/\.\s.*$/, ''); // solo la primera frase en el subtítulo
      if (short !== last && !/Listo/.test(t)) { last = short; await cap(short); const want = /^Pasada/.test(t) ? 1 : 2; if (want !== sp) { sp = want; await evalClick(`demo-sutura-vel-${want}`); } }
      await step(1000 / FPS_REC); await shot(1 / FPS_REC);
    }
  });
  await cap('Ahora lo practicas tú: marcas entrada y salida con un clic y recibes un puntaje'); await hold(2.4);
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await ctx.addInitScript({ content: OVERLAY_JS });
  page = await ctx.newPage();
  await page.clock.install();
  const email = `promo${Date.now() % 100000}@gpa.example`;
  await cut(async () => {
    await page.goto(`${BASE}/registro`);
    await page.getByLabel('Nombre completo').fill('Dra. Demostración');
    await page.getByLabel('Correo').fill(email);
    await page.getByLabel('Contraseña').fill('ClaveSegura-2026');
    await page.getByRole('button', { name: 'Crear cuenta' }).click(); await page.waitForURL('**/app'); await page.waitForTimeout(1200);
  });

  if (on('titulo')) { log('escena titulo'); await setCard(TITLE); await hold(5); await setCard(''); }

  if (on('plataforma')) {
    log(`escena plataforma (${frames.length} cuadros)`);
    // En el diseño móvil el menú es un cajón: se navega directamente a cada sección.
    const go = async (path: string, wait = 1500) => cut(async () => { await page.goto(`${BASE}${path}`); await page.waitForTimeout(wait); });
    await go('/app');
    await cap('Tu panel: minutos de práctica, intentos, puntajes y habilidades a reforzar'); await hold(2.6);
    await scrollBy(300, 10); await hold(1.2);
    await go('/app/tecnicas'); await cap('Biblioteca: 74 técnicas de colgajos y suturas, 53 con simulador interactivo'); await hold(2.6);
    await scrollBy(360, 10); await hold(1.4);
    await go('/app/ruta'); await cap('Ruta de aprendizaje: de lo más básico a lo más complejo, en 10 niveles'); await hold(2.6);
    await scrollBy(380, 10); await hold(1.4);
    await go('/app/laboratorio'); await cap('Laboratorio de simulación: colgajos y suturas con retroalimentación inmediata'); await hold(2.8);
    await scrollBy(300, 10); await hold(1.2);
  }

  if (on('limberg')) {
    log(`escena limberg (${frames.length} cuadros)`);
    await openGuided('limberg');
    await cap('Colgajo de Limberg: transposición romboidal (rombo de 60° y 120°)'); await hold(2.6);
    await cap('Antes de practicar: «Ver cómo se hace»'); await guidedDemo();
  }

  if (on('avance')) {
    log(`escena avance (${frames.length} cuadros)`);
    await openGuided('avance');
    await cap('Colgajo de avance: la piel se desliza en línea recta hacia el defecto'); await hold(2.4);
    await guidedDemo();
  }

  if (on('vertical')) {
    log(`escena vertical (${frames.length} cuadros)`);
    await openSuture('colchonero-vertical');
    await cap('Punto colchonero vertical: pasada lejana y profunda, y regreso cercano y superficial'); await hold(2.6);
    await sutureDemo();
  }

  if (on('horizontal')) {
    log(`escena horizontal (${frames.length} cuadros)`);
    await openSuture('colchonero-horizontal');
    await cap('Punto colchonero horizontal: ida y regreso a distancia parecida del borde'); await hold(2.4);
    await sutureDemo();
  }

  if (on('cierre')) { log(`escena cierre (${frames.length} cuadros)`); await cap(''); await setCard(OUTRO); await hold(7.5); await setCard(''); }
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
