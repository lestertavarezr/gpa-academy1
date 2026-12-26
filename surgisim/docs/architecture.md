# Arquitectura de GPA SurgiSim

## Principio: el servidor califica

El certificado solo tiene valor si el navegador no conoce las respuestas ni escribe su nota.

```
contenido autorado (JSON, privado)
        │  procedureSchema (validación) + splitProcedure
        ├──► procedure_versions.definition      → navegador (fases, objetivos e instrumental)
        └──► procedure_answer_keys.answer_key   → solo servidor (documento completo)

navegador ──acción──► ruta del servidor (service_role) ──► motor ──► attempt_events
          ◄─resultado, retroalimentación (según el modo)───┘         attempts.score
```

- Cada acción confirmada (un clip, un corte, una decisión) se envía al servidor.
- Los pasos no van en la definición pública: su orden y su `target` también son respuestas. El servidor
  entrega solo el paso actual (`src/engine/view.ts`), y en Evaluación no dice qué gesto toca.
- En modo **Guiado** la respuesta incluye pista y explicación; en **Evaluación**, no hay pistas.
- El modo **Anatomía** no crea intentos: es exploración libre.
- Límite conocido: la *precisión del gesto* la mide el navegador y un usuario técnico podría falsearla.
  Las decisiones, el orden y los errores críticos se comprueban en el servidor.

## Capas

| Carpeta | Contenido | Etapa |
|---|---|---|
| `src/content/` | Esquema del procedimiento y separación público/privado | 1 ✔ |
| `supabase/migrations/` | Tablas, integridad, RLS y bucket de modelos | 1 ✔ |
| `src/engine/` | Máquina de estados pura (`engine.ts`), vista pública (`view.ts`) y trazo (`trace.ts`) | 2 ✔ |
| `src/scene/` | `registry.ts` (nodos como datos), escena React Three Fiber, controles y cámara | 2 ✔ |
| `src/server/`, `app/api/` | Sesión, contenido e intentos (`storage.ts`: Supabase o memoria) | 4 ✔ |
| `src/ui/` | Interfaz del simulador y estado (Zustand) | 2 ✔ |
| `content/private/` | Colecistectomía (fuera de git) | 3 ✔ |
| `src/content/catalogue.ts` | Los 21 procedimientos previstos | 3 ✔ |
| `src/scoring/` | Puntuación por fase, reporte y PDF | 4 ✔ |
| `tests/stack/` | Servicios de Supabase en Docker para las pruebas | 4 ✔ |
| `app/(panel)/` | Paneles de estudiante, instructor y administrador | 5 |

## Decisiones

- **Motor propio en lugar de XState.** El estado es pequeño, serializable y debe reproducirse igual en el
  servidor a partir de los eventos. Una función reductora pura lo cubre y se prueba sin interfaz.
- **Zustand** solo para el estado de la interfaz; la verdad del intento está en el servidor.
- **Modelos 3D:** geometría y texturas generadas por código (`shapes.ts`, `textures.ts`, `Tissue.tsx`), sin
  archivos de terceros: relieve y vasos de los tejidos, grasa lobulada, sombras e instrumentos. El `target` de cada paso es un `id` de
  `registry.ts`. Se puede sustituir por GLB (Draco) sin cambiar el contenido.
- **Controles en el DOM.** Puertos, puntos de clip y guías son botones HTML colocados sobre la escena
  (`overlay.tsx`): sirven con ratón, tacto, teclado y lector de pantalla.
- **Precisión.** Se mide al arrastrar: distancia media a la guía. Con teclado y en los clips no hay trazo,
  así que se registra `null` y no debe penalizar.
- **Dos almacenes, una interfaz.** Con Supabase hay cuentas y todo se guarda. Sin él, modo local en memoria para
  desarrollar; en Vercel ese modo se rechaza, porque cada petición puede llegar a otra instancia.
- **Escritura en una sola operación.** `record_action` guarda la acción y, si cierra el caso, también la nota. Dos
  pestañas no pueden registrar el mismo paso: la segunda recibe el estado actual.
- **Lectura bajo RLS.** El historial y los reportes se leen con la sesión del usuario, no con la clave del servidor.
- **La nota no se recalcula.** El reporte vuelve a reproducir las acciones para explicar los errores, pero muestra la
  puntuación guardada al terminar.
- **Recargar continúa el intento.** Su `id` queda en la dirección y el cronómetro sigue corriendo.
- **Versiones inmutables.** Publicar contenido crea una versión; los intentos apuntan a la versión jugada.
- **Revisión clínica por versión.** Sin fila en `clinical_reviews` la interfaz muestra
  «Pendiente de revisión clínica» y la base de datos rechaza emitir certificados.

## Varios procedimientos

- `registry.ts` describe cada escena y `worlds.ts` dice qué componentes la dibujan.
- Una escena puede servir a varios procedimientos: cada uno ofrece solo los puntos que usa y sus `decoys`.
- El navegador recibe la lista de los puntos que **no** se ofrecen (`hidden`). Revela lo mismo que se ve en
  pantalla, no cuáles son correctos ni en qué orden.

## Errores críticos

Hay dos vías:

1. Fallar un paso marcado `critical` (p. ej. afirmar que hay visión crítica cuando no la hay).
2. Intentar una acción listada en `hazards` sin las banderas de `unless`
   (p. ej. seccionar el conducto sin `cvs-confirmed`). Se puede intentar en cualquier momento.

Ambas detienen el caso (`failed_critical`) y muestran consecuencia y explicación.

## Datos

| Tabla | Para qué | Quién lee | Quién escribe |
|---|---|---|---|
| `profiles` | Rol y nombre | uno mismo, su instructor, admin | nombre: uno mismo; rol: `set_user_role` (admin) |
| `procedures`, `procedure_versions` | Catálogo y contenido público | usuarios con sesión (sin borradores) | admin |
| `procedure_answer_keys` | Respuestas, pistas, peligros | admin y servidor | admin y servidor |
| `clinical_reviews` | Aprobación del cirujano | usuarios con sesión | `approve_version` (revisor clínico) |
| `cohorts`, `cohort_join_codes` | Grupos y código de ingreso | miembros (sin el código), instructor, admin | instructor dueño, admin |
| `cohort_members` | Pertenencia | uno mismo, instructor, admin | admin, o `join_cohort(código)` |
| `assignments` | Procedimiento con fecha límite | miembros, instructor, admin | instructor, admin |
| `attempts`, `attempt_events` | Intentos y registro | dueño, instructor de su cohorte, admin | solo servidor |
| `certificates` | Constancia | igual que el intento | solo servidor, con restricciones en la BD |

El instructor ve **todos** los intentos de quienes pertenecen a sus cohortes, incluidos los de modo Guiado.
Por eso no puede inscribir a nadie por su cuenta.
