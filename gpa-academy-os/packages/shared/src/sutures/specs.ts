import { polar, referencePass } from './geometry';
import type { KnotKind, PassSpec, SutureSpec, SutureSubmission } from './types';

const P = (x: number, dir: 1 | -1, cross: boolean, dEntry: number, dExit: number, depth: number, angle: number, dx = 0, loop = false): PassSpec => ({ x, dx, dir, cross, dEntry, dExit, depth, angle, loop });
const run = (xs: number[], mk: (x: number, i: number) => PassSpec): PassSpec[] => xs.map(mk);

const S = (id: string, o: Partial<SutureSpec> & { passes: PassSpec[]; instruction: string; hint: string }): SutureSpec => ({
  id, layout: 'line', knot: 'square', approach: true, ...o,
});

const vertical = [P(-10, 1, true, 9, 9, 5, 90), P(-10, -1, true, 3, 3, 2, 60), P(10, 1, true, 9, 9, 5, 90), P(10, -1, true, 3, 3, 2, 60)];
const kessler = [P(-8, 1, true, 10, 10, 2, 90), P(-8, -1, false, 10, 10, 2, 90, 6, true), P(-2, -1, true, 10, 10, 2, 90), P(-2, 1, false, 10, 10, 2, 90, 6, true)];
const lembert = [P(-10, 1, false, 8, 2, 2, 90), P(-10, -1, false, 2, 8, 2, 90), P(10, 1, false, 8, 2, 2, 90), P(10, -1, false, 2, 8, 2, 90)];

