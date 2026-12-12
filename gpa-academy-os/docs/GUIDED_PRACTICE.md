# Práctica guiada (colgajos)

Vista por defecto de los colgajos interactivos (`/app/laboratorio/:id`). El laboratorio clásico, con marcas libres y puntaje, sigue en `?lab=clasico` (también se activa con `?vista=plano`) y desde el interruptor de la página.

## Qué es
Un recorrido de 9 pasos, en 4 fases (Plan, Incisión, Transposición, Cierre), sobre un escaneo de cabeza. No puntúa ni guarda intentos: ejecuta el diseño de referencia del motor compartido (`referenceMarks` → `design`) con gestos directos:

| Paso | Instrumento | Gesto |
|---|---|---|
| Caso y plan (4) | Explorar | botones «Siguiente/Atrás» sobre el modelo; en la Z-plastia se elige el ángulo (30/45/60°) |
| Incisión | Bisturí | mantener pulsado y seguir la línea; tolerancia de 3,6 mm; no se puede saltar un tramo |
| Levantar | Pinzas | sujetar el colgajo y arrastrar hacia arriba (reversible) |
| Transponer | Pinzas | arrastrar alrededor del pivote (giro) o a lo largo del vector (avance); reversible, con guía dorada y grados |
| Suturar | Sutura | clic en los puntos numerados, en orden |
| Revisión | Explorar | pregunta de comprobación (solo Z-plastia y rotación) y cierre |

Teclado: → / ↑ avanzan el gesto, ← / ↓ lo retroceden, Enter coloca el siguiente punto o continúa. Vistas «de trabajo» y «oblicua», casilla «Guías», Deshacer y Reiniciar.

## Cómo está hecho
- `packages/shared/src/guided/`: `surface.ts` (marco tangente y mapa de alturas de la malla, por rasterización), `gesture.ts` (avance del corte, trazos, puntos de sutura), `script.ts` (guion y preguntas). Puro y con pruebas (`guided.test.ts`), incluida una verificación de que **todos** los colgajos interactivos producen un guion completo.
- `apps/web/src/features/guided/`: `head.ts` (carga del modelo y mapa de alturas), `tissue.ts` (triangulación de Delaunay de cada lámina de tejido, para que se adapte a la curvatura), `GuidedScene.tsx` (escena R3F y gestos del puntero), `useGuided.ts` (estado), `GuidedLab.tsx` (interfaz clara).
- Los colgajos se dibujan como láminas que siguen la superficie de la cabeza (altura muestreada del mapa), con la piel del lugar de origen; el lecho donante queda rojo.
- Puntos de acceso para pruebas y vídeo: el canvas expone `__guiado.proyectar(punto)` (plano de la figura → píxeles).

## Límites (honestos)
- Es geometría ilustrativa sobre una superficie: no hay tejidos, perfusión ni mecánica. La escala de la figura (mm) es de pantalla, no del paciente.
- Los colgajos se proyectan sobre una zona de la mejilla vista de frente; en vista oblicua se ven como láminas sobre la superficie, sin deformar la cabeza.
- La malla es de baja densidad y la textura de 1024 px: de cerca se ve blanda.
- Textos de «por qué importa este paso» y preguntas: didácticos, **revisión por experto pendiente**.

## Créditos
Cabeza: Lee Perry-Smith / Infinite-Realities vía three.js (CC BY 3.0). Textura y mapa de normales: InfiniteScan (conversión de formato: Morgan McGuire y Guedis Cardenas; adaptación: Keijiro Takahashi), CC BY 3.0. Detalle en `apps/web/src/features/guided/CREDITS.md`. La interfaz y los gestos se inspiran en el formato de práctica guiada de simulación interactiva de sarciro.com (referencia de diseño); no se copió su código, textos ni imágenes.
