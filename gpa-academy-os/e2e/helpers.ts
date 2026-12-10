import { expect, type Page } from '@playwright/test';

export const DEMO = { student: 'estudiante@gpa.example', instructor: 'instructor@gpa.example', password: 'GpaDemo-2026' };

export async function login(page: Page, email = DEMO.student) {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(DEMO.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/app$/);
}

/** Centros (en píxeles de pantalla) de los elementos que coinciden con el selector. */
export async function centers(page: Page, selector: string): Promise<[number, number][]> {
  return page.locator(selector).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as [number, number]; }));
}

/** Crea un estudiante nuevo (correo único) y deja la sesión abierta: la ruta de aprendizaje empieza en cero. */
export async function registerFresh(page: Page) {
  const email = `ruta.${Date.now()}.${Math.floor(Math.random() * 1e6)}@gpa.example`;
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Residente de prueba');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill('ClaveSegura-2026');
  await page.getByRole('button', { name: /Crear cuenta|Registrar/ }).click();
  await expect(page).toHaveURL(/\/app$/);
  return email;
}
