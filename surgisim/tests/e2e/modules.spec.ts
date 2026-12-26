import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { procedureSchema, type Procedure } from '../../src/content/schema';
import { scenes, type SceneData } from '../../src/scene/registry';

/** Plays every module in content/private from its own file, so its answers stay out of git. */
const dir = 'content/private';
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
/** Folder for a picture of each step, to look at a new module. */
const shots = process.env.SHOTS;

const TOOL = {
  select_instrument: 'Instrumentos',
  retract: 'Traccionar',
  identify: 'Señalar',
  cut: 'Disecar y cortar',
  clip: 'Clips',
  suture: 'Suturar',
};
type Step = Procedure['phases'][number]['steps'][number];

async function play(page: Page, p: Procedure, scene: SceneData, step: Step) {
  if (step.type === 'info') return page.getByRole('button', { name: 'Continuar' }).click();
  if (step.type === 'decision') {
    const { options, correct } = step.decision!;
    await page.getByRole('radio', { name: options[correct], exact: true }).check();
    return page.getByRole('button', { name: 'Responder' }).click();
  }
  await expect(async () => {
    const radio = page.getByRole('radio', { name: TOOL[step.type as keyof typeof TOOL], exact: true });
    await page.locator('label').filter({ has: radio }).click({ timeout: 2000 });
    await expect(radio).toBeChecked({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
  if (step.type === 'select_instrument') {
    const name = p.instruments.find((i) => i.id === step.instrument)!.name;
    await page.getByRole('button', { name, exact: true }).press('Enter');
    return page.locator(`[data-port="${step.target}"]`).press('Enter');
  }
  if (step.type === 'identify') {
    const spot = page.locator(`[data-landmark="${step.target}"]`);
    await expect(spot).toBeInViewport({ ratio: 0.95 });
    return spot.press('Enter');
  }
  if (step.type === 'clip') {
    const { label } = scene.markers.find((m) => m.id === step.target)!;
    return page.getByRole('button', { name: `Colocar clip: ${label}` }).press('Enter');
  }
  const handle = page.locator(`[data-guide="${step.target}"]`);
  await expect(handle).toBeInViewport({ ratio: 0.95 });
  if (shots) await page.screenshot({ path: `${shots}/${test.info().project.name}-${step.id}-a.png` });
  await handle.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
}

for (const file of files) {
  const p = procedureSchema.parse(JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')));
  test(`${p.id} can be completed by keyboard @mobile`, async ({ page }) => {
    if (shots) await page.addInitScript(() => localStorage.setItem('surgisim-detailed', 'true'));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/simulador/${p.id}?modo=evaluacion`);
    for (const phase of p.phases) {
      await expect(page.getByRole('heading', { name: phase.title })).toBeVisible({ timeout: 20_000 });
      for (const step of phase.steps) {
        const answered = page.waitForResponse((r) => r.url().endsWith('/actions'));
        await play(page, p, scenes[p.scene], step);
        const { outcome } = await (await answered).json();
        expect(outcome, step.id).toMatchObject(step.type === 'decision' ? { correct: true } : { kind: 'correct' });
        if (shots) {
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${shots}/${test.info().project.name}-${step.id}-b.png` });
        }
      }
    }
    await expect(page.getByRole('heading', { name: 'Caso completado' })).toBeVisible();
    await expect(page.getByRole('definition')).toHaveText(['0', '0']);
    expect(errors).toEqual([]);
  });
}
