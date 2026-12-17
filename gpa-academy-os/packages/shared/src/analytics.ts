export interface AttemptRow {
  id: string; procedureId: string; mode: string; status: string; startedAt: Date; completedAt: Date | null;
  durationSeconds: number | null; score: number | null; accuracy: number | null; closure: number | null;
  errorCount: number | null; sequenceViolations: number | null; helpUsed: number | null; isExample: boolean; areasToImprove: string[];
}

export const MAX_ATTEMPT_SECONDS = 7200;

/** Minutos: suma de la duración de los intentos completados, con tope de dos horas por intento. */
export const minutesOf = (rows: AttemptRow[]): number =>
  Math.round(rows.filter((r) => r.status === 'completado').reduce((s, r) => s + Math.min(r.durationSeconds ?? 0, MAX_ATTEMPT_SECONDS), 0) / 60 * 10) / 10;

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

export function computeAnalytics(rows: AttemptRow[], moduleOf: (id: string) => string | null) {
  const done = rows.filter((r) => r.status === 'completado' && r.score !== null);
  const areas = new Map<string, number>();
  for (const r of done) for (const a of r.areasToImprove) areas.set(a, (areas.get(a) ?? 0) + 1);
  const byMode: Record<string, { attempts: number; avgScore: number | null }> = {};
  for (const m of ['guiado', 'practica', 'evaluacion']) {
    const xs = done.filter((r) => r.mode === m);
    byMode[m] = { attempts: xs.length, avgScore: avg(xs.map((r) => r.score!)) };
  }
  const byModule: Record<string, { attempts: number; avgScore: number | null }> = {};
  for (const m of ['colgajos', 'suturas']) {
    const xs = done.filter((r) => moduleOf(r.procedureId) === m);
    byModule[m] = { attempts: xs.length, avgScore: avg(xs.map((r) => r.score!)) };
  }
  const sorted = [...done].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  return {
    minutes: minutesOf(rows),
    attempts: done.length,
    avgScore: avg(done.map((r) => r.score!)),
    bestScore: done.length ? Math.max(...done.map((r) => r.score!)) : null,
    totalErrors: done.reduce((s, r) => s + (r.errorCount ?? 0), 0),
    sequenceViolations: done.reduce((s, r) => s + (r.sequenceViolations ?? 0), 0),
    helpUsed: done.reduce((s, r) => s + (r.helpUsed ?? 0), 0),
    areasToImprove: [...areas.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([area, count]) => ({ area, count })),
    byMode, byModule,
    series: sorted.slice(-30).map((r) => ({ at: r.startedAt.toISOString(), score: r.score!, procedureId: r.procedureId, mode: r.mode })),
    exampleAttempts: done.filter((r) => r.isExample).length,
    includesExample: done.some((r) => r.isExample),
  };
}