export const SUTURE_SPECS: Record<string, SutureSpec> = Object.fromEntries([
  S('punto-simple', { passes: run([-15, -5, 5, 15], (x) => P(x, 1, true, 5, 5, 3, 90)), instruction: 'Cuatro puntos simples que cruzan la herida, simétricos y equidistantes, y un nudo cuadrado.', hint: 'Entra a 5 mm del borde, sal a 5 mm del borde opuesto, con 10 mm entre puntos. Después acerca los bordes y haz las dos vueltas del nudo en sentido opuesto.' }),
  S('continua', { passes: run([-16, -8, 0, 8, 16], (x) => P(x, 1, true, 5, 5, 3, 70)), instruction: 'Cinco pasadas en serie a lo largo de la herida y un nudo cuadrado al final.', hint: 'Cinco cruces a 5 mm del borde, con 8 mm entre pasadas, siempre entrando por el mismo lado.' }),
  S('colchonero-vertical', { passes: vertical, instruction: 'Dos puntos de colchonero vertical: por cada punto, primero la pasada alejada y profunda, después la cercana y superficial.', hint: 'Pasada lejana a 9 mm del borde y 5 mm de profundidad (de un lado al otro); regreso a 3 mm del borde y 2 mm de profundidad.' }),
  S('colchonero-horizontal', { passes: [P(-12, 1, true, 5, 5, 3, 90), P(-6, -1, true, 5, 5, 3, 90), P(6, 1, true, 5, 5, 3, 90), P(12, -1, true, 5, 5, 3, 90)], instruction: 'Dos puntos de colchonero horizontal: ida y regreso con las dos pasadas a distancia parecida del borde.', hint: 'Cada punto cruza la herida en ida y vuelve en regreso 6 mm más allá, a 5 mm del borde en las dos pasadas.' }),
  S('donati', { passes: vertical, instruction: 'Punto de Donati: usa la misma figura que el colchonero vertical (no se inventa otra medida).', hint: 'Misma geometría que el colchonero vertical: lejos y profundo primero, cerca y superficial después.' }),
  S('intradermica', { passes: run([-15, -9, -3, 3, 9], (x, i) => P(x, i % 2 === 0 ? 1 : -1, false, 2.5, 2.5, 1.2, 30, 6)), instruction: 'Cinco pasadas del mismo lado del borde, alternando el lado, con arco bajo.', hint: 'Cada pasada entra y sale del mismo lado, a 2,5 mm del borde y 6 mm de recorrido; la siguiente cambia de lado. Arco bajo: profundidad 1,2 mm.' }),
  S('continua-bloqueante', { passes: run([-16, -8, 0, 8, 16], (x, i) => P(x, 1, true, 5, 5, 3, 70, 0, i < 4)), instruction: 'Continua bloqueante: pasada y, salvo la última, un paso explícito de "pasar por el bucle".', hint: 'Tras cada pasada (menos la última) marca el bucle antes de seguir con la siguiente.' }),
  S('nudo', { passes: [], knot: 'surgeon', knotChoice: true, approach: false, instruction: 'Solo vueltas: registra el nudo en orden.', hint: 'Nudo cuadrado: dos vueltas simples de sentido opuesto. Nudo del cirujano: una vuelta doble y una simple de sentido contrario.' }),
  S('lejos-lejos-cerca-cerca', { passes: vertical, instruction: 'Lejos-lejos, cerca-cerca: misma figura que el colchonero vertical.', hint: 'Dos pasadas lejanas y profundas seguidas de dos cercanas y superficiales, como en el colchonero vertical.' }),
  S('esquina-gillies', { passes: [P(-6, 1, true, 6, 6, 3, 90), P(0, -1, false, 2, 2, 1.5, 45, 6), P(6, 1, true, 6, 6, 3, 90)], instruction: 'Punto de esquina de Gillies: la pasada central no cruza la superficie.', hint: 'Dos pasadas cruzan la herida a 6 mm del borde; la central queda del mismo lado (a 2 mm del borde, 1,5 mm de profundidad).' }),
  S('allgower-donati', { passes: [P(-10, 1, true, 9, 9, 5, 90), P(-10, -1, false, 3, 3, 2, 45, 4), P(10, 1, true, 9, 9, 5, 90), P(10, -1, false, 3, 3, 2, 45, 4)], instruction: 'Allgöwer-Donati: la segunda pasada de cada punto queda del mismo lado.', hint: 'Pasada lejana que cruza; la segunda, superficial y cercana, entra y sale del mismo lado.' }),
  S('colchonero-horizontal-continuo', { passes: run([-15, -10, -5, 0, 5, 10], (x, i) => P(x, i % 2 === 0 ? 1 : -1, true, 5, 5, 3, 90)), instruction: 'Colchonero horizontal continuo: tres pares de ida y regreso.', hint: 'Seis cruces a 5 mm del borde, 5 mm entre pasadas, alternando el lado de entrada.' }),
  S('intradermica-interrumpida', { passes: [P(-10, 1, false, 2.5, 2.5, 1.2, 30, 5), P(-10, -1, false, 2.5, 2.5, 1.2, 30, 5), P(10, 1, false, 2.5, 2.5, 1.2, 30, 5), P(10, -1, false, 2.5, 2.5, 1.2, 30, 5)], instruction: 'Intradérmica interrumpida: dos puntos, cada uno con una pasada por lado (la figura no tiene dermis histológica).', hint: 'Cada pasada entra y sale del mismo lado a 2,5 mm del borde y 5 mm de recorrido, con arco bajo.' }),
  S('dermica-profunda', { passes: [P(-10, 1, false, 4, 4, 4, 45, 5), P(-10, -1, false, 4, 4, 4, 45, 5), P(10, 1, false, 4, 4, 4, 45, 5), P(10, -1, false, 4, 4, 4, 45, 5)], instruction: 'Dérmica profunda: dos puntos con una pasada por lado, más profunda que la intradérmica (sin dermis histológica).', hint: 'Cada pasada del mismo lado a 4 mm del borde y 4 mm de profundidad del modelo.' }),
  S('bolsa-tabaco', { layout: 'circle', passes: Array.from({ length: 6 }, (_, i) => P(i * 60, 1, false, 0, 0, 2, 60)), approach: false, circle: { radius: 8, step: 60, arc: 35 }, instruction: 'Bolsa de tabaco sobre el círculo de 16 mm de la figura: seis pasadas tangenciales (no frunce).', hint: 'Seis pasadas sobre el círculo de 8 mm de radio, separadas 60°, cada una de unos 35° de arco.' }),
  S('ocho', { passes: [P(-5, 1, true, 6, 6, 3, 90, 10), P(5, 1, true, 6, 6, 3, 90, -10)], crossings: 1, instruction: 'Punto en ocho: dos pasadas que cruzan la herida y cuyos segmentos se cruzan sobre la superficie.', hint: 'La primera va en diagonal de un lado al otro; la segunda sale del mismo lado en el extremo opuesto y regresa en diagonal, cruzando la primera.' }),
  S('lembert', { passes: lembert, instruction: 'Lembert: pasadas del mismo lado que se acercan al borde, alternando el lado (figura sin luz).', hint: 'Cada pasada entra a 8 mm del borde y sale a 2 mm del mismo borde; la siguiente cambia de lado.' }),
  S('cushing', { passes: [P(-12, 1, false, 8, 2, 2, 90), P(-12, -1, false, 2, 8, 2, 90), P(0, 1, false, 8, 2, 2, 90), P(0, -1, false, 2, 8, 2, 90), P(12, 1, false, 8, 2, 2, 90), P(12, -1, false, 2, 8, 2, 90)], instruction: 'Cushing: usa la figura de Lembert, en continua (sin luz).', hint: 'Tres repeticiones de la figura de Lembert separadas 12 mm.' }),
  S('connell', { passes: run([-12, -4, 4, 12], (x) => P(x, 1, true, 6, 6, 3, 90, 3)), instruction: 'Connell: cuatro pasadas que cruzan la herida (sin mucosa).', hint: 'Cuatro cruces a 6 mm del borde, 8 mm entre pasadas y 3 mm de desvío a lo largo de la herida.' }),
  S('parker-kerr', { passes: [...run([-10, 0, 10], (x) => P(x, 1, true, 3, 3, 2, 90)), ...run([10, 0, -10], (x) => P(x, 1, true, 7, 7, 4, 90))], instruction: 'Parker-Kerr: dos fases en el orden de las pasadas: primero la fila cercana, luego la lejana.', hint: 'Fase 1: tres cruces a 3 mm del borde (2 mm de profundidad). Fase 2: tres cruces a 7 mm del borde (4 mm), en orden inverso.' }),
  S('continua-aberdeen', { passes: run([-16, -8, 0, 8, 16], (x) => P(x, 1, true, 5, 5, 3, 70)), knot: 'aberdeen', instruction: 'Continua con nudo de Aberdeen: cinco pasadas y tres bucles didácticos (no un recuento clínico).', hint: 'Cinco cruces a 5 mm del borde y, al final, tres bucles seguidos.' }),
  S('retencion', { passes: run([-10, 0, 10], (x) => P(x, 1, true, 18, 18, 6, 90)), instruction: 'Retención: tres puntos grandes. Los 10 mm entre puntos y los 18 mm al borde son de la figura.', hint: 'Cruces a 18 mm del borde, con 10 mm entre puntos y 6 mm de profundidad del modelo.' }),
  S('polea', { passes: [P(0, 1, true, 8, 8, 4, 90), P(0, -1, true, 3, 3, 2, 60)], instruction: 'Polea: un par lejos-cerca (sin ventaja mecánica).', hint: 'Una pasada lejana a 8 mm y una cercana a 3 mm, regresando por el lado opuesto.' }),
  S('kessler', { passes: kessler, tissue: 'tendon', instruction: 'Kessler sobre un tendón seccionado: cruces y bloqueos en la figura, con los dos cabos que se acercan al final.', hint: 'Cruces a 10 mm del borde alternados con pasadas del mismo lado que se bloquean: marca el bucle tras cada pasada del mismo lado.' }),
  S('kessler-modificado', { passes: kessler, tissue: 'tendon', instruction: 'Kessler modificado sobre un tendón seccionado: no cambia la figura del Kessler.', hint: 'La misma figura del Kessler; no se inventa una diferencia geométrica.' }),
  S('bunnell', { passes: [P(-10, 1, true, 8, 8, 2, 90, 8), P(-2, 1, true, 8, 8, 2, 90, -8), P(2, 1, true, 8, 8, 2, 90, 8), P(10, 1, true, 8, 8, 2, 90, -8)], crossings: 2, instruction: 'Bunnell: cuatro pasadas diagonales que forman dos cruces (sin tendón).', hint: 'Dos pares de diagonales: cada par se cruza sobre la superficie.' }),
  S('anastomosis-tt', { passes: run([-9, -3, 3, 9], (x) => P(x, 1, true, 2, 2, 1, 90)), instruction: 'Anastomosis término-terminal: bordes enfrentados con cuatro puntos (sin flujo).', hint: 'Cuatro cruces a 2 mm del borde, 6 mm entre puntos, 1 mm de profundidad del modelo.' }),
] .map((s) => [s.id, s]));

