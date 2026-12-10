import { describe, expect, it } from 'vitest';
import { applyToPoly } from './types';
import { FLAP_MODELS } from './models';
import type { Vec2 } from '../geometry/math';

/** Todo lo que el estudiante debe ver (defecto, marcas de referencia, incisiones y piezas en su posición final) cabe en la vista del plano. */
describe('encuadre de los colgajos', () => {
  for (const m of Object.values(FLAP_MODELS)) {
    const angles = m.caseDef(m.defaultParams).paramChoices?.angle ?? [undefined];
    for (const a of angles) {
      it(`${m.id}${a ? ` (${a}°)` : ''} cabe en la vista`, () => {
        const p = a ? { ...m.defaultParams, angle: a } : m.defaultParams;
        const def = m.caseDef(p);
        const marks = m.referenceMarks(p);
        const d = m.design(marks, p)!;
        const pts: Vec2[] = [...def.defect, ...marks, ...d.incisions.flat(), ...d.pieces.flatMap((q) => [...q.poly, ...applyToPoly(q.poly, q.transform, 1)])];
        const { cx, cy, half } = def.view;
        const worst = Math.max(...pts.map((q) => Math.max(Math.abs(q.x - cx), Math.abs(q.y - cy))));
        expect(worst, `extensión ${worst.toFixed(1)} vs mitad de vista ${half}`).toBeLessThanOrEqual(half - 1);
      });
    }
  }
});
