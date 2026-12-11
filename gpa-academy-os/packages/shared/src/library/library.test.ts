import { describe, expect, it } from 'vitest';
import { FIGURE_FIT_NOTICE, LIBRARY, LIBRARY_BY_ID, LIBRARY_COUNTS } from '../index';

describe('biblioteca de técnicas', () => {
  it('tiene 74 fichas: 53 interactivas (27 suturas y 26 colgajos) y 21 de catálogo (8 suturas y 13 colgajos)', () => {
    expect(LIBRARY_COUNTS).toMatchObject({ total: 74, interactive: 53, catalog: 21, suturasInteractive: 27, colgajosInteractive: 26, suturasCatalog: 8, colgajosCatalog: 13 });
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

  // Revisión clínica: regresiones de contenido que se corrigieron y no deben volver.
  describe('revisión clínica del contenido', () => {
    const by = (id: string) => LIBRARY_BY_ID[id];
    it('Donati se presenta como el nombre del colchonero vertical, no como una variante distinta', () => {
      expect(by('donati').description).toMatch(/nombre con el que se conoce el colchonero vertical/);
      expect(by('donati').description).not.toMatch(/^Variante/);
    });
    it('Connell se describe como sutura que atraviesa todas las capas (a diferencia de Lembert y Cushing)', () => {
      expect(by('connell').description).toMatch(/todas las capas/);
      expect(by('connell').notes.join(' ')).not.toMatch(/Sin mucosa/);
    });
    it('Y-V se describe como la inversa de la V-Y y no como un avance en isla genérico', () => {
      expect(by('y-v').description).toMatch(/inversa de la V-Y/);
      expect(by('y-v').kind).not.toBe('Avance en isla');
    });
    it('la W-plastia y el Webster 30° ya no son interactivos: su figura no los representaba', () => {
      for (const id of ['w-plastia', 'webster-30']) { expect(by(id).interactive, id).toBe(false); expect(by(id).catalogNote, id).toBeTruthy(); }
    });
    it('los colgajos de comparación con una figura avisan de lo que son; los construidos por reglas no', () => {
      const fit = LIBRARY.filter((e) => e.module === 'colgajos' && e.interactive && e.notes[0] === FIGURE_FIT_NOTICE).map((e) => e.id);
      expect(fit).toContain('dufourmentel');
      expect(fit).toContain('karapandzic');
      for (const id of ['limberg', 'z-plastia', 'avance', 'rotacion', 'transposicion', 'v-y', 'bilobulado', 'o-z', 'z-oblicua', 'z-cuatro']) expect(fit, id).not.toContain(id);
      expect(fit).toHaveLength(16);
    });
    it('el Kessler modificado no cita como propia la referencia del Kessler original', () => {
      expect(by('kessler-modificado').references[0]).toMatch(/pendiente de verificación/);
    });
    it('ninguna ficha se presenta como validada y todas tienen al menos una referencia o su aviso de pendiente', () => {
      for (const e of LIBRARY) { expect(e.review, e.id).toBe('pendiente'); expect(e.references.length, e.id).toBeGreaterThan(0); }
    });
    it('el nudo y el punto simple aclaran que las vueltas son las características y no un recuento clínico', () => {
      expect(by('nudo').notes.join(' ')).toMatch(/no es un recuento clínico/);
      expect(by('punto-simple').notes.join(' ')).toMatch(/se añaden vueltas según el material/);
    });
  });
});
