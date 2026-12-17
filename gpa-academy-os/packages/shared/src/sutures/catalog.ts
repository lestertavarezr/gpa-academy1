import type { ReviewStatus } from '../common/types';
import type { Difficulty } from '../flaps/catalog';

export interface SutureCatalogEntry {
  id: string; name: string; interactive: boolean; kind: string; specialty: string; region: string; difficulty: Difficulty;
  /** Estado de revisión por experto. Cambiar a 'aprobada' cuando el Dr. Lester valide la técnica. */
  revisionExperto: ReviewStatus;
  catalogNote?: string;
}
const GEN = 'Cirugía general', PL = 'Cirugía plástica y reconstructiva', HAND = 'Cirugía de la mano', VASC = 'Cirugía vascular', DIG = 'Cirugía general y digestiva';
const E = (id: string, name: string, kind: string, specialty: string, region: string, difficulty: Difficulty): SutureCatalogEntry => ({ id, name, interactive: true, kind, specialty, region, difficulty, revisionExperto: 'pendiente' });
const C = (id: string, name: string, kind: string, specialty: string, region: string, difficulty: Difficulty, catalogNote: string): SutureCatalogEntry => ({ id, name, interactive: false, kind, specialty, region, difficulty, revisionExperto: 'pendiente', catalogNote });

export const SUTURE_CATALOG: SutureCatalogEntry[] = [
  E('punto-simple', 'Punto simple', 'Sutura interrumpida', GEN, 'Piel', 'básica'),
  E('continua', 'Sutura continua', 'Sutura continua', GEN, 'Piel', 'básica'),
  E('colchonero-vertical', 'Colchonero vertical', 'Sutura de colchonero', PL, 'Piel', 'intermedia'),
  E('colchonero-horizontal', 'Colchonero horizontal', 'Sutura de colchonero', PL, 'Piel', 'intermedia'),
  E('donati', 'Donati', 'Sutura de colchonero', PL, 'Piel', 'intermedia'),
  E('intradermica', 'Intradérmica', 'Sutura intradérmica', PL, 'Piel', 'intermedia'),
  E('continua-bloqueante', 'Continua bloqueante', 'Sutura continua', GEN, 'Piel', 'intermedia'),
  E('nudo', 'Nudo', 'Nudo', GEN, 'General', 'básica'),
  E('lejos-lejos-cerca-cerca', 'Lejos-lejos, cerca-cerca', 'Sutura de colchonero', PL, 'Piel', 'intermedia'),
  E('esquina-gillies', 'Punto de esquina de Gillies', 'Sutura de esquina', PL, 'Piel', 'avanzada'),
  E('allgower-donati', 'Allgöwer-Donati', 'Sutura de colchonero', PL, 'Piel', 'avanzada'),
  E('colchonero-horizontal-continuo', 'Colchonero horizontal continuo', 'Sutura de colchonero', PL, 'Piel', 'intermedia'),
  E('intradermica-interrumpida', 'Intradérmica interrumpida', 'Sutura intradérmica', PL, 'Piel', 'avanzada'),
  E('dermica-profunda', 'Dérmica profunda', 'Sutura dérmica', PL, 'Piel', 'intermedia'),
  E('bolsa-tabaco', 'Bolsa de tabaco', 'Sutura circular', DIG, 'Abdomen', 'intermedia'),
  E('ocho', 'Punto en ocho', 'Sutura interrumpida', GEN, 'Piel', 'intermedia'),
  E('lembert', 'Lembert', 'Sutura de inversión', DIG, 'Abdomen', 'intermedia'),
  E('cushing', 'Cushing', 'Sutura de inversión', DIG, 'Abdomen', 'intermedia'),
  E('connell', 'Connell', 'Sutura de inversión', DIG, 'Abdomen', 'intermedia'),
  E('parker-kerr', 'Parker-Kerr', 'Cierre en dos fases', DIG, 'Abdomen', 'avanzada'),
  E('continua-aberdeen', 'Continua con Aberdeen', 'Sutura continua', GEN, 'Piel', 'intermedia'),
  E('retencion', 'Retención', 'Sutura de tensión', GEN, 'Pared abdominal', 'intermedia'),
  E('polea', 'Polea', 'Sutura de tensión', PL, 'Piel', 'avanzada'),
  E('kessler', 'Kessler', 'Sutura de tendón', HAND, 'Mano', 'avanzada'),
  E('kessler-modificado', 'Kessler modificado', 'Sutura de tendón', HAND, 'Mano', 'avanzada'),
  E('bunnell', 'Bunnell', 'Sutura de tendón', HAND, 'Mano', 'avanzada'),
  E('anastomosis-tt', 'Anastomosis término-terminal', 'Anastomosis', VASC, 'Vaso', 'avanzada'),
  C('lejos-cerca-cerca-lejos', 'Lejos-cerca, cerca-lejos', 'Sutura de colchonero', PL, 'Piel', 'intermedia', 'No hay una diferencia geométrica respaldada por una cita frente al colchonero vertical que permita evaluar las marcas.'),
  C('anastomosis-tl', 'Anastomosis término-lateral', 'Anastomosis', VASC, 'Vaso', 'avanzada', 'No hay arteriotomía en el modelo: no se puede simular de forma honesta.'),
  C('cremallera', 'Cremallera', 'Sutura continua', GEN, 'Piel', 'intermedia', 'Remite a la continua bloqueante, que sí es interactiva.'),
  C('nudo-instrumental', 'Nudo instrumental', 'Nudo', GEN, 'General', 'básica', 'El gesto con instrumental no se simula.'),
  C('nudo-una-mano', 'Nudo con una mano', 'Nudo', GEN, 'General', 'básica', 'El gesto de la mano no se simula.'),
  C('nudo-dos-manos', 'Nudo con dos manos', 'Nudo', GEN, 'General', 'básica', 'El gesto de las manos no se simula.'),
  C('nudo-deslizante', 'Nudo deslizante', 'Nudo', GEN, 'General', 'avanzada', 'El deslizamiento del nudo requeriría fricción y tensión que el modelo no tiene.'),
  C('nudo-corredizo', 'Nudo corredizo', 'Nudo', GEN, 'General', 'avanzada', 'El deslizamiento del nudo requeriría fricción y tensión que el modelo no tiene.'),
];
