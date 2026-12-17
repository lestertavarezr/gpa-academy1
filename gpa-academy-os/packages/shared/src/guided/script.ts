import { deg } from '../geometry/math';
import type { FlapCaseDef, FlapDesign } from '../flaps/types';

export type GuidedTool = 'explore' | 'scalpel' | 'forceps' | 'suture';
export type GuidedPhase = 'plan' | 'incision' | 'transposicion' | 'cierre';
export type GuidedKind = 'caso' | 'plan' | 'incision' | 'levantar' | 'transponer' | 'cerrar' | 'suturar' | 'control';

export const PHASE_LABEL: Record<GuidedPhase, string> = { plan: 'Plan', incision: 'Incisión', transposicion: 'Transposición', cierre: 'Cierre' };
export const TOOL_LABEL: Record<GuidedTool, string> = { explore: 'Explorar', scalpel: 'Bisturí', forceps: 'Pinzas', suture: 'Sutura' };

export interface GuidedStep {
  id: string;
  kind: GuidedKind;
  phase: GuidedPhase;
  tool: GuidedTool;
  eyebrow: string;
  title: string;
  text: string;
  /** Por qué importa este paso (texto breve, revisión clínica pendiente). */
  why: string;
  /** Etiqueta de la barra de avance (si el paso tiene gesto). */
  progressLabel?: string;
  /** Etapa del plan sobre el modelo: 0 campo, 1 marcas, 2 contornos. */
  planStage?: 0 | 1 | 2;
  /** Texto del botón principal (pasos sin gesto). */
  button?: string;
}

export interface QuickCheck { question: string; options: { text: string; correct: boolean; feedback: string }[] }

const WHY_PENDING = ' (Texto didáctico; revisión por experto pendiente.)';

