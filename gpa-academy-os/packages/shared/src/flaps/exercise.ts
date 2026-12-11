import type { Mode, Vec2 } from '../common/types';
import { clamp } from '../geometry/math';
import type { FlapParams } from './types';
import { getFlapModel } from './models';

export interface FlapSubmission { marks: Vec2[]; params?: FlapParams }

/** Parámetros efectivos: en evaluación el caso lo fija el modelo y se ignora lo que envíe el cliente. */
export function effectiveParams(id: string, mode: Mode, requested?: FlapParams): FlapParams {
  const m = getFlapModel(id);
  if (!m) return {};
  if (mode === 'evaluacion') return { ...m.evaluationParams };
  const p = { ...m.defaultParams };
  const allowed = m.caseDef(p).paramChoices?.angle;
  if (allowed && requested?.angle !== undefined && allowed.includes(requested.angle)) p.angle = requested.angle;
  return p;
}

/** Recorta y valida las marcas recibidas (números finitos dentro del área de trabajo). */
export function sanitizeMarks(raw: unknown, max: number): Vec2[] {
  if (!Array.isArray(raw)) return [];
  const out: Vec2[] = [];
  for (const r of raw.slice(0, max)) {
    const x = Number((r as { x?: unknown })?.x), y = Number((r as { y?: unknown })?.y);
    if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x: clamp(x, -80, 80), y: clamp(y, -80, 80) });
  }
  return out;
}
