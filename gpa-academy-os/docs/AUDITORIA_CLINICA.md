# Auditoría clínica del contenido

**Qué es y qué no es.** Revisión del texto y de las figuras de las 74 fichas (colgajos y suturas) hecha por un asistente de IA con conocimiento general de la literatura quirúrgica. **No es una validación clínica ni sustituye la revisión de un cirujano**: por eso el estado de revisión de todas las fichas sigue en *pendiente* y nada se marca como *validado*. Lo que se corrigió son errores o imprecisiones que se pudieron identificar con razonable seguridad; lo que no se pudo verificar está listado al final para que lo decida el cirujano responsable.

## Cambios hechos

| Ficha | Hallazgo | Acción | Seguridad |
| --- | --- | --- | --- |
| **W-plastia** | La figura era una banda con borde en zigzag que se desplaza en bloque; la W-plastia es una resección de triángulos alternos en los bordes de una cicatriz, no un desplazamiento. | Pasa a **solo catálogo** con la descripción correcta. | Alta |
| **Colgajo de Webster 30°** | La figura era un hexágono genérico y la propia ficha decía que "el nombre no implica un ángulo medido": no reproducía el trazado. | Pasa a **solo catálogo**; el trazado queda pendiente de una construcción citada. | Alta (que la figura no lo representaba); el trazado real no se pudo reconstruir |
| **Donati** | Se presentaba como "variante" del colchonero vertical. Donati es el nombre del colchonero vertical (lejos-lejos, cerca-cerca). | Texto corregido. | Alta |
| **Connell** | La nota decía "Sin mucosa". La sutura de Connell atraviesa todas las capas de la pared (a diferencia de Lembert y Cushing, seromusculares). | Texto corregido. | Alta |
| **Y-V** | Se clasificaba como "avance en isla". Es la inversa de la V-Y: una Y que se cierra en V, que alarga en un sentido y acorta en el otro. | Texto y tipo corregidos; la figura se declara simplificada. | Media-alta |
| **O-Z** | El tipo decía rotación-avance y la descripción "traslación". | Texto unificado: dos colgajos de rotación enfrentados; la figura los traslada como bloques rígidos. | Alta |
| **Polea** | Se presentaba como "par lejos-cerca", que es casi un colchonero vertical. | Aclarado: figura simplificada, sin el bucle de la polea. | Alta |
| **Parker-Kerr** | Descripción vaga ("dos filas en el orden de las pasadas"). | Descrito como cierre del extremo seccionado de una víscera hueca en dos planos; marcado como pendiente de verificación. | Media |
| **Glabelar** | Clasificado como "transposición". Se describe en variantes de avance V-Y y de rotación. | Tipo y texto corregidos; clasificación pendiente de verificación. | Media |
| **Moberg** | No decía que se describió sobre todo para el pulgar. | Texto ampliado. | Alta |
| **Colgajo en hélice** | No decía que es un colgajo en isla basado en una perforante. | Texto ampliado. | Alta |
| **Abbe** | No mencionaba que el pedículo se divide en un segundo tiempo. | Texto ampliado. | Alta |
| **Dedo cruzado y frontal paramediano** | Se clasificaban como "colgajo a distancia". Son colgajos regionales pediculados en dos tiempos. | Tipo corregido. | Media-alta |
| **Kessler modificado** | Citaba como propia la referencia del Kessler original. | Referencia separada y marcada como pendiente de verificación. | Alta |
| **Nudo / punto simple** | Presentaban dos vueltas como si fueran el recuento real. | Se aclara que son las vueltas características y que en la práctica se añaden según el material. | Alta |
| **Z-plastia** | — | Se añade que la ganancia teórica es mayor que la real en tejido. **Corregida la transposición** (antes se giraban los dos triángulos 180° alrededor del centro del eje): ahora cada colgajo gira unos 30° (a 60°) y los dos quedan unidos por sus ramas, con el eje alargado a L·√(5 − 4 cos θ). Pendiente de revisión por el cirujano. | Alta |
| **Note flap** | "Colgajo en muesca" no tenía fuente. | Identificado con el capítulo de colgajos locales (ver segunda auditoría). | — |

## Aviso de "figura de referencia"

