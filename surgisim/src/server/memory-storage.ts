import { randomUUID } from 'node:crypto';
import { splitProcedure } from '../content/publish';
import type { Status } from '../engine/engine';
import { procedures } from './procedures';
import type { Storage, StoredAttempt, Version } from './storage';

type Attempt = StoredAttempt & { status: Status };

/** Local mode: content from disk, and attempts until the server restarts. */
const holder = globalThis as unknown as { surgisimAttempts?: Map<string, Attempt> };
const attempts: Map<string, Attempt> = (holder.surgisimAttempts ??= new Map());
const MAX_ATTEMPTS = 1000;

/** There is one version of each procedure: the file. */
function version(id: string): Version | null {
  const procedure = procedures().get(id);
  return procedure ? { id, procedure, reviewed: false } : null;
}

export const memoryStorage: Storage = {
  catalogue: async () =>
    [...procedures().values()].map((p) => ({ definition: splitProcedure(p).definition, reviewed: false })),
  current: async (id) => version(id),
  version: async (id) => version(id),
  create: async (userId, { id: versionId }, mode, now) => {
    if (attempts.size >= MAX_ATTEMPTS) attempts.delete(attempts.keys().next().value!);
    const id = randomUUID();
    attempts.set(id, {
      id,
      userId,
      versionId,
      mode,
      status: 'in_progress',
      startedAt: now,
      finishedAt: null,
      score: null,
      events: [],
    });
    return structuredClone(attempts.get(id)!);
  },
  load: async (id) => structuredClone(attempts.get(id) ?? null),
  append: async (id, seq, action, at, final) => {
    const attempt = attempts.get(id);
    if (!attempt || attempt.status !== 'in_progress' || seq !== attempt.events.length) return false;
    attempt.events.push({ action, at });
    if (final) Object.assign(attempt, { status: final.status, score: final.score, finishedAt: at });
    return true;
  },
  readable: async (id, userId) => {
    const attempt = attempts.get(id);
    return attempt?.userId === userId ? { ...structuredClone(attempt), owner: null } : null;
  },
  history: async (userId) =>
    [...attempts.values()]
      .filter((a) => a.userId === userId)
      .reverse()
      .slice(0, 100)
      .map((a) => ({
        id: a.id,
        procedureId: a.versionId,
        title: procedures().get(a.versionId)?.title ?? a.versionId,
        mode: a.mode,
        status: a.status,
        startedAt: a.startedAt,
        total: a.score?.total ?? null,
        passed: a.score?.passed ?? null,
      })),
};
