# Módulo de suturas

Código: `packages/shared/src/sutures/` (motor y catálogo) · `apps/web/src/features/sutures/` (interfaz).

## Cobertura

**35 fichas**: **27 interactivas** y **8 solo catálogo**.

- **Interactivas (27)**: punto simple, continua, colchonero vertical, colchonero horizontal, Donati, intradérmica, continua bloqueante, nudo, lejos-lejos/cerca-cerca, esquina de Gillies, Allgöwer-Donati, colchonero horizontal continuo, intradérmica interrumpida, dérmica profunda, bolsa de tabaco, punto en ocho, Lembert, Cushing, Connell, Parker-Kerr, continua con Aberdeen, retención, polea, Kessler, Kessler modificado, Bunnell, anastomosis término-terminal.
- **Solo catálogo (8)**: lejos-cerca/cerca-lejos, anastomosis término-lateral, cremallera, nudo instrumental, nudo con una mano, nudo con dos manos, nudo deslizante, nudo corredizo.

## Cómo se modela

Cada técnica es un `SutureSpec` (`specs.ts`): lista de pasadas con posición `x`, desplazamiento `dx`, lado `dir`, si cruza la herida, distancia al borde de entrada y salida, profundidad, ángulo y si exige pasar por un bucle.

- Herida a lo largo de x ∈ [−20, 20] mm, separación inicial de bordes 6 mm (bordes en y = ±3).
- El estudiante marca **entrada y salida** de cada pasada y fija **ángulo** y **profundidad** *del modelo*; marca los **bucles** donde corresponda; confirma; **acerca los bordes** (índice del dibujo, **no newtons**) y registra las **vueltas del nudo**; por último anima la aguja.
- **Controles por pasada** agregados (`aggControl`): cruce/lado, patrón de lados, distancia al borde, simetría, trayecto, espaciado, ángulo, profundidad; además cantidad de pasadas, bloqueos, cruces entre segmentos (ocho: 1, Bunnell: 2) y nudo.
- **Nudos** (`knot.ts`): cuadrado = dos vueltas simples de sentido opuesto; cirujano = una doble y una simple de sentido contrario; Aberdeen = tres bucles didácticos. **Repetir el sentido es nudo de abuela y no acredita el control.** Solo la técnica "nudo" permite elegir entre cuadrado y cirujano (en evaluación queda fijo en cirujano).
- **Cierre**: con acercamiento, banda sobre la separación final (|separación| ≤ 0,6 mm crédito completo; 3,5 mm crédito cero). Sin acercamiento (bolsa de tabaco, nudo): pasadas o vueltas completadas.
- **Bolsa de tabaco**: círculo de radio 8 mm, 6 pasadas cada 60°, arco de 35°.
- **Donati** usa **la misma figura que el colchonero vertical** (figura de colchonero vertical): no se inventó una geometría distinta. Kessler modificado repite la figura del Kessler por el mismo motivo.

## Visualización

- **Tejido por técnica**: la mayoría se dibuja sobre un bloque de piel en capas. **Kessler** y **Kessler modificado** (misma figura) se dibujan sobre **un tendón seccionado**: dos cabos fibrosos con los extremos deshilachados sobre un campo estéril, sin bloque de piel. "Acercar los cabos" junta los extremos; en 3D la cámara mira el tendón de lado. Es un dibujo didáctico (`SutureSpec.tissue = 'tendon'`): **la figura se evalúa igual que antes, como geometría de pasadas**, no como reparación de un tendón real. Bunnell sigue sobre piel.

- Plano 2D (SVG) y 3D. En 3D la profundidad del modelo se dibuja **comprimida (0,22×)** para que la aguja no quede oculta bajo la piel opaca; el valor real es el del control.
- Al acercar los bordes, cada mitad de la piel se desplaza hacia la línea central y los puntos viajan con su tejido.
- El trayecto de la aguja es `needlePath`: arco cuyo abrupto depende del ángulo del modelo; no es física de la aguja.

## Verificaciones automáticas

- La entrega de referencia de las **27** puntúa ≥ 99 y sin errores en los tres modos.
- Una entrega adversaria (ángulo 20°, profundidad 7 mm) puntúa claramente por debajo de la buena y reporta ≥ 5 errores.
- Nudo de abuela detectado; entrega vacía = 0; entradas hostiles saneadas (`sanitizeSubmission`).

## Límites explícitos

- Valores de figura de práctica; no son recomendaciones de distancia al borde, profundidad ni espaciado.
- Sin comportamiento real de tendón, intestino ni vaso (el tendón del Kessler es solo un dibujo): Kessler, Bunnell, Lembert, Cushing, Connell, Parker-Kerr y anastomosis se evalúan como **geometría de pasadas** sobre una herida lineal.
- "Ventaja mecánica" de la polea y "tensión" no se simulan.
- Revisión por experto de **todo** el contenido: *pendiente*.