Los **16 colgajos interactivos que se resuelven por comparación con una figura guardada** (Dufourmentel, A-T, H-plastia, Y-V, Abbe, Rieger, keystone, hélice, Moberg, Karapandzic, bipediculado, Burow, nasolabial, banner, este-oeste y dedo cruzado) no derivan su trazado de las reglas de diseño del colgajo. Ahora lo dicen en su ficha y en el laboratorio (`FIGURE_FIT_NOTICE`), para que nadie aprenda el diseño de una figura genérica. Los que sí se construyen por reglas (Limberg, Z-plastia, avance, rotación, transposición, V-Y, bilobulado, O-Z, Z oblicua y Z de cuatro colgajos) no llevan el aviso.

## Lo que se revisó y no tenía problema

Limberg (rombo de 60°/120°, prolongación de la diagonal corta igual al lado, giro de 60°); factor de alargamiento de la Z-plastia √(5 − 4·cos θ) (da 1,73 a 60°, coherente con la ganancia teórica de unos 75 %); bilobulado con 45° + 45° (Zitelli); nudo cuadrado (dos vueltas simples en sentido opuesto), nudo del cirujano (una doble y una simple contraria) y nudo de abuela; lejos-lejos/cerca-cerca como sinónimo del colchonero vertical; Gillies como punto de esquina; Lembert y Cushing como inversión seromuscular; las referencias de Furnas y Fischer (1971), Zitelli (1989), Gillies y Millard (1957), Kessler y Nissim (1969), Hartrampf et al. (1982) y Koshima y Soeda (1989).

## Pendiente para el cirujano responsable

Lo siguiente **no se pudo verificar** con la seguridad suficiente y queda a su criterio:

1. **Todas las referencias** marcadas "año pendiente" o "cita completa pendiente de revisión" (Dufourmentel, Webster, Burow, Lembert, Cushing, Connell, Parker-Kerr, Aberdeen, Allgöwer, Donati, Moberg, Karapandzic, Abbe, Rieger, Behan…): la plataforma no inventa años ni ediciones.
2. **Trazado real del colgajo de Webster 30°** y de los demás colgajos de comparación con una figura (ver arriba): si se quiere que vuelvan a ser interactivos con su diseño, hace falta una construcción respaldada por una cita.
3. **Colgajo en nota (note flap)**: ya está identificado y descrito con las medidas del capítulo de Yang et al., pero sigue sin simulador; falta acordar cómo evaluar las marcas.
4. **Descripción de Parker-Kerr** y **clasificación del glabelar** (marcadas como pendientes en su ficha).
5. **Medidas de las figuras** (5 mm del borde, 9 mm lejos, 20 mm de eje, etc.): son de una figura de práctica; no son recomendaciones y conviene que un cirujano confirme que no inducen a error.
6. **Orden de la ruta de aprendizaje** y sus umbrales (60 / 70 / 80), propuestos por el asistente.
7. **Dificultad asignada** a cada técnica (básica, intermedia, avanzada).
8. **Qué técnicas faltan** o sobran para el público de GPA Academy.

Cuando el cirujano responsable valide una ficha, el estado `review` puede cambiar a *en-revision* o *validado* en `packages/shared/src/flaps/catalog.ts` y `sutures/catalog.ts`; esa decisión es suya.

## Segunda auditoría: contra los capítulos de referencia aportados (diciembre de 2026)

Fuentes leídas completas (texto extraído de los PDF): Yang, Truesdale y Moyer (2019), *Local flaps for facial reconstruction*; Garry y Shine (2025), *Full thickness lip reconstruction*; Wright, Stephan y Netterville (2025), *Nasolabial flap for oral cavity reconstruction* (los tres en *The Open Access Atlas of Otolaryngology, Head & Neck Operative Surgery*). Los dos enlaces de NCBI Bookshelf (NBK558931 y NBK500028) **no se pudieron abrir**: la página exige una verificación anti-robots; no se usó una vía alternativa y no se tomó nada de ellos.

Es una revisión hecha por el asistente contra texto, **no una validación clínica**: todas las fichas siguen en estado «pendiente».

