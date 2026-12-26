import type { NextConfig } from 'next';

const config: NextConfig = {
  outputFileTracingRoot: import.meta.dirname,
  // Procedures are read from disk at runtime (src/server/procedures.ts).
  outputFileTracingIncludes: {
    '/**': ['./content/**/*.json'],
    // Read by path in src/scoring/ReportPdf.tsx.
    '/intentos/*/pdf': ['./node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-*.woff'],
  },
};

export default config;
