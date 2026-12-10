import { describe, expect, it } from 'vitest';
import { LIBRARY, LIBRARY_COUNTS } from '../index';

describe('biblioteca de técnicas', () => {
  it('tiene 74 fichas: 55 interactivas (27 suturas y 28 colgajos) y 19 de catálogo (8 suturas y 11 colgajos)', () => {
    expect(LIBRARY_COUNTS).toMatchObject({ total: 74, interactive: 55, catalog: 19, suturasInteractive: 27, colgajosInteractive: 28, suturasCatalog: 8, colgajosCatalog: 11 });
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(74);
  });
  it('todo el contenido clínico empieza como pendiente y nada se marca validado', () => {
    expect(LIBRARY.every((e) => e.review === 'pendiente')).toBe(true);
  });
  it('cada ficha tiene descripción, pasos, notas y referencias (o "pendiente de revisión")', () => {
    for (const e of LIBRARY) {
      expect(e.description.length).toBeGreaterThan(10);
      expect(e.steps.length).toBeGreaterThan(0);
      expect(e.notes.length).toBeGreaterThan(0);
      expect(e.references.length).toBeGreaterThan(0);
    }
  });
  it('las fichas de catálogo explican por qué no hay simulador', () => {
    for (const e of LIBRARY.filter((x) => !x.interactive)) expect(e.catalogNote?.length ?? 0).toBeGreaterThan(10);
  });
});
