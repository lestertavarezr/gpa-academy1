import type { NextConfig } from 'next';

const config: NextConfig = {
  outputFileTracingRoot: import.meta.dirname,
  // Procedures are read from disk at runtime (src/server/procedures.ts).
  outputFileTracingIncludes: { '/**': ['./content/**/*.json'] },
};

export default config;
