# Módulo de colgajos

Código: `packages/shared/src/flaps/` (motor y catálogo) · `apps/web/src/features/flaps/` (interfaz).

## Cobertura

**39 fichas de colgajo/plastia**: **26 interactivas** y **13 solo catálogo**.

- **8 base** (con construcción propia): Limberg, Z-plastia, avance, rotación, transposición, V-Y, bilobulado, O-Z.
- **18 añadidas** (motor de ajuste a figura, ver abajo): Dufourmentel, A-T, H-plastia, Y-V, Z de cuatro colgajos, Z oblicua, Abbe, Rieger, keystone, hélice, Moberg, Karapandzic, bipediculado, avance con triángulo de Burow, nasolabial, pendón, este-oeste, dedo cruzado.
- **Solo catálogo (13)**: frontal paramediano, DIEP, TRAM, note flap, tenar, isla, línea quebrada, Z de cinco colgajos, Mustardé, glabelar, creciente, y —desde la auditoría clínica— **W-plastia** y **Webster 30°**, cuya figura no las representaba (ver [AUDITORIA_CLINICA.md](AUDITORIA_CLINICA.md)). Su ficha lo dice y `/app/laboratorio/:id` explica que no hay simulador; la API responde 422 si se intenta abrir un intento.

## Cómo se modela

Cada colgajo es un `FlapModel` (`types.ts`): `caseDef` (defecto, formas fijas, vista, número de marcas), `referenceMarks`, `design` (incisiones y piezas con su transformación rígida: giro o traslación), y `evaluate` (controles + cierre).

- **Transferencia**: transformación rígida de cada pieza (`rotate` alrededor de un pivote o `translate`). La animación interpola la fracción *k* (0–1) con una elevación visual `sin(πk)·3`. No hay deformación del tejido.
- **Cierre**: fracción del defecto cubierta por las piezas transferidas, muestreada en rejilla de 0,5 mm de la figura.
- **Limberg**: se prueban las 4 orientaciones válidas y se elige la mejor (`fitRotation`); cualquiera de las cuatro se acepta.
- **Z-plastia**: factor de alargamiento √(5 − 4·cosθ); los colgajos A y B se transponen con un giro rígido propio (≈ 30° a 60°) y el lecho se deforma con ellos (ver `GUIDED_PRACTICE.md`). En **evaluación** el ángulo queda fijo en 60° (`evaluationParams`); en guiado y práctica se puede elegir.
- **Motor de ajuste a figura (18 añadidas; `figureFit`)**: el polígono inicial es la transformada inversa de un polígono final que cubre el defecto; las marcas del estudiante reemplazan vértices; el control de cada marca es su distancia a la referencia (crédito completo hasta 2 mm de la figura, cero a 8 mm); el cierre es la cobertura del defecto. Es una evaluación de **ajuste a una construcción**, no una simulación biomecánica. Estos colgajos **no derivan su trazado de las reglas de diseño**: cada ficha y el laboratorio lo avisan (`FIGURE_FIT_NOTICE`) para que nadie aprenda el diseño de una figura genérica.

## Reglas por modo

| | Guiado | Práctica | Evaluación |
| --- | --- | --- | --- |
| Consigna | sí | sí | sí |
| Pista del paso activo | sí | solo tras "Pedir ayuda contextual" (se registra) | no |
| Marcas de referencia / Comparar | sí | solo tras pedir ayuda | solo tras guardar |
| Medidas en pantalla | sí | sí | solo tras guardar |
| Fórmula de puntaje | igual | igual | igual |

## Verificaciones automáticas

- El diseño de referencia de **los 26** puntúa 100 con cierre 100 en los tres modos.
- Un diseño corrupto, vacío, con marcas fuera de rango o con parámetros hostiles no rompe la evaluación (`sanitizeMarks`).
- Encuadre: defecto, marcas de referencia, incisiones y piezas en posición final caben en la vista del plano (`view.test.ts`, 30 casos).

## Visualización

La vista 3D muestra el colgajo como un sólido con espesor que se levanta y proyecta sombra, deja un lecho cruento donde estaba, y termina con su borde en línea de sutura punteada. Una guía dorada dibuja el arco y el sector barridos con el ángulo en vivo (giro) o la flecha con los mm (avance). Es una representación didáctica del movimiento rígido; no modela el tejido.

## Límites explícitos

- Los milímetros son valores de una **figura de práctica**, no medidas clínicas ni recomendaciones.
- En **O-Z** los lóbulos de referencia se solapan con el círculo del defecto al inicio (solapamiento inicial ≈ 0,27) y en **Karapandzic** ≈ 0,10, **Webster 30°** ≈ 0,02; está dicho en la nota de la ficha. No se ocultó para que el puntaje de la referencia saliera limpio: es una simplificación de la figura.
- Sin viabilidad vascular, tensión, cicatrización ni deformación del tejido.
- Revisión por experto de **todo** el contenido: *pendiente*.
