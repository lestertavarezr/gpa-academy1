import { readFileSync } from 'node:fs';
import { parseProcedure } from '../src/server/procedures';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Uso: npm run validate -- <archivo.json> [...]');
  process.exit(2);
}

for (const file of files) {
  try {
    parseProcedure(readFileSync(file, 'utf8'), file);
    console.log(`OK  ${file}`);
  } catch (error) {
    console.error(`ERROR  ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
