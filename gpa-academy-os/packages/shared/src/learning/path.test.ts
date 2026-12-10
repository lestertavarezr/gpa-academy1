import { describe, expect, it } from 'vitest';
import { LIBRARY, LIBRARY_BY_ID } from '../library';
import { LEARNING_PATH, PATH_STEP_IDS, computePathProgress, type PathAttempt } from './path';

const RANK = { básica: 0, intermedia: 1, avanzada: 2 } as const;
const att = (procedureId: string, mode: string, score: number, extra: Partial<PathAttempt> = {}): PathAttempt => ({ procedureId, mode, status: 'completado', score, isExample: false, ...extra });

describe('ruta de aprendizaje: integridad', () => {
  it('cubre cada técnica interactiva exactamente una vez y solo esas', () => {
    const interactive = LIBRARY.filter((p) => p.interactive).map((p) => p.id).sort();
    expect([...PATH_STEP_IDS].sort()).toEqual(interactive);
    expect(new Set(PATH_STEP_IDS).size).toBe(PATH_STEP_IDS.length);
  });
  it('la dificultad nunca baja a lo largo de la ruta (de lo básico a lo complejo)', () => {
    const ranks = PATH_STEP_IDS.map((id) => RANK[LIBRARY_BY_ID[id].difficulty]);
    for (let i = 1; i < ranks.length; i++) expect(ranks[i], `${PATH_STEP_IDS[i]} después de ${PATH_STEP_IDS[i - 1]}`).toBeGreaterThanOrEqual(ranks[i - 1]);
    expect(ranks[0]).toBe(0);
    expect(ranks[ranks.length - 1]).toBe(2);
  });
  it('los niveles están numerados en orden y no están vacíos', () => {
    LEARNING_PATH.forEach((l, i) => { expect(l.number).toBe(i + 1); expect(l.steps.length).toBeGreaterThan(0); expect(l.goal.length).toBeGreaterThan(20); });
  });
});

describe('ruta de aprendizaje: avance', () => {
  it('sin intentos: nada logrado y el siguiente paso es el primero, en modo guiado', () => {
    const p = computePathProgress([]);
    expect(p.mastered).toBe(0);
    expect(p.next).toEqual({ levelId: 'n1', procedureId: 'nudo', mode: 'guiado' });
  });
  it('los escalones se logran con 60 guiado, 70 práctica y 80 evaluación', () => {
    const s = (a: PathAttempt[]) => computePathProgress(a).levels[0].steps[0];
    expect(s([att('nudo', 'guiado', 59.9)]).stage).toBe(0);
    expect(s([att('nudo', 'guiado', 60)])).toMatchObject({ stage: 1, nextMode: 'practica' });
    expect(s([att('nudo', 'guiado', 90), att('nudo', 'practica', 69)]).stage).toBe(1);
    expect(s([att('nudo', 'practica', 70)])).toMatchObject({ stage: 2, nextMode: 'evaluacion' });
    expect(s([att('nudo', 'evaluacion', 79)]).stage).toBe(0);
    expect(s([att('nudo', 'evaluacion', 80)])).toMatchObject({ stage: 3, nextMode: null });
  });
  it('usa el mejor puntaje, ignora intentos en curso, de ejemplo y sin puntaje', () => {
    const p = computePathProgress([att('nudo', 'guiado', 40), att('nudo', 'guiado', 85), att('nudo', 'evaluacion', 99, { isExample: true }), att('nudo', 'evaluacion', 99, { status: 'en-curso' }), att('nudo', 'evaluacion', 0, { score: null })]);
    expect(p.levels[0].steps[0]).toMatchObject({ stage: 1, attempts: 2 });
    expect(p.levels[0].steps[0].best.guiado).toBe(85);
    expect(computePathProgress([att('nudo', 'evaluacion', 99, { isExample: true })], { includeExample: true }).levels[0].steps[0].stage).toBe(3);
  });
  it('el siguiente paso salta a lo primero que falta y el nivel se completa al dominar todo', () => {
    const l1 = LEARNING_PATH[0].steps.map((id) => att(id, 'evaluacion', 95));
    const done = computePathProgress(l1);
    expect(done.levels[0].complete).toBe(true);
    expect(done.mastered).toBe(5);
    expect(done.next).toEqual({ levelId: 'n2', procedureId: 'continua-aberdeen', mode: 'guiado' });
    const partial = computePathProgress([att('nudo', 'evaluacion', 95), att('punto-simple', 'guiado', 70)]);
    expect(partial.next).toEqual({ levelId: 'n1', procedureId: 'punto-simple', mode: 'practica' });
  });
  it('dominar todo deja la ruta sin siguiente paso', () => {
    const all = computePathProgress(PATH_STEP_IDS.map((id) => att(id, 'evaluacion', 100)));
    expect(all.mastered).toBe(55);
    expect(all.next).toBeNull();
  });
});
