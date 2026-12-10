# Arquitectura

## Decisiones fijas

- **Hono**, no Express. **Drizzle + SQL escrito a mano**, no Prisma: las migraciones son archivos `.sql` en `apps/api/drizzle/` y un ejecutor mínimo (`src/db/migrate.ts`) las aplica y las registra en `schema_migrations`.
- **Sesión opaca y revocable**, no JWT: cookie con un token aleatorio de 32 bytes; la base guarda solo su SHA-256, así que cerrar sesión (o borrar la fila) la revoca al instante.
- **Sistema visual propio** (Tailwind 4 con tokens en `@theme`): sin biblioteca de componentes.
- **Geometría 100 % procedural**: sin GLB ni HDRI. `apps/web/public/models/` queda reservada (ver su README).
- `bcryptjs` (JavaScript puro) en vez de `bcrypt` nativo: evita compilar módulos nativos en `npm install`; mismo formato `$2a/$2b$10$`.

## Monorepo

```
packages/shared   ← única fuente de verdad del dominio
apps/api          ← usa shared como AUTORIDAD
apps/web          ← usa shared como VISTA PREVIA
```

`packages/shared` contiene la geometría (`geometry/math`), el motor común de sesión y puntaje (`common/`), los módulos `flaps/` y `sutures/`, el catálogo de la biblioteca (`library/`) y `evaluateAttempt` (`attempt.ts`), que despacha por módulo. Como el navegador y el servidor ejecutan **el mismo código**, la vista previa del navegador coincide con el puntaje oficial; si difiere, la interfaz lo dice y vale el del servidor.

## Motor común de simulación

Modos **guiado / práctica / evaluación**: cambian la asistencia (pista, referencia visible, medidas), **no la fórmula**.

Acciones registradas: `revisar`, `marcar`, `confirmar`, `mover`, `ayuda`. El reductor (`common/session.ts`) cuenta *saltos de secuencia* (marcar sin revisar; lanzar la transferencia antes de confirmar) y ayudas. Volver a marcar antes de entregar no es un salto: solo exige confirmar otra vez.

Puntaje 0–100:

```
0,22 · pasos  +  0,43 · precisión media de los controles  +  0,25 · cierre/aproximación  +  0,10 · secuencia
secuencia = max(0, 1 − 0,34 · saltos)        (0 si no hay pasos ni saltos)
entrega vacía = 0
```

Un *control* tiene banda de crédito completo y de crédito cero (`makeControl` / `bandScore`); por debajo de 0,8 se considera **no logrado** y alimenta la retroalimentación y las "habilidades a reforzar".

## API

| Ruta | Notas |
| --- | --- |
| `GET /api/health` | `{ ok, db }` |
| `POST /api/auth/register` · `login` · `logout`, `GET /api/auth/me` | registro solo crea estudiantes; mismo error para usuario inexistente y contraseña errónea |
| `GET /api/procedures`, `/api/procedures/:id` | catálogo desde `shared`, sincronizado a la tabla `procedures` al arrancar; incluye el aviso de limitaciones |
| `POST /api/attempts` | abre un intento (rechaza técnicas solo de catálogo con 422) |
| `POST /api/attempts/:id/complete` | recibe `submission` + `actions`, **recalcula** y guarda; 409 si ya estaba completado |
| `GET /api/attempts` | solo los del propio usuario (filtro `?mode=`) |
| `GET /api/me/analytics` | minutos (tope 2 h por intento), puntajes, habilidades, por modo y módulo |
| `GET /api/instructor/students` | instructor/admin; 403 para estudiantes |

Los POST exigen `Content-Type: application/json`.

## Base de datos

Tablas: `users`, `sessions`, `procedures`, `attempts`. Los datos de ejemplo llevan `is_example = true`; el seed solo borra y recrea intentos de ejemplo y nunca toca intentos reales ni usuarios.

## Visor 3D (`apps/web/src/features/scene`)

- Plano de la figura en un grupo con rotación `[-π/2, 0, 0]`: (x, y, altura) del plano → mundo (x, z_arriba, −y). Los clics usan `worldToLocal`, con filtro `delta > 4` para no confundir orbitar con marcar.
- Piel: plano de 48×48 desplazado por `skinHeight` (suma de senos), `MeshPhysicalMaterial` con mapas de color, rugosidad y relieve **procedurales** (2048 px; 1024 en pantallas angostas) generados en canvas.
- Luz principal, luz de borde dorada (`#e6c56a`, 0,22) y entorno de `Lightformer`; tonemapping ACES Filmic.
- **Niveles de calidad** (`document.body.dataset.render`):
  - `reduced`: dpr 1; SMAA + tonemapping. Es el inicio en pantallas < 640 px y no sube.
  - `balanced`: dpr hasta 1,5; SMAA + tonemapping. Es el inicio en escritorio.
  - `high`: dpr hasta 2; añade MSAA×2, N8AO (`halfRes`, radio 0,12, intensidad 0,22), Bloom (umbral 0,9, intensidad 0,18) y Viñeta (offset 0,2, oscuridad 0,45). Se entra solo tras unos 45 fps sostenidos durante unos segundos y se sale por debajo de 30 fps.
  - Bajada a `reduced` si hay menos de ~22 fps sostenidos.
- Si WebGL no está disponible o la escena falla, un límite de errores deja el **plano 2D** (SVG) funcionando con las mismas reglas.
- Three.js, R3F y postprocesado van en un *chunk* aparte que solo se descarga al abrir un simulador (`React.lazy`).

## Navegación

`/` → `/app`; `/entrar`, `/registro`; `/app` (Panel), `/app/anatomia` (en desarrollo), `/app/tecnicas`, `/app/tecnicas/:id`, `/app/instrumentos` (en desarrollo), `/app/laboratorio`, `/app/laboratorio/:id`, `/app/animaciones` (en desarrollo), `/app/evaluaciones`, `/app/progreso`, `/app/cohorte` (solo instructor/admin). Cualquier otra ruta → `/app`. `/app` exige sesión. Menú lateral en escritorio y desplegable en móvil.

## Pruebas

- **Vitest** (169): motor compartido (flaps 72 + encuadre 30, suturas 41, biblioteca 4) e integración de la API contra PostgreSQL real (22).
- **Playwright** (12): acceso y roles, aviso de ejemplo, biblioteca, recorrido de un colgajo y una sutura con puntaje del servidor, reglas de cada modo, clic en 3D, móvil.
- **CI**: `.github/workflows/gpa-academy-os.yml` (PostgreSQL 16 como servicio): tipos, Vitest, build, Playwright.
