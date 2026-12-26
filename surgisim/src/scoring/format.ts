import type { Report } from './report';

const number = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('es-DO', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'America/Santo_Domingo',
});

export const MODE_NAME = { guided: 'Guiado', evaluation: 'Evaluación' };
export const formatScore = (n: number | null) => (n === null ? 'Sin medir' : number.format(n));
export const formatDate = (ms: number) => date.format(ms);
export const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function verdict(r: { status: string; passed: boolean | null }): string {
  if (r.status === 'in_progress') return 'Sin terminar';
  if (r.status === 'failed_critical') return 'Detenido por error crítico';
  if (r.passed === null) return 'Práctica completada';
  return r.passed ? 'Aprobado' : 'No aprobado';
}

/** The rows of the summary, shared by the page and the PDF. */
export function breakdown(r: Report): { name: string; weight: number; value: string }[] {
  const { score, weights } = r;
  return [
    { name: 'Precisión del gesto', weight: weights.precision, value: formatScore(score.precision) },
    { name: 'Orden de los pasos', weight: weights.order, value: formatScore(score.order) },
    { name: 'Decisiones clínicas', weight: weights.decisions, value: formatScore(score.decisions) },
    { name: 'Tiempo', weight: weights.time, value: formatScore(score.time) },
  ];
}

export const noIssues = (status: string) =>
  status === 'failed_critical'
    ? 'Aparte del error crítico, no hubo errores de orden ni decisiones incorrectas.'
    : 'No hubo errores de orden ni decisiones incorrectas.';
