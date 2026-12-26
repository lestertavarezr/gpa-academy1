import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { procedureSchema, type Procedure } from '../content/schema';
import { checkTargets } from '../scene/registry';

export function parseProcedure(json: string, name: string): Procedure {
  const result = procedureSchema.safeParse(JSON.parse(json));
  if (!result.success) throw new Error(`${name}\n${z.prettifyError(result.error)}`);
  const problems = checkTargets(result.data);
  if (problems.length > 0) throw new Error(`${name}\n${problems.join('\n')}`);
  return result.data;
}

let cache: Map<string, Procedure> | undefined;

/** Server only: these documents contain the answers. */
export function procedures(): Map<string, Procedure> {
  if (cache && process.env.NODE_ENV === 'production') return cache;
  cache = new Map();
  for (const folder of ['content/practice', 'content/private']) {
    const dir = join(process.cwd(), folder);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .sort()) {
      const p = parseProcedure(readFileSync(join(dir, file), 'utf8'), file);
      cache.set(p.id, p);
    }
  }
  return cache;
}