export const referenceKnot = (kind: KnotKind) => {
  if (kind === 'aberdeen') return [{ kind: 'bucle', dir: 1 }, { kind: 'bucle', dir: 1 }, { kind: 'bucle', dir: 1 }] as const;
  if (kind === 'surgeon') return [{ kind: 'doble', dir: 1 }, { kind: 'simple', dir: -1 }] as const;
  return [{ kind: 'simple', dir: 1 }, { kind: 'simple', dir: -1 }] as const;
};

/** Entrega de referencia (puntaje 100): se usa para pruebas y para la superposición "Comparar". */
export function referenceSubmission(spec: SutureSpec, knot: KnotKind = spec.knot): SutureSubmission {
  const passes = spec.layout === 'circle' && spec.circle
    ? spec.passes.map((_, i) => ({ entry: polar(spec.circle!.radius, i * spec.circle!.step), exit: polar(spec.circle!.radius, i * spec.circle!.step + spec.circle!.arc), angle: spec.passes[i].angle, depth: spec.passes[i].depth }))
    : spec.passes.map(referencePass);
  return {
    passes,
    loops: spec.passes.map((p, i) => (p.loop ? i : -1)).filter((i) => i >= 0),
    approach: spec.approach ? 6 : null,
    knot: referenceKnot(knot).map((t) => ({ ...t })),
  };
}
