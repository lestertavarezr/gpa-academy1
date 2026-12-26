# GPA SurgiSim

Simulador web 3D de procedimientos quirúrgicos paso a paso, de GPA Academy.
Material educativo: **todo módulo está pendiente de revisión clínica** hasta que un cirujano lo apruebe.

Estado: **etapa 4 de 5**. La colecistectomía laparoscópica se puede jugar completa si existe su archivo en
`content/private/`, que no está en git porque contiene las respuestas. Sin él solo se abre «Práctica de gestos», un
ejercicio de controles sin contenido clínico. La portada lista otros 20 procedimientos en preparación
(`src/content/catalogue.ts`). Cada intento terminado recibe una puntuación y un reporte por fase, con descarga en PDF.

## Desarrollo

```bash
npm ci
npm run dev        # http://localhost:3000
```

Sin configurar nada funciona en **modo local**: sin cuentas, y los intentos se borran al reiniciar el servidor.
Para guardarlos hace falta Supabase (más abajo).

| Comando | Qué hace |
|---|---|
| `npm test` | Esquema de contenido, motor y trazo |
| `npm run build && npm run test:e2e` | Recorridos completos en Chromium, escritorio y móvil, con auditoría WCAG AA |
| `npm run test:db` | Pruebas de RLS en un Postgres temporal (requiere binarios de PostgreSQL, o `DATABASE_URL` de una base vacía) |
| `npm run build && npm run test:stack` | Cuentas, correos, permisos y guardado contra los servicios reales de Supabase en Docker |
| `npm run validate -- archivo.json` | Valida un procedimiento |
| `npm run typecheck` / `npm run build` | Tipos y compilación |

`test:db` usa un sustituto mínimo de Supabase (`tests/db/supabase-shim.sql`). `test:stack` usa sus servicios de cuentas
(GoTrue) y de datos (PostgREST). Aún no se ha probado contra un proyecto alojado en supabase.com.

## Poner en marcha con Supabase

1. Crea un proyecto y aplica las migraciones de `supabase/migrations/` en orden (`supabase db push`).
2. En *Authentication → URL Configuration*, pon la dirección del sitio y permite `https://<tu-dominio>/auth/callback**`.
3. Configura un servidor de correo propio (*SMTP*): el que trae Supabase es solo para pruebas y envía muy pocos mensajes.
4. Copia `.env.example` como `.env.local` y complétalo. En Vercel, pon las mismas tres variables; sin ellas no arranca.
5. Publica el contenido. Las respuestas quedan en la base de datos, así que el archivo no hace falta en el servidor:

   ```bash
   npm run publish-content -- content/private/colecistectomia-laparoscopica.json
   ```

   Si el contenido cambió se crea una versión nueva, que necesita otra revisión clínica. Si no cambió, no hace nada.
6. Crea tu cuenta en la aplicación y date permisos desde el editor SQL:

   ```sql
   update public.profiles set role = 'admin', is_clinical_reviewer = true where id = '<uuid del usuario>';
   ```

Cualquiera puede crear una cuenta de estudiante. Para evitarlo, desactiva el registro en *Authentication → Sign In / Up*.

## Puntuación

Cada parte va de 0 a 100 y pesa lo que indique `scoring.weights` del procedimiento (`src/scoring/score.ts`):

| Parte | Cálculo |
|---|---|
| Precisión | Media de los gestos medidos. Con teclado no hay trazo: su peso se reparte entre las demás |
| Orden | Gestos correctos entre todos los del caso más los intentos fuera de orden |
| Decisiones | Respuestas correctas entre todas las del caso |
| Tiempo | 100 dentro del límite; baja hasta 0 al doble del límite |

Un error crítico detiene el caso y nunca aprueba: lo que quedó por hacer cuenta como no hecho y el tiempo vale 0.
Solo Evaluación aprueba o reprueba; en Guiado la nota es orientativa.

## Formato de un procedimiento

Definido en `src/content/schema.ts`; hay un ejemplo no clínico en `content/practice/practica-de-gestos.json`.
Los `target` disponibles están en `src/scene/registry.ts` y el validador comprueba que existan.
Los archivos reales contienen las respuestas: guárdalos en `content/private/`, que git ignora.
Guía completa: [docs/agregar-procedimiento.md](docs/agregar-procedimiento.md).

Detalles de diseño: [docs/architecture.md](docs/architecture.md).
