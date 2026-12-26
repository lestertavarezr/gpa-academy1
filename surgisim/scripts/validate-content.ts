import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { procedureSchema } from '../src/content/schema';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Uso: npm run validate -- <archivo.json> [...]');
  process.exit(2);
}

for (const file of files) {
  const result = procedureSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
  if (result.success) console.log(`OK  ${file}`);
  else {
    console.error(`ERROR  ${file}\n${z.prettifyError(result.error)}`);
    process.exitCode = 1;
  }
}
