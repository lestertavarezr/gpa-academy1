import { splitProcedure, type PublicDefinition } from '../content/publish';
import type { Procedure } from '../content/schema';
import { apply, replay, type Action, type AttemptState, type Mode, type Outcome } from '../engine/engine';
import { toView, type AttemptView } from '../engine/view';
import { buildReport, type Report } from '../scoring/report';
import { scoreAttempt, type Score } from '../scoring/score';
import { storage, type Final, type StoredAttempt } from './storage';

export interface StartResponse {
  attemptId: string;
  definition: PublicDefinition;
  view: AttemptView;
}
export type ActionResponse = { view: AttemptView; outcome: Outcome };

/** Far beyond any real case; keeps a runaway client from filling the log. */
const MAX_ACTIONS = 900;

const seconds = (from: number, to: number) => Math.max(0, Math.floor((to - from) / 1000));

function stateOf(p: Procedure, attempt: StoredAttempt): AttemptState {
  return replay(
    p,
    attempt.mode,
    attempt.events.map((e) => e.action),
  );
}

function view(
  p: Procedure,
  state: AttemptState,
  attempt: { startedAt: number; finishedAt: number | null; score: Score | null },
  seq: number,
  now: number,
): AttemptView {
  return toView(p, state, {
    seq,
    elapsedSec: seconds(attempt.startedAt, attempt.finishedAt ?? now),
    ...(attempt.score && { result: { total: attempt.score.total, passed: attempt.score.passed } }),
  });
}

export async function startAttempt(
  userId: string,
  procedureId: string,
  mode: Mode,
  now = Date.now(),
): Promise<StartResponse | null> {
  const db = storage();
  const version = await db.current(procedureId);
  if (!version) return null;
  const p = version.procedure;
  const attempt = await db.create(userId, version, mode, now);
  return {
    attemptId: attempt.id,
    definition: splitProcedure(p).definition,
    view: view(p, stateOf(p, attempt), attempt, 0, now),
  };
}

/** An attempt of this person as they left it, to go on with it. */
export async function resumeAttempt(
  userId: string,
  attemptId: string,
  now = Date.now(),
): Promise<(StartResponse & { reviewed: boolean }) | null> {
  const db = storage();
  const attempt = await db.load(attemptId);
  if (!attempt || attempt.userId !== userId) return null;
  const { procedure: p, reviewed } = (await db.version(attempt.versionId))!;
  return {
    attemptId,
    definition: splitProcedure(p).definition,
    view: view(p, stateOf(p, attempt), attempt, attempt.events.length, now),
    reviewed,
  };
}

/** `seq` makes retries safe: an action that was already recorded is not applied twice. */
export async function recordAction(
  userId: string,
  attemptId: string,
  seq: number,
  action: Action,
  now = Date.now(),
): Promise<ActionResponse | 'not_found' | { conflict: AttemptView }> {
  const db = storage();
  const attempt = await db.load(attemptId);
  if (!attempt || attempt.userId !== userId) return 'not_found';
  const { procedure: p } = (await db.version(attempt.versionId))!;
  const before = stateOf(p, attempt);
  const count = attempt.events.length;
  if (seq !== count) return { conflict: view(p, before, attempt, count, now) };

  const { state, outcome } = apply(p, before, action);
  if (outcome.kind === 'ignored' || count >= MAX_ACTIONS) {
    return { outcome: { kind: 'ignored' }, view: view(p, before, attempt, count, now) };
  }
  const final: Final | null =
    state.status === 'in_progress'
      ? null
      : { status: state.status, score: scoreAttempt(p, state, seconds(attempt.startedAt, now)) };
  if (!(await db.append(attemptId, seq, action, now, final))) {
    // Someone else, such as another tab, got there first.
    const latest = (await db.load(attemptId))!;
    return { conflict: view(p, stateOf(p, latest), latest, latest.events.length, now) };
  }
  const after = { ...attempt, finishedAt: final ? now : null, score: final?.score ?? null };
  return { outcome, view: view(p, state, after, count + 1, now) };
}

/** Null unless the attempt is finished and this person may read it. */
export async function attemptReport(
  userId: string,
  attemptId: string,
): Promise<(Report & { owner: string | null; procedureId: string }) | null> {
  const db = storage();
  const attempt = await db.readable(attemptId, userId);
  if (!attempt?.finishedAt || !attempt.score) return null;
  const { procedure, reviewed } = (await db.version(attempt.versionId))!;
  const { mode, startedAt, finishedAt, events, score } = attempt;
  return {
    ...buildReport(procedure, { mode, startedAt, finishedAt, events, score }, reviewed),
    owner: attempt.owner,
    procedureId: procedure.id,
  };
}
