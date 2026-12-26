# GPA SurgiSim

Simulador web 3D de procedimientos quirúrgicos paso a paso, de GPA Academy.
Material educativo: **todo módulo está pendiente de revisión clínica** hasta que un cirujano lo apruebe.

Estado: **etapa 2 de 5** (motor de pasos y escena 3D). Se puede jugar «Práctica de gestos», un ejercicio de
controles sin contenido clínico. La colecistectomía llega en la etapa 3. Los intentos aún no se guardan.

## Desarrollo

```bash
npm ci
npm run dev        # http://localhost:3000
```

| Comando | Qué hace |
|---|---|
| `npm test` | Esquema de contenido, motor y trazo |
| `npm run build && npm run test:e2e` | Recorridos completos en Chromium, escritorio y móvil, con auditoría WCAG AA |
| `npm run test:db` | Pruebas de RLS en un Postgres temporal (requiere binarios de PostgreSQL, o `DATABASE_URL` de una base vacía) |
| `npm run validate -- archivo.json` | Valida un procedimiento |
| `npm run typecheck` / `npm run build` | Tipos y compilación |

Las pruebas de RLS usan un sustituto mínimo de Supabase (`tests/db/supabase-shim.sql`).
Aún no se han probado contra un proyecto real de Supabase.

## Base de datos

Las migraciones de `supabase/migrations/` se aplican en orden en un proyecto nuevo (`supabase db push`).
El primer administrador se crea desde el editor SQL:

```sql
update public.profiles set role = 'admin' where id = '<uuid del usuario>';
```

## Formato de un procedimiento

Definido en `src/content/schema.ts`; hay un ejemplo no clínico en `content/practice/practica-de-gestos.json`.
Los `target` disponibles están en `src/scene/registry.ts` y el validador comprueba que existan.
Los archivos reales contienen las respuestas: guárdalos en `content/private/`, que git ignora.
La guía completa para agregar módulos llega con la etapa 3.

Detalles de diseño: [docs/architecture.md](docs/architecture.md).
