# GPA SurgiSim

Simulador web 3D de procedimientos quirúrgicos paso a paso, de GPA Academy.
Material educativo: **todo módulo está pendiente de revisión clínica** hasta que un cirujano lo apruebe.

Estado: **etapa 3 de 5**. La colecistectomía laparoscópica se puede jugar completa si existe su archivo en
`content/private/`, que no está en git porque contiene las respuestas. Sin él solo se abre «Práctica de gestos», un
ejercicio de controles sin contenido clínico. La portada lista otros 20 procedimientos en preparación
(`src/content/catalogue.ts`). Los intentos aún no se guardan.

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
Guía completa: [docs/agregar-procedimiento.md](docs/agregar-procedimiento.md).

Detalles de diseño: [docs/architecture.md](docs/architecture.md).