export function buildGuidedScript(def: FlapCaseDef, design: FlapDesign, stitchCount: number, donorOpen = false): GuidedStep[] {
  const t0 = design.pieces[0]?.transform;
  const many = design.pieces.length > 1;
  const rotates = t0?.kind === 'rotate';
  const swing = rotates && t0 ? Math.abs(Math.round(deg(t0.angle))) : 0;
  const pieceNames = design.pieces.map((p) => p.label).join(', ');
  // Z-plastia: dos colgajos que cambian de lado (cada uno gira alrededor de su propio punto) y un lecho que se deforma.
  const zLike = !!design.skin;
  const moveVerb = rotates ? 'giro' : def.indicator === 'avance' ? 'avance' : 'desplazamiento';
  const cerrar: GuidedStep[] = donorOpen ? [{ id: 'cerrar', kind: 'cerrar', phase: 'cierre', tool: 'forceps', eyebrow: 'PINZAS · APROXIMAR', title: 'Cierra el defecto donante', text: 'Donde estaba el colgajo queda piel abierta. Sujeta los bordes y arrástralos hacia la línea central hasta que se toquen: el defecto donante se cierra de forma primaria y después se sutura. Suelta para pausar.', why: `No debe quedar piel abierta: el defecto secundario se aproxima y se cierra por planos. Según la referencia, la mayor tensión de cierre suele estar en este defecto; aquí se simplifica y no se modelan la deformidad residual ni el injerto.${WHY_PENDING}`, progressLabel: 'Bordes aproximados' }] : [];
  return [
    { id: 'caso', kind: 'caso', phase: 'plan', tool: 'explore', eyebrow: 'EL CASO', title: def.title, text: def.instruction, why: `Antes de cortar se entiende el problema que resuelve la técnica y qué se pide marcar.${WHY_PENDING}`, button: 'Empezar el plan' },
    { id: 'plan-1', kind: 'plan', phase: 'plan', tool: 'explore', eyebrow: 'PLAN · 1 / 3', title: 'Reconoce el campo', text: 'Sobre el modelo se proyectan las referencias fijas del caso: el defecto, el eje o el pivote. Gira la vista si quieres verlas desde otro ángulo.', why: `Las referencias fijas condicionan todo el diseño: el colgajo se traza a partir de ellas.${WHY_PENDING}`, planStage: 0, button: 'Ver las marcas' },
    { id: 'plan-2', kind: 'plan', phase: 'plan', tool: 'explore', eyebrow: 'PLAN · 2 / 3', title: 'Marcas del diseño', text: `Marcas de referencia: ${def.markLabels.join('; ')}. ${def.hint}`, why: `Las marcas son los puntos que definen la geometría; en el modo clásico las colocas tú y se mide su precisión.${WHY_PENDING}`, planStage: 1, button: 'Ver los contornos' },
    { id: 'plan-3', kind: 'plan', phase: 'plan', tool: 'explore', eyebrow: 'PLAN · 3 / 3', title: 'Contornos y línea de incisión', text: `Los contornos celestes son ${many ? 'los colgajos' : 'el colgajo'} que se ${many ? 'levantarán' : 'levantará'} (${pieceNames}). La línea oscura discontinua es la incisión que vas a trazar${zLike ? ': el miembro central y los dos laterales forman la Z' : ''}.`, why: `Ver el contorno completo antes de cortar evita improvisar sobre el tejido.${WHY_PENDING}`, planStage: 2, button: 'Empezar la incisión' },
    { id: 'incision', kind: 'incision', phase: 'incision', tool: 'scalpel', eyebrow: 'BISTURÍ · INCISIÓN', title: 'Traza la incisión', text: 'Mantén pulsado cerca del punto de inicio y sigue la línea, también a través de los ángulos. Se admiten pequeñas desviaciones a cada lado; no se pide precisión de píxel. Suelta para pausar.', why: `La incisión define los bordes del ${many ? 'colgajo' : 'colgajo'}. La profundidad y el plano de disección dependen del caso real; aquí se dan por supuestos.${WHY_PENDING}`, progressLabel: 'Incisión' },
    { id: 'levantar', kind: 'levantar', phase: 'transposicion', tool: 'forceps', eyebrow: 'PINZAS · LEVANTAR', title: many ? 'Levanta los colgajos' : 'Levanta el colgajo', text: `Sujeta ${many ? 'un colgajo' : 'el colgajo'} y arrástralo hacia arriba. Suelta para pausar o arrastra hacia abajo para volver a bajarlo. La disección profunda se da por hecha.`, why: `El colgajo se separa del plano profundo pero conserva su zona de unión. La irrigación y los planos reales no están modelados.${WHY_PENDING}`, progressLabel: 'Colgajo levantado' },
    { id: 'transponer', kind: 'transponer', phase: 'transposicion', tool: 'forceps', eyebrow: `PINZAS · ${moveVerb.toUpperCase()}`, title: zLike ? 'Transpón los colgajos' : rotates ? (many ? 'Gira los colgajos' : 'Gira el colgajo') : (many ? 'Desliza los colgajos' : 'Desliza el colgajo'), text: zLike ? `Sujeta el colgajo A o el B y llévalo a su nuevo lugar (${swing}° de giro cada uno): se mueven los dos a la vez y cambian de lado. La rama de uno queda unida a la del otro, la piel vecina se estira en el sentido del eje original (la cicatriz se alarga) y se acorta en el otro. Suelta para pausar; arrastra hacia atrás para deshacerlo.` : rotates ? `Sujeta ${many ? 'un colgajo' : 'el colgajo'} y llévalo alrededor del punto de giro (${swing}°). Suelta para pausar; arrastra hacia atrás para deshacer el giro.` : `Sujeta ${many ? 'un colgajo' : 'el colgajo'} y llévalo hacia el defecto siguiendo la flecha dorada. Suelta para pausar; arrastra hacia atrás para deshacerlo.`, why: zLike ? `En la Z-plastia los dos colgajos se intercambian: cada uno ocupa el lecho del otro y el eje de la cicatriz gira (a 60°, queda perpendicular al original). La elasticidad de la piel vecina permite el cambio; aquí se dibuja como un esquema y no se modela la tensión real.${WHY_PENDING}` : `El movimiento debe llevar el colgajo a su sitio sin estirar ni torcer su base. La tensión real del tejido no se simula.${WHY_PENDING}`, progressLabel: rotates ? 'Giro' : def.indicator === 'avance' ? 'Avance' : 'Desplazamiento' },
    ...cerrar,
    { id: 'suturar', kind: 'suturar', phase: 'cierre', tool: 'suture', eyebrow: 'SUTURA · CIERRE', title: donorOpen ? 'Sutura el colgajo y el cierre' : 'Fija con puntos', text: `Haz clic en cada punto numerado, en orden (${stitchCount} puntos).${donorOpen ? ' Incluye la línea donde se cerró el defecto donante: no debe quedar piel abierta.' : ''} Cada punto aproxima los bordes sin tensión excesiva.`, why: `Los puntos aproximan los bordes sin tensión excesiva. El orden y la separación son ilustrativos, no una pauta de cierre.${WHY_PENDING}`, progressLabel: 'Puntos colocados' },
    { id: 'control', kind: 'control', phase: 'cierre', tool: 'forceps', eyebrow: 'REVISIÓN', title: 'Revisa el resultado', text: 'Arrastra el colgajo con las pinzas para verlo moverse de ida y vuelta, o pulsa «Explorar» para girar la vista. Después responde la pregunta de comprobación o pasa al modo clásico para diseñar tú mismo la técnica.', why: `Revisar el resultado desde varios ángulos es parte del método. Este recorrido es una práctica guiada sin puntuación.${WHY_PENDING}`, button: 'Terminar' },
  ];
}

/** Preguntas de comprobación (solo donde hay texto ya cubierto por la ficha de la técnica). */
export function quickCheckFor(id: string): QuickCheck | null {
  if (id === 'z-plastia') return {
    question: '¿Qué efecto tiene aumentar el ángulo de las ramas de 30° a 60°?',
    options: [
      { text: 'Aumenta el alargamiento teórico de la cicatriz.', correct: true, feedback: 'Correcto: con ramas iguales al eje, el factor teórico crece con el ángulo (≈ ×1,24 a 30° y ≈ ×1,73 a 60° en esta figura).' },
      { text: 'Disminuye el alargamiento; la cicatriz se acorta.', correct: false, feedback: 'No: el factor derivado crece al abrir el ángulo. Compruébalo cambiando el ángulo en el plan.' },
    ],
  };
  if (id === 'rotacion') return {
    question: '¿Qué mantiene el colgajo de rotación mientras gira alrededor del pivote?',
    options: [
      { text: 'Su base, que permanece unida al tejido vecino.', correct: true, feedback: 'Correcto: el colgajo gira sobre el pivote sin separarse de su base. La irrigación real no está modelada en este ejercicio.' },
      { text: 'Se separa por completo y se coloca como un injerto libre.', correct: false, feedback: 'No: un injerto libre es otra técnica; en el colgajo de rotación el tejido conserva su unión en la base.' },
    ],
  };
  return null;
}
