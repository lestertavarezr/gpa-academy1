import { defineConfig } from '@playwright/test';

/**
 * Las pruebas e2e necesitan la API y la web arriba con la base migrada y sembrada.
 * `npm run test:e2e` levanta todo con `scripts/start-local.sh` si todavía no está corriendo.
 * PW_CHROMIUM permite apuntar a un Chromium ya instalado (útil en contenedores sin descarga de navegadores).
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:43123',
    viewport: { width: 1440, height: 900 },
    trace: 'off',
    video: 'off',
    launchOptions: {
      executablePath: process.env.PW_CHROMIUM || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: 'bash scripts/start-local.sh',
    url: 'http://127.0.0.1:43123',
    reuseExistingServer: true,
    timeout: 240_000,
  },
});
