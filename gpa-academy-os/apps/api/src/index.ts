import { serve } from '@hono/node-server';
import { createApp } from './app';
import { connect } from './db/client';
import { runMigrations } from './db/migrate';
import { syncProcedures } from './procedures';

const port = Number(process.env.API_PORT ?? 43124);
const { db, pool } = connect();
await runMigrations(pool, () => {});
const n = await syncProcedures(db);
serve({ fetch: createApp({ db }).fetch, port, hostname: '127.0.0.1' }, () => console.log(`API GPA ACADEMY OS en http://127.0.0.1:${port} (${n} técnicas sincronizadas)`));
