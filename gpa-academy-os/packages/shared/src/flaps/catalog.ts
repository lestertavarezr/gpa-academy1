import type { ReviewStatus } from '../common/types';

export type Difficulty = 'básica' | 'intermedia' | 'avanzada';

export interface FlapCatalogEntry {
  id: string;
  name: string;
  interactive: boolean;
  kind: string;
  specialty: string;
  region: string;
  difficulty: Difficulty;
  /** Estado de revisión por experto. Cambiar a 'aprobada' cuando el Dr. Lester valide la técnica. */
  revisionExperto: ReviewStatus;
  /** Para fichas de catálogo: por qué no se simula. */
  catalogNote?: string;
}

const PL = 'Cirugía plástica y reconstructiva';
const E = (id: string, name: string, kind: string, region: string, difficulty: Difficulty, specialty = PL): FlapCatalogEntry => ({ id, name, interactive: true, kind, specialty, region, difficulty, revisionExperto: 'pendiente' });
const C = (id: string, name: string, kind: string, region: string, difficulty: Difficulty, catalogNote: string, specialty = PL): FlapCatalogEntry => ({ id, name, interactive: false, kind, specialty, region, difficulty, revisionExperto: 'pendiente', catalogNote });

export const FLAP_CATALOG: FlapCatalogEntry[] = [
  // Ocho colgajos base
  E('limberg', 'Colgajo de Limberg', 'Colgajo de transposición romboidal', 'Cara y tronco', 'intermedia'),
  E('z-plastia', 'Z-plastia', 'Plastia en Z', 'Piel en general', 'básica'),
  E('avance', 'Colgajo de avance', 'Colgajo local de avance', 'Piel en general', 'básica'),
  E('rotacion', 'Colgajo de rotación', 'Colgajo local de rotación', 'Piel en general', 'intermedia'),
  E('transposicion', 'Colgajo de transposición', 'Colgajo local de transposición', 'Piel en general', 'intermedia'),
  E('v-y', 'Colgajo V-Y', 'Colgajo local de avance en isla', 'Piel en general', 'intermedia'),
  E('bilobulado', 'Colgajo bilobulado', 'Colgajo local de transposición', 'Nariz', 'avanzada'),
  E('o-z', 'Plastia O-Z', 'Colgajo local doble de rotación-avance', 'Cuero cabelludo y cara', 'intermedia'),
  // Añadidos interactivos
  E('dufourmentel', 'Colgajo de Dufourmentel', 'Colgajo romboidal de rotación', 'Cara y tronco', 'intermedia'),
  E('a-t', 'Plastia A-T', 'Dos colgajos de avance opuestos', 'Frente y mejilla', 'intermedia'),
  E('h-plastia', 'H-plastia', 'Dos colgajos de avance enfrentados', 'Frente y cuero cabelludo', 'intermedia'),
  E('y-v', 'Plastia Y-V', 'Plastia de avance (inversa de la V-Y)', 'Piel en general', 'intermedia'),
  E('z-cuatro', 'Z de cuatro colgajos', 'Plastia en Z modificada', 'Piel en general', 'avanzada'),
  E('z-oblicua', 'Z-plastia oblicua', 'Plastia en Z', 'Piel en general', 'intermedia'),
  E('abbe', 'Colgajo de Abbe', 'Colgajo de labio a labio', 'Labio', 'avanzada'),
  E('rieger', 'Colgajo de Rieger', 'Colgajo de rotación', 'Nariz', 'avanzada'),
  E('keystone', 'Colgajo en clave (keystone)', 'Colgajo de avance en isla', 'Tronco y extremidades', 'intermedia'),
  E('helice', 'Colgajo en hélice', 'Colgajo de rotación', 'Piel en general', 'avanzada'),
  E('moberg', 'Colgajo de Moberg', 'Colgajo de avance', 'Dedo', 'avanzada', 'Cirugía de la mano'),
  E('karapandzic', 'Colgajo de Karapandzic', 'Colgajo de avance-rotación', 'Labio', 'avanzada'),
  E('bipediculado', 'Colgajo bipediculado', 'Colgajo de avance', 'Piel en general', 'intermedia'),
  E('burow', 'Avance con triángulo de Burow', 'Colgajo local de avance', 'Piel en general', 'intermedia'),
  E('nasolabial', 'Colgajo nasolabial', 'Colgajo pediculado (interpolado)', 'Cara', 'avanzada'),
  E('banner', 'Colgajo en pendón', 'Colgajo de transposición', 'Nariz y cara', 'avanzada'),
  E('este-oeste', 'Colgajo este-oeste', 'Colgajo de avance bilateral', 'Cara', 'intermedia'),
  E('dedo-cruzado', 'Colgajo de dedo cruzado', 'Colgajo regional pediculado (dos tiempos)', 'Dedo', 'avanzada', 'Cirugía de la mano'),
  // Solo catálogo
  C('webster-30', 'Colgajo de Webster 30°', 'Colgajo de transposición romboidal modificado', 'Labio y cara', 'avanzada', 'La figura que tenía la ficha (un hexágono genérico) no reproducía el trazado de este colgajo: sin una construcción respaldada por una cita, no se simula.'),
  C('w-plastia', 'W-plastia', 'Resección en zigzag de una cicatriz', 'Cara', 'intermedia', 'Es una resección de triángulos alternos y no un desplazamiento de bloque: la figura rígida de la plataforma no la representa de forma honesta.'),
  C('frente-paramediano', 'Frontal paramediano', 'Colgajo regional pediculado (dos tiempos)', 'Nariz', 'avanzada', 'Requiere un pedículo vascular y un tiempo quirúrgico diferido que esta geometría rígida no representa de forma honesta.'),
  C('diep', 'DIEP', 'Colgajo libre perforante', 'Mama', 'avanzada', 'Colgajo libre con perforantes: la simulación geométrica plana no puede representarlo sin inventar perfusión.', 'Cirugía plástica y reconstructiva de mama'),
  C('tram', 'TRAM', 'Colgajo miocutáneo pediculado', 'Mama', 'avanzada', 'Colgajo miocutáneo: el músculo y su pedículo no se modelan.', 'Cirugía plástica y reconstructiva de mama'),
  C('note', 'Colgajo en nota (note flap)', 'Colgajo de transposición triangular', 'Cabeza y cuello', 'intermedia', 'Está descrito con medidas (lados de 1,5 y 1 diámetro del defecto, ángulo de 50–60°), pero falta acordar con el cirujano responsable cómo evaluar las marcas; por ahora no se simula.'),
  C('tenar', 'Tenar', 'Colgajo de la eminencia tenar', 'Dedo', 'avanzada', 'Colgajo de mano con inmovilización de dedo: no se modela.', 'Cirugía de la mano'),
  C('isla', 'Isla', 'Colgajo en isla', 'Piel en general', 'intermedia', 'Depende de un pedículo vascular que no se simula.'),
  C('linea-quebrada', 'Línea quebrada', 'Cierre en línea quebrada', 'Cara', 'intermedia', 'Se trata de un trazado de cicatriz, sin una construcción geométrica única que pueda evaluarse.'),
  C('z-cinco', 'Z de cinco colgajos', 'Plastia en Z modificada', 'Piel en general', 'avanzada', 'No hay una construcción geométrica citada que permita evaluar las marcas.'),
  C('mustarde', 'Mustardé', 'Colgajo de rotación', 'Párpado', 'avanzada', 'Colgajo palpebral: no se simulan el borde palpebral ni la lámina tarsal.', 'Oculoplástica'),
  C('glabelar', 'Glabelar', 'Colgajo local de la glabela', 'Frente', 'avanzada', 'No hay una construcción geométrica citada que permita evaluar las marcas.'),
  C('creciente', 'Creciente', 'Colgajo de avance', 'Nariz', 'intermedia', 'No hay una construcción geométrica citada que permita evaluar las marcas.'),
];

export const FLAP_INTERACTIVE_COUNT = FLAP_CATALOG.filter((f) => f.interactive).length;
export const FLAP_CATALOG_ONLY_COUNT = FLAP_CATALOG.filter((f) => !f.interactive).length;
