import { defineConfig, devices } from '@playwright/test';

const port = 3210;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  // The 3D scene is drawn by the CPU here, and the speed of CI machines varies twofold.
  expect: { timeout: 10_000 },
  use: { baseURL: `http://localhost:${port}`, launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
  // Needs `npm run build` first.
  webServer: { command: `npx next start -p ${port}`, port, reuseExistingServer: !process.env.CI },
});
