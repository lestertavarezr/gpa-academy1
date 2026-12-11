import type { KnotKind, KnotTurn } from './types';

export const KNOT_LABEL: Record<KnotKind, string> = { square: 'Nudo cuadrado', surgeon: 'Nudo del cirujano', aberdeen: 'Nudo de Aberdeen' };
export const KNOT_TURNS: Record<KnotKind, number> = { square: 2, surgeon: 2, aberdeen: 3 };

export interface KnotCheck { ok: boolean; grandma: boolean; turnsOk: boolean; message: string }

/**
 * Nudo cuadrado: dos vueltas simples de sentido opuesto.
 * Nudo del cirujano: una vuelta doble y luego una simple de sentido contrario.
 * Repetir el sentido es un nudo de abuela y no acredita el control.
 */
export function checkKnot(kind: KnotKind, turns: KnotTurn[]): KnotCheck {
  const need = KNOT_TURNS[kind];
  const turnsOk = turns.length === need;
  if (kind === 'aberdeen') {
    const ok = turns.length >= need && turns.slice(0, need).every((t) => t.kind === 'bucle');
    return { ok, grandma: false, turnsOk, message: ok ? 'Tres bucles didácticos completados.' : 'El nudo de Aberdeen se registra con tres bucles.' };
  }
  const [a, b] = turns;
  if (!a || !b) return { ok: false, grandma: false, turnsOk, message: `Faltan vueltas: el ${KNOT_LABEL[kind].toLowerCase()} lleva ${need}.` };
  const first = kind === 'surgeon' ? 'doble' : 'simple';
  if (a.kind !== first || b.kind !== 'simple') {
    return { ok: false, grandma: false, turnsOk, message: kind === 'surgeon' ? 'El nudo del cirujano empieza con una vuelta doble y sigue con una simple.' : 'El nudo cuadrado son dos vueltas simples.' };
  }
  if (a.dir === b.dir) return { ok: false, grandma: true, turnsOk, message: 'Repetir el sentido forma un nudo de abuela: no acredita el control.' };
  return { ok: true, grandma: false, turnsOk, message: `${KNOT_LABEL[kind]} correcto.` };
}
