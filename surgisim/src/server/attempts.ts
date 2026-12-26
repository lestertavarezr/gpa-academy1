import { randomUUID } from 'node:crypto';
import { splitProcedure, type PublicDefinition } from '../content/publish';
import { apply, replay, type Action, type Mode, type Outcome } from '../engine/engine';
import { toView, type AttemptView } from '../engine/view';
import { procedures } from './procedures';

interface Attempt {
  procedureId: string;
  mode: Mode;
  startedAt: number;
  events: { action: Action; at: number }[];
}

/**
 * Attempts live in this process's memory until stage 4 stores them in Supabase.
 * Fine for one local server; not for serverless, where requests hit other instances.
 */
const holder = globalThis as unknown as { surgisimAttempts?: Map<string, Attempt> };
const store: Map<string, Attempt> = (holder.surgisimAttempts ??= new Map());
const MAX_ATTEMPTS = 1000;

export interface StartResponse {
  attemptId: string;
  definition: PublicDefinition;
  view: AttemptView;
}
export type ActionResponse = { view: AttemptView; outcome: Outcome };

function view(attempt: Attempt, now: number): AttemptView {
  const p = procedures().get(attempt.procedureId)!;
  const state = replay(
    p,
    attempt.mode,
    attempt.events.map((e) => e.action),
  );
  const until = state.status === 'in_progress' ? now : attempt.events.at(-1)!.at;
  return toView(p, state, {
    seq: attempt.events.length,
    elapsedSec: Math.floor((until - attempt.startedAt) / 1000),
  });
}

export function startAttempt(procedureId: string, mode: Mode, now = Date.now()): StartResponse | null {
  const p = procedures().get(procedureId);
  if (!p) return null;
  if (store.size >= MAX_ATTEMPTS) store.delete(store.keys().next().value!);
  const attemptId = randomUUID();
  const attempt: Attempt = { procedureId, mode, startedAt: now, events: [] };
  store.set(attemptId, attempt);
  return { attemptId, definition: splitProcedure(p).definition, view: view(attempt, now) };
}

/** `seq` makes retries safe: an action that was already recorded is not applied twice. */
export function recordAction(
  attemptId: string,
  seq: number,
  action: Action,
  now = Date.now(),
): ActionResponse | 'not_found' | { conflict: AttemptView } {
  const attempt = store.get(attemptId);
  const p = attempt && procedures().get(attempt.procedureId);
  if (!attempt || !p) return 'not_found';
  if (seq !== attempt.events.length) return { conflict: view(attempt, now) };

  const state = replay(
    p,
    attempt.mode,
    attempt.events.map((e) => e.action),
  );
  const { outcome } = apply(p, state, action);
  if (outcome.kind !== 'ignored') attempt.events.push({ action, at: now });
  return { outcome, view: view(attempt, now) };
}