| Técnica | Qué decía la ficha / el modelo | Qué dice la referencia | Qué se hizo |
|---|---|---|---|
| **Limberg** | Correcto en la geometría (rombo 60°/120°, diagonal corta = lado). Faltaba que la transferencia es pivote + avance y que la mayor tensión queda en el donante. | Primer lado = prolongación de la diagonal corta (bisecta un ángulo de 120°); segundo lado paralelo al adyacente e igual; si el defecto no es un rombo se reseca piel sana. | Ficha ampliada; la figura (giro rígido) se declara como simplificación. |
| **Dufourmentel** | «Rotación con ángulos más abiertos». | Modificación del Limberg para rombos con **cualquier** combinación de ángulos; su ventaja es un cono residual menor. | Ficha corregida. |
| **Rotación** | Sin proporciones. | Diseño curvilíneo, base inferior y medial, longitud ≈ 4 veces el ancho del defecto, Burow en la base, mayor tensión en el ápice. | Ficha ampliada. La figura (radio 16 mm, 90°) **no** reproduce la proporción 4:1 ni el Burow: queda declarado. |
| **Transposición** | Sin reglas. | Base siempre contigua al defecto; cono residual resecado lejos de la base; mayor tensión en el cierre del donante. | Ficha ampliada. |
| **V-Y** | Sin reglas. | Pedículo subcutáneo con ≥ 1/3 del colgajo en continuidad; borde de avance parecido al defecto; ápice con mayor tensión; usos. | Ficha ampliada (el modelo ya exige un ancho ≥ al del defecto). |
| **Bilobulado** | Los dos lóbulos de radio 7 mm (defecto de 6 mm). | Lóbulo primario del tamaño del defecto; secundario 50–100 % del primario; arco total de 90° (45° + 45°) en la modificación de Zitelli; usos y desventajas. | **Geometría corregida**: primario = radio del defecto, secundario = 75 %. Prueba de regresión. |
| **O-Z** | Lóbulos trasladados en bloque. | Dos colgajos de rotación en el mismo sentido, longitud ≈ 3 diámetros del defecto; con tres colgajos, molinete. | Ficha corregida; la figura sigue siendo una traslación y se declara. |
| **H-plastia, A-T, este-oeste, bipediculado** | Sin reglas ni Burow. | Avance unipediculado bilateral; triángulos de Burow en la base; el bipediculado exige injerto en el defecto secundario y se reserva para cuero cabelludo grande y defectos nasales pequeños de espesor total. | Fichas ampliadas. |
| **Abbe** | Faltaba el tamaño. | Defecto de espesor total > 25 %; altura = defecto, ancho ≈ mitad del ancho del defecto; pedículo = arteria labial del labio donante, medial a la comisura; división hacia las 3 semanas. | Ficha ampliada. La figura usa un colgajo del mismo ancho que el defecto: **diferencia declarada** (no se cambió la geometría porque el puntaje por cobertura pasaría de 100 % a 50 %). |
| **Karapandzic** | Sin indicaciones. | Colgajo miocutáneo circunoral que conserva los pedículos neurovasculares; < 50 % del labio, hasta ~80 % con microstomía. | Ficha ampliada. |
| **Nasolabial** | «Colgajo de transposición alargado». | Colgajo pediculado/interpolado (nasal: segundo tiempo a las 3 semanas) o miocutáneo en la arteria facial para cavidad oral (fusiforme ≈ 2,5 × 6 cm, túnel por el espacio bucal). | **Clasificación corregida** a «pediculado (interpolado)»; ficha reescrita. |
| **Rieger** | «Colgajo de rotación descrito por Rieger». | Colgajo nasal dorsal: piel de la glabela; rotación-avance con componente de pivote (Rieger, 1967). | Ficha corregida con la cita. |
| **Colgajo en nota** | «Por identificar». | Triángulo de 50–60°, lado adyacente 1,5 veces el diámetro del defecto, segundo lado = diámetro; defectos circulares ≤ 2 cm (Walike y Larrabee, 1985). | Identificado y descrito; **sigue sin simulador** (falta acordar la evaluación). |
| **Frontal paramediano** | Texto breve. | Arteria supratroclear a 1,7–2,2 cm de la línea media; longitud ≈ 4 veces el ancho del pedículo; > 50 % de una subunidad → subunidad completa; división a las 3 semanas. | Ficha ampliada. |

**No cubierto por estas fuentes** (queda como estaba, con sus referencias pendientes): Z-plastia, W-plastia, suturas, injertos, mama y mano.

