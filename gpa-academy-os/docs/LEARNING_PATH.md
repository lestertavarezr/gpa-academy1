# Ruta de aprendizaje

Código: `packages/shared/src/learning/path.ts` (datos y cálculo) · `apps/web/src/pages/PathPage.tsx` (pantalla `/app/ruta`).

Las **53 técnicas interactivas** (26 colgajos y 27 suturas) en **10 niveles**, de lo más básico a lo más complejo. El orden es una **propuesta didáctica pendiente de revisión por el cirujano responsable**: no es un currículo quirúrgico ni una recomendación clínica.

## Criterio de orden

1. La dificultad de cada ficha **nunca baja** a lo largo de la ruta (básica → intermedia → avanzada). Una prueba automática lo garantiza.
2. Dentro de una dificultad se agrupa por familia (cierre cutáneo, colchoneros, inversión, avance, rotación y transposición…).
3. Dentro de cada nivel, de la figura más simple a la que combina más gestos.
4. Cada técnica interactiva aparece **exactamente una vez** (otra prueba automática).

## Cómo se avanza

Cada técnica tiene tres escalones; se logra uno con el puntaje mínimo de su modo (el mejor intento completado):

| Escalón | Modo | Mínimo |
| --- | --- | --- |
| G | Guiado | 60 |
| P | Práctica | 70 |
| E | Evaluación | 80 |

- La técnica queda **dominada** al aprobar la evaluación (aunque no se hayan hecho los modos anteriores).
- El **siguiente paso** es la primera técnica sin dominar, en el modo que toca (guiado → práctica → evaluación).
- La ruta **recomienda, no bloquea**: cualquier técnica se puede abrir en cualquier momento.
- Solo cuentan intentos **reales** y completados; los intentos de ejemplo no cuentan.
- Al guardar un intento, el laboratorio muestra en qué escalón quedó la técnica y el siguiente paso.
- Los umbrales (60/70/80) son parámetros de enseñanza propuestos; se cambian en `STAGE_MIN`.

## Niveles

1. **Fundamentos** — Aprender el vocabulario del simulador con las técnicas más básicas: nudo, puntos simples y dos plastias locales sencillas.
   `nudo` → `punto-simple` → `continua` → `avance` → `z-plastia`
2. **Cierre cutáneo con control del borde** — Variar el trayecto de la aguja en la piel: patrones continuos, en ocho, dérmicos e intradérmicos.
   `continua-aberdeen` → `ocho` → `dermica-profunda` → `intradermica` → `continua-bloqueante`
3. **Colchoneros y puntos de tensión** — Dominar los patrones de colchonero (horizontal, vertical y sus variantes) y el punto de retención.
   `colchonero-horizontal` → `colchonero-vertical` → `lejos-lejos-cerca-cerca` → `donati` → `colchonero-horizontal-continuo` → `retencion`
4. **Suturas de inversión y circulares** — Practicar los patrones que invierten el borde y la sutura en círculo.
   `bolsa-tabaco` → `lembert` → `cushing` → `connell`
5. **Colgajos de avance** — Diseñar colgajos que se deslizan hacia el defecto: de un pedículo, bipediculados, en isla y opuestos.
   `burow` → `bipediculado` → `v-y` → `y-v` → `keystone` → `a-t` → `h-plastia` → `este-oeste`
6. **Rotación, transposición y plastias en Z** — Trabajar los colgajos que giran sobre un pivote y las plastias que redistribuyen tensión.
   `rotacion` → `transposicion` → `z-oblicua` → `limberg` → `dufourmentel` → `o-z`
7. **Colgajos complejos de cara** — Combinar giro y avance en figuras de varios lóbulos o con trayecto largo (nivel avanzado).
   `z-cuatro` → `helice` → `nasolabial` → `banner` → `bilobulado` → `rieger`
8. **Labio y mano** — Colgajos de regiones pequeñas y de alta exigencia en el diseño (nivel avanzado).
   `abbe` → `karapandzic` → `moberg` → `dedo-cruzado`
9. **Suturas avanzadas** — Patrones que combinan lados, profundidades y bloqueos: esquina, Allgöwer-Donati, interrumpida, polea y dos fases.
   `esquina-gillies` → `allgower-donati` → `intradermica-interrumpida` → `polea` → `parker-kerr`
10. **Tendón y vaso** — Las figuras más exigentes del simulador: Kessler, Bunnell y la anastomosis término-terminal (solo geometría de pasadas).
   `kessler` → `kessler-modificado` → `bunnell` → `anastomosis-tt`

## Límites

- El orden y los umbrales no están validados por un experto (el contenido sigue marcado como *pendiente*).
- El avance se calcula en el servidor (`GET /api/me/path-progress`, mejor puntaje por técnica y modo); no hay todavía certificados ni asignación de la ruta por instructores.
- La W-plastia y el colgajo de Webster 30° salieron de la ruta al pasar a catálogo (ver [AUDITORIA_CLINICA.md](AUDITORIA_CLINICA.md)).
