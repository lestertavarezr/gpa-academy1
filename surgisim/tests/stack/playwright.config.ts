import { defineConfig } from '@playwright/test';

/** Started by scripts/test-stack.sh, which provides the environment. */
export default defineConfig({
  testDir: '.',
  timeout: 90_000,
  use: {
    baseURL: 'http://localhost:3211',
    viewport: { width: 1280, height: 800 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'npx next start -p 3211', port: 3211, cwd: '../..', reuseExistingServer: false },
});
