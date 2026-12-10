import type { Mode } from '../common/types';

/**
 * Ruta de aprendizaje: las 55 técnicas interactivas ordenadas de lo más básico a lo más complejo.
 *
 * Criterio de orden (propuesto, pendiente de revisión por el cirujano responsable):
 *  1. la dificultad de cada ficha nunca baja a lo largo de la ruta (básica → intermedia → avanzada);
 *  2. dentro de una dificultad se agrupa por familia (cierre cutáneo, colchoneros, inversión, avance, rotación/transposición…);
 *  3. dentro de cada nivel, de la figura más simple a la que combina más gestos.
 * Es un orden didáctico dentro del simulador, no un currículo quirúrgico ni una recomendación clínica.
 */
export interface PathLevel {
  id: string;
  number: number;
  title: string;
  goal: string;
  /** Ids de técnica, en orden de estudio. */
  steps: string[];
}

export const LEARNING_PATH: PathLevel[] = [
  { id: 'n1', number: 1, title: 'Fundamentos', goal: 'Aprender el vocabulario del simulador con las técnicas más básicas: nudo, puntos simples y dos plastias locales sencillas.',
    steps: ['nudo', 'punto-simple', 'continua', 'avance', 'z-plastia'] },
  { id: 'n2', number: 2, title: 'Cierre cutáneo con control del borde', goal: 'Variar el trayecto de la aguja en la piel: patrones continuos, en ocho, dérmicos e intradérmicos.',
    steps: ['continua-aberdeen', 'ocho', 'dermica-profunda', 'intradermica', 'continua-bloqueante'] },
  { id: 'n3', number: 3, title: 'Colchoneros y puntos de tensión', goal: 'Dominar los patrones de colchonero (horizontal, vertical y sus variantes) y el punto de retención.',
    steps: ['colchonero-horizontal', 'colchonero-vertical', 'lejos-lejos-cerca-cerca', 'donati', 'colchonero-horizontal-continuo', 'retencion'] },
  { id: 'n4', number: 4, title: 'Suturas de inversión y circulares', goal: 'Practicar los patrones que invierten el borde y la sutura en círculo.',
    steps: ['bolsa-tabaco', 'lembert', 'cushing', 'connell'] },
  { id: 'n5', number: 5, title: 'Colgajos de avance', goal: 'Diseñar colgajos que se deslizan hacia el defecto: de un pedículo, bipediculados, en isla y opuestos.',
    steps: ['burow', 'bipediculado', 'v-y', 'y-v', 'keystone', 'a-t', 'h-plastia', 'este-oeste'] },
  { id: 'n6', number: 6, title: 'Rotación, transposición y plastias en Z', goal: 'Trabajar los colgajos que giran sobre un pivote y las plastias que redistribuyen tensión.',
    steps: ['rotacion', 'transposicion', 'z-oblicua', 'w-plastia', 'limberg', 'dufourmentel', 'o-z'] },
  { id: 'n7', number: 7, title: 'Colgajos complejos de cara', goal: 'Combinar giro y avance en figuras de varios lóbulos o con trayecto largo (nivel avanzado).',
    steps: ['z-cuatro', 'helice', 'webster-30', 'nasolabial', 'banner', 'bilobulado', 'rieger'] },
  { id: 'n8', number: 8, title: 'Labio y mano', goal: 'Colgajos de regiones pequeñas y de alta exigencia en el diseño (nivel avanzado).',
    steps: ['abbe', 'karapandzic', 'moberg', 'dedo-cruzado'] },
  { id: 'n9', number: 9, title: 'Suturas avanzadas', goal: 'Patrones que combinan lados, profundidades y bloqueos: esquina, Allgöwer-Donati, interrumpida, polea y dos fases.',
    steps: ['esquina-gillies', 'allgower-donati', 'intradermica-interrumpida', 'polea', 'parker-kerr'] },
  { id: 'n10', number: 10, title: 'Tendón y vaso', goal: 'Las figuras más exigentes del simulador: Kessler, Bunnell y la anastomosis término-terminal (solo geometría de pasadas).',
    steps: ['kessler', 'kessler-modificado', 'bunnell', 'anastomosis-tt'] },
];

export const PATH_STEP_IDS: string[] = LEARNING_PATH.flatMap((l) => l.steps);

/** Puntaje mínimo en cada modo para dar por logrado ese escalón. */
export const STAGE_MIN: Record<Mode, number> = { guiado: 60, practica: 70, evaluacion: 80 };
export const STAGE_LABEL = ['Sin empezar', 'Guiado listo', 'Práctica lista', 'Dominada'] as const;
export const NEXT_MODE: (Mode | null)[] = ['guiado', 'practica', 'evaluacion', null];

export interface PathAttempt { procedureId: string; mode: string; status: string; score: number | null; isExample?: boolean }

export interface StepProgress {
  id: string;
  /** 0 sin empezar · 1 guiado · 2 práctica · 3 dominada (evaluación aprobada). */
  stage: 0 | 1 | 2 | 3;
  best: Record<Mode, number | null>;
  attempts: number;
  /** Modo que toca practicar ahora; null si ya está dominada. */
  nextMode: Mode | null;
}
export interface LevelProgress { level: PathLevel; steps: StepProgress[]; mastered: number; total: number; complete: boolean }
export interface PathProgress {
  levels: LevelProgress[];
  mastered: number;
  total: number;
  /** Primer paso (en orden de la ruta) que aún no está dominado. */
  next: { levelId: string; procedureId: string; mode: Mode } | null;
}

/**
 * Calcula el avance. Reglas:
 * - solo cuentan intentos completados y reales (los intentos de ejemplo no cuentan, salvo que se pida);
 * - un escalón se logra con el puntaje mínimo de su modo (guiado 60, práctica 70, evaluación 80);
 * - aprobar la evaluación domina la técnica aunque no se hayan hecho los modos anteriores;
 * - la ruta recomienda, no bloquea: cualquier técnica se puede abrir en cualquier momento.
 */
export function computePathProgress(attempts: PathAttempt[], opts: { includeExample?: boolean } = {}): PathProgress {
  const rows = attempts.filter((a) => a.status === 'completado' && a.score !== null && (opts.includeExample || !a.isExample));
  const stepOf = (id: string): StepProgress => {
    const mine = rows.filter((a) => a.procedureId === id);
    const best: Record<Mode, number | null> = { guiado: null, practica: null, evaluacion: null };
    for (const a of mine) {
      const m = a.mode as Mode;
      if (m in best) best[m] = Math.max(best[m] ?? 0, a.score!);
    }
    const stage: 0 | 1 | 2 | 3 = (best.evaluacion ?? -1) >= STAGE_MIN.evaluacion ? 3 : (best.practica ?? -1) >= STAGE_MIN.practica ? 2 : (best.guiado ?? -1) >= STAGE_MIN.guiado ? 1 : 0;
    return { id, stage, best, attempts: mine.length, nextMode: NEXT_MODE[stage] };
  };
  const levels: LevelProgress[] = LEARNING_PATH.map((level) => {
    const steps = level.steps.map(stepOf);
    const mastered = steps.filter((s) => s.stage === 3).length;
    return { level, steps, mastered, total: steps.length, complete: mastered === steps.length };
  });
  let next: PathProgress['next'] = null;
  for (const l of levels) {
    const s = l.steps.find((x) => x.stage < 3);
    if (s) { next = { levelId: l.level.id, procedureId: s.id, mode: s.nextMode! }; break; }
  }
  return { levels, mastered: levels.reduce((n, l) => n + l.mastered, 0), total: PATH_STEP_IDS.length, next };
}
