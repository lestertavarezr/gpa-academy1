// Compila la interfaz en "modo demostración": sin servidor ni base de datos, con una API en memoria dentro del navegador
// (apps/web/src/lib/demoApi.ts). Sirve para publicarla como página estática. Salida: apps/web/dist-demo/
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../apps/web/', import.meta.url));
rmSync(`${web}dist-demo`, { recursive: true, force: true });
execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', 'dist-demo', '--emptyOutDir'], { cwd: web, stdio: 'inherit', env: { ...process.env, VITE_DEMO: '1' } });
rmSync(`${web}dist-demo/models`, { recursive: true, force: true });
const f = `${web}dist-demo/index.html`;
const search = '<meta name="claude:search" content="GPA ACADEMY OS: simulador quirúrgico educativo en español. Se entra con una cuenta de ejemplo, se practican colgajos y suturas sobre una figura 3D o plano 2D, y se obtiene un puntaje con retroalimentación. Interfaz oscura azul marino con acentos cian y dorado; también conocido como laboratorio de simulación de cirugía plástica." />';
writeFileSync(f, readFileSync(f, 'utf8').replace('</title>', `</title>\n    ${search}`));
console.log('Demo lista en apps/web/dist-demo/');
