import type { AttemptEvaluation, Mode, SessionAction } from './common/types';
import { effectiveParams, getFlapModel, FLAP_CATALOG } from './flaps';
import { SUTURE_CATALOG, SUTURE_SPECS, effectiveKnot, referenceSubmission } from './sutures';
import { evaluateAttempt } from './attempt';

/** Estudiantes de ejemplo extra para la vista de cohorte: no tienen contraseña utilizable. */
export const EXTRA_STUDENTS = [
  { email: 'ana.ejemplo@gpa.example', name: 'Ana (ejemplo)', skill: 0.9 },
  { email: 'luis.ejemplo@gpa.example', name: 'Luis (ejemplo)', skill: 0.55 },
  { email: 'marta.ejemplo@gpa.example', name: 'Marta (ejemplo)', skill: 0.3 },
];

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

/** Entrega de ejemplo: la figura de referencia con ruido determinista según la destreza. */
function exampleSubmission(id: string, mode: Mode, skill: number, rand: () => number) {
  const noise = (1 - skill) * 6;
  const j = () => (rand() - 0.5) * 2 * noise;
  if (getFlapModel(id)) {
    const m = getFlapModel(id)!;
    const params = effectiveParams(id, mode);
    return { marks: m.referenceMarks(params).map((p) => ({ x: p.x + j(), y: p.y + j() })), params };
  }
  const spec = SUTURE_SPECS[id];
  const ref = referenceSubmission(spec, effectiveKnot(spec, mode));
  const k = skill > 0.5 ? ref.knot : ref.knot.map((t, i) => (i === 1 && rand() > skill ? { ...t, dir: t.dir } : t));
  return {
    ...ref,
    passes: ref.passes.map((p) => ({ ...p, entry: { x: p.entry.x + j(), y: p.entry.y + j() / 2 }, exit: { x: p.exit.x + j(), y: p.exit.y + j() / 2 }, depth: Math.max(0.5, p.depth + j() / 3), angle: Math.min(90, Math.max(10, p.angle + j() * 2)) })),
    approach: ref.approach === null ? null : ref.approach + j() / 2,
    knot: k,
  };
}


export interface ExampleAttempt {
  personEmail: string; procedureId: string; mode: Mode; startedAt: Date; completedAt: Date; durationSeconds: number;
  ev: AttemptEvaluation; submission: unknown; actions: SessionAction[];
}

/** Intentos de ejemplo deterministas (misma lógica para el seed de la base y para el modo demostración). */
export function buildExampleAttempts(nowMs = Date.now()): ExampleAttempt[] {
  const interactive = [...FLAP_CATALOG, ...SUTURE_CATALOG].filter((p) => p.interactive).map((p) => p.id);
  const people = [{ email: 'estudiante@gpa.example', skill: 0.75 }, ...EXTRA_STUDENTS.map((s) => ({ email: s.email, skill: s.skill }))];
  const modes: Mode[] = ['guiado', 'practica', 'evaluacion'];
  const full: SessionAction[] = [{ t: 'revisar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }];
  const out: ExampleAttempt[] = [];
  for (const [pi, person] of people.entries()) {
    const rand = rng(1234 + pi * 77);
    const count = 10 + pi * 2;
    for (let i = 0; i < count; i++) {
      const pid = interactive[Math.floor(rand() * interactive.length)];
      const mode = modes[Math.floor(rand() * 3)];
      const skill = Math.min(1, Math.max(0.1, person.skill + (i / count) * 0.15 + (rand() - 0.5) * 0.2));
      const sub = exampleSubmission(pid, mode, skill, rand);
      const actions = rand() < 0.2 ? full.slice(1) : rand() < 0.3 ? [...full.slice(0, 1), { t: 'ayuda' } as SessionAction, ...full.slice(1)] : full;
      const ev = evaluateAttempt(pid, mode, sub, actions);
      const startedAt = new Date(nowMs - (count - i) * 36 * 3600_000 - Math.floor(rand() * 3600_000));
      const durationSeconds = 90 + Math.floor(rand() * 600);
      out.push({ personEmail: person.email, procedureId: pid, mode, startedAt, completedAt: new Date(startedAt.getTime() + durationSeconds * 1000), durationSeconds, ev, submission: sub, actions });
    }
  }
  return out;
}
