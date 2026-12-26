# GPA SurgiSim

Simulador web 3D de procedimientos quirúrgicos paso a paso, de GPA Academy.
Material educativo: **todo módulo está pendiente de revisión clínica** hasta que un cirujano lo apruebe.

Estado: **etapa 1 de 5** (arquitectura y esquema). Todavía no hay simulación jugable.

## Desarrollo

```bash
npm ci
cp .env.example .env.local
npm run dev
```

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas del esquema de contenido |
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

Definido en `src/content/schema.ts`; hay un ejemplo no clínico en `tests/fixtures/demo-procedure.json`.
Los archivos reales contienen las respuestas: guárdalos en `content/private/`, que git ignora.
La guía completa para agregar módulos llega con la etapa 3.

Detalles de diseño: [docs/architecture.md](docs/architecture.md).
