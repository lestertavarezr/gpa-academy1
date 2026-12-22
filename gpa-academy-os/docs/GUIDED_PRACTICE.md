# Práctica guiada (colgajos)

Vista por defecto de los colgajos interactivos (`/app/laboratorio/:id`). El laboratorio clásico, con marcas libres y puntaje, sigue en `?lab=clasico` (también se activa con `?vista=plano`) y desde el interruptor de la página.

## Qué es
Un recorrido de 9 pasos (10 si el colgajo deja piel abierta), en 4 fases (Plan, Incisión, Transposición, Cierre), sobre un escaneo de cabeza. No puntúa ni guarda intentos: ejecuta el diseño de referencia del motor compartido (`referenceMarks` → `design`) con gestos directos:

| Paso | Instrumento | Gesto |
|---|---|---|
| Caso y plan (4) | Explorar | botones «Atrás» y siguiente en el panel (no tapan el modelo); en la Z-plastia se elige el ángulo (30/45/60°) |
| Incisión | Bisturí | mantener pulsado y seguir la línea; tolerancia de 3,6 mm; no se puede saltar un tramo |
| Levantar | Pinzas | sujetar el colgajo y arrastrar hacia arriba (reversible) |
| Transponer | Pinzas | arrastrar alrededor del pivote (giro) o a lo largo del vector (avance); reversible, con guía dorada y grados |
| Cerrar el defecto donante (solo si queda piel abierta) | Pinzas | arrastrar los bordes de la piel abierta hacia la línea central hasta cerrarla; después se sutura |
| Suturar | Sutura | clic en los puntos numerados, en orden (incluye la línea de cierre del defecto donante) |
| Revisión | Explorar | pregunta de comprobación (solo Z-plastia y rotación) y cierre |

Teclado: → / ↑ avanzan el gesto, ← / ↓ lo retroceden, Enter coloca el siguiente punto o continúa. Vistas «de trabajo» y «oblicua», casilla «Guías», Deshacer y Reiniciar.

## Reglas de comportamiento
- **Sentido de la incisión:** la incisión se recorre en el mismo sentido en que se mueve el colgajo (giro: mismo sentido horario/antihorario; avance: en la dirección del avance), para todos los colgajos (`flaps/direction.ts`, con prueba sobre los 26 modelos). Si el sentido no está definido (el trazado pasa por el pivote), se deja el trazado original.
- **Sin piel abierta:** la zona que el colgajo deja descubierta (`guided/closure.ts`) se aproxima y se cierra en una línea suturada; los puntos de sutura incluyen esa línea. En la Z-plastia los dos colgajos se transponen sobre un lecho que se deforma con ellos (ver abajo) y no queda nada abierto. El laboratorio clásico también cierra el defecto donante al completar la transferencia.
- Límite: el cierre es una animación geométrica (la zona se estrecha hasta una línea); no deforma la piel vecina ni modela el cono residual ni un injerto.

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

## Práctica de sutura: demostración previa y vista 3D
- **Demostración previa:** en el laboratorio de sutura, «▶ Ver cómo se hace» hace la técnica completa (pasadas de referencia con la aguja, acercamiento de bordes y nudo), con pausa, velocidad (0,5×/1×/2×) y «Omitir y practicar». Trabaja sobre una copia: no toca el intento del usuario ni registra acciones; no está disponible en evaluación (sin pistas ni referencia).
- **Vista 3D sin WebGL:** si el navegador no tiene WebGL, la sutura se dibuja con el rasterizador de software (`features/sutures/SutureSoft.tsx`): bloque de piel con capas, herida, hilo, aguja, bolsa de tabaco y tendón del Kessler. Clic marca entrada/salida, arrastrar orbita, la rueda acerca.

## Z-plastia (transposición de los dos colgajos)

Corregida a partir de un video de referencia del propio cirujano (Z con miembros de 60°, colgajos A y B, transposición, resultado). Antes la figura giraba los dos triángulos 180° alrededor del centro del eje, lo que no es una Z-plastia real.

- **Plan:** miembro central (el eje) y dos miembros laterales iguales, paralelos y a θ° del eje (arcos rotulados), y los colgajos **A** (superior, celeste) y **B** (inferior, ámbar), triángulos entre el eje y cada miembro lateral.
- **Transposición** (`flaps/zplasty.ts`, `zTransposition`): cada colgajo es un **giro rígido** alrededor de su propio punto (30° a 60°; los dos giran lo mismo, por simetría central), no 180° alrededor del centro. En la posición final los colgajos quedan unidos por sus ramas (eje nuevo de longitud L, perpendicular al original a 60°), forman un paralelogramo igual al original y su diagonal larga, que queda sobre el eje original, mide **L·√(5 − 4 cos θ)** (la misma fórmula del factor de alargamiento: 1,24 a 30°, 1,47 a 45°, 1,73 a 60°). Es una construcción geométrica verificada con pruebas (`flaps.test.ts`), no una medición de tejido.
- **Lecho y piel vecina** (`FlapDesign.skin`, `bedPolys`): el contorno que se abre al levantar los colgajos se deforma hasta el contorno final (la piel se estira en el sentido del eje y se acorta en el otro); los colgajos lo cubren por completo, así que no hay defecto donante que cerrar. No se modelan elasticidad, tensión ni perfusión.
- **Gestos:** cada colgajo se arrastra alrededor de su propio punto de giro (los dos se mueven a la vez).
- El mismo modelo alimenta la **Z oblicua** (girado con el eje); la **Z de cuatro colgajos** sigue siendo un ejercicio de comparación con una figura.
