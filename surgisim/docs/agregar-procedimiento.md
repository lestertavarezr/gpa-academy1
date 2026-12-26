# Cómo agregar un procedimiento

Un procedimiento son dos cosas: un **archivo de contenido** (fases, pasos, decisiones y respuestas) y una
**escena 3D**. Si la anatomía ya existe, basta con el archivo.

Mientras el repositorio sea público, el contenido clínico va en `content/private/`, que git ignora: contiene
las respuestas. Guarda una copia fuera del equipo, porque git no la conserva.

## 1. Acordar el guion clínico

Antes de programar, un cirujano revisa el guion: caso, fases, errores frecuentes, una decisión por fase,
errores críticos y bibliografía. El módulo muestra «Pendiente de revisión clínica» hasta su aprobación.

## 2. Escribir el archivo

Crea `content/private/<id>.json` con el `id` y el `title` que figuran en `src/content/catalogue.ts`.
Usa de modelo `content/practice/practica-de-gestos.json`. Al existir el archivo, el módulo pasa solo de
«En preparación» a disponible.

| Tipo de paso | Qué hace la persona | Necesita |
|---|---|---|
| `info` | Lee y continúa | `hint` |
| `decision` | Elige una opción | `decision` |
| `select_instrument` | Lleva un instrumento a un puerto o a la mesa | `target`, `instrument`, `hint` |
| `retract` | Arrastra en la dirección de la tracción | `target`, `hint` |
| `cut`, `suture` | Recorre una línea | `target`, `hint` |
| `clip` | Coloca un clip en un punto | `target`, `hint` |
| `identify` | Señala un punto de la escena | `target`, `hint` |

- **Orden.** Los pasos se siguen en el orden escrito. Los pasos contiguos con el mismo `group` se aceptan en
  cualquier orden, y así no se penaliza un orden que clínicamente da igual.
- **Errores críticos.** Van en `hazards`: una acción que detiene el caso salvo que se tengan todas las banderas
  de `unless`. Las banderas se obtienen con `sets` en los pasos. Un `unless` vacío significa «nunca».
- **Decisión crítica.** `critical: true` y `consequence`: fallarla detiene el caso.
- **Señuelos.** La escena solo ofrece los puntos que usan los pasos y los errores críticos. Añade otros en
  `decoys` para que la respuesta no quede a la vista. En `instruments`, incluye también material inadecuado.
- **Modo Evaluación.** No hay pistas: el `objective` de la fase debe decir qué se espera, sin dar la respuesta.

## 3. Crear la escena, si hace falta

1. En `src/scene/registry.ts`, añade un `SceneData` a `scenes`: capas, estructuras, tubos, líneas (`guides`),
   puntos de clip (`markers`), puntos que señalar (`landmarks`) y puertos. La etiqueta de un `landmark` dice
   dónde está, no qué es.
2. En `src/scene/worlds.ts`, asocia la escena con los componentes que la dibujan, uno por vista. Reciben `done`
   (lo ya hecho) y `hidden` (lo que el módulo no ofrece). `shapes.ts`, `textures.ts` y `Tissue.tsx` generan
   órganos, vasos y grasa; `Instruments.tsx`, las pinzas.

Los modelos deben ser originales o tener una licencia que permita usarlos.

## 4. Comprobar

```bash
npm run validate -- content/private/<id>.json   # estructura, banderas y puntos de la escena
npm test                                        # juega el módulo perfecto y prueba cada error crítico
npm run build
SHOTS=/ruta/capturas npm run test:e2e -- tests/e2e/modules.spec.ts   # lo juega en el navegador, con capturas
```

Las pruebas leen las respuestas del propio archivo, así que no hay que escribirlas de nuevo.
Mira las capturas: una prueba en verde no garantiza que la anatomía se entienda.
