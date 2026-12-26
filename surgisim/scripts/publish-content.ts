import { readFileSync } from 'node:fs';
import { splitProcedure } from '../src/content/publish';
import { parseProcedure } from '../src/server/procedures';
import { serviceClient, supabaseConfig } from '../src/server/supabase';

const files = process.argv.slice(2);
const config = supabaseConfig();
if (files.length === 0 || !config) {
  console.error('Uso: npm run publish-content -- <archivo.json> [...]');
  console.error('Necesita las variables de .env.example en .env.local');
  process.exit(2);
}

for (const file of files) {
  const { definition, answerKey } = splitProcedure(parseProcedure(readFileSync(file, 'utf8'), file));
  const { data, error } = await serviceClient(config).rpc('publish_procedure', { definition, answer_key: answerKey });
  if (error) {
    console.error(`ERROR  ${file}: ${error.message}`);
    process.exitCode = 1;
  } else {
    console.log(`OK  ${definition.title}: versión ${data}`);
  }
}
