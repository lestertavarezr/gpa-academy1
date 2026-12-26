import { defineConfig } from 'vitest/config';

// Next needs `jsx: preserve` in tsconfig; here nothing else would transform it.
export default defineConfig({ oxc: { jsx: { runtime: 'automatic' } } });
