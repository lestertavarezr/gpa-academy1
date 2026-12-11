import { serve } from '@hono/node-server';
import { createApp } from './app';
import { purgeExpiredSessions, purgeStaleAttempts } from './auth';
import { connect } from './db/client';
import { runMigrations } from './db/migrate';
import { syncProcedures } from './procedures';

const port = Number(process.env.API_PORT ?? 43124);
const { db, pool } = connect();
await runMigrations(pool, () => {});
const n = await syncProcedures(db);
const maintenance = () => Promise.all([purgeExpiredSessions(db), purgeStaleAttempts(db)]).catch((e) => console.error('Mantenimiento: no se pudo limpiar:', e));
await maintenance();
setInterval(maintenance, 6 * 3600_000).unref();
serve({ fetch: createApp({ db }).fetch, port, hostname: '127.0.0.1' }, () => console.log(`API GPA ACADEMY OS en http://127.0.0.1:${port} (${n} técnicas sincronizadas)`));
