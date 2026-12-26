# Arquitectura de GPA SurgiSim

## Principio: el servidor califica

El certificado solo tiene valor si el navegador no conoce las respuestas ni escribe su nota.

```
contenido autorado (JSON, privado)
        │  procedureSchema (validación) + splitProcedure
        ├──► procedure_versions.definition      → navegador
        └──► procedure_answer_keys.answer_key   → solo servidor

navegador ──acción──► ruta del servidor (service_role) ──► motor ──► attempt_events
          ◄─resultado, retroalimentación (según el modo)───┘         attempts.score
```

- Cada acción confirmada (un clip, un corte, una decisión) se envía al servidor.
- En modo **Guiado** la respuesta incluye pista y explicación; en **Evaluación**, no hay pistas.
- El modo **Anatomía** no crea intentos: es exploración libre.
- Límite conocido: la *precisión del gesto* la mide el navegador y un usuario técnico podría falsearla.
  Las decisiones, el orden y los errores críticos se comprueban en el servidor.

## Capas

| Carpeta | Contenido | Etapa |
|---|---|---|
| `src/content/` | Esquema del procedimiento y separación público/privado | 1 ✔ |
| `supabase/migrations/` | Tablas, integridad, RLS y bucket de modelos | 1 ✔ |
| `src/engine/` | Máquina de estados pura: `(estado, acción, clave) → estado, resultado` | 2 |
| `src/scene/` | Escena React Three Fiber, gestos, cámara de 30° | 2 |
| `content/private/` | Colecistectomía (fuera de git) | 3 |
| `src/scoring/` | Puntuación por fase, reporte y PDF | 4 |
| `app/(panel)/` | Paneles de estudiante, instructor y administrador | 5 |

## Decisiones

- **Motor propio en lugar de XState.** El estado es pequeño, serializable y debe reproducirse igual en el
  servidor a partir de los eventos. Una función reductora pura lo cubre y se prueba sin interfaz.
- **Zustand** solo para el estado de la interfaz; la verdad del intento está en el servidor.
- **Modelos 3D:** la etapa 2 empieza con geometría estilizada generada por código, con el `id` de cada nodo
  igual al `target` del paso. Después se pueden sustituir por GLB (Draco) sin cambiar el contenido.
- **Versiones inmutables.** Publicar contenido crea una versión; los intentos apuntan a la versión jugada.
- **Revisión clínica por versión.** Sin fila en `clinical_reviews` la interfaz muestra
  «Pendiente de revisión clínica» y la base de datos rechaza emitir certificados.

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
