# GPA ACADEMY OS

Plataforma educativa de **simulación quirúrgica** de GPA Surgical Interactive · GPA Academy, Santo Domingo, República Dominicana.
Todo el texto de la interfaz está en español. Es **material educativo sobre una figura de práctica**: no sustituye la formación quirúrgica ni constituye una recomendación clínica, y todo el contenido clínico está marcado como **pendiente de revisión por experto** (nunca "validado").

## Qué hay hoy

| Área | Estado |
| --- | --- |
| Acceso (estudiante / instructor / administración), sesión opaca revocable | Funciona |
| Panel con minutos, intentos, puntajes, habilidades a reforzar | Funciona (con aviso cuando incluye datos de ejemplo) |
| **Práctica guiada** de colgajos sobre una cabeza 3D: cortar, levantar, girar y suturar con gestos | Funciona, sin puntaje ([docs/GUIDED_PRACTICE.md](docs/GUIDED_PRACTICE.md)) |
| **Ruta de aprendizaje**: 53 técnicas en 10 niveles, de lo básico a lo complejo, con siguiente paso recomendado | Funciona ([docs/LEARNING_PATH.md](docs/LEARNING_PATH.md)) |
| Biblioteca: 74 fichas (53 interactivas, 21 solo catálogo), búsqueda y 5 filtros | Funciona |
| Laboratorio de **colgajos**: 26 interactivos (+13 solo catálogo) | Funciona |
| Laboratorio de **suturas**: 27 interactivas (+8 solo catálogo) | Funciona |
| Evaluaciones, Mi progreso, Cohorte (instructor/admin) | Funciona |

Detalle de lo hecho, lo hecho con límites y lo pendiente: [docs/STATUS.md](docs/STATUS.md).

## Cómo correrlo

Requisitos: **Node.js 22+**. PostgreSQL 16 lo levanta el propio script (Docker Compose si hay Docker; si no, un PostgreSQL local instalado).

```bash
cd gpa-academy-os
npm run start:local
```

El script instala dependencias, levanta PostgreSQL, aplica migraciones, carga los datos de ejemplo y arranca API y web. Luego abre <http://127.0.0.1:43123>.

Paso a paso, si prefieres hacerlo a mano:

```bash
npm install
docker compose up -d db          # o un PostgreSQL 16 propio; ajusta DATABASE_URL
npm run db:migrate
npm run db:seed
npm run dev                      # API :43124 + web :43123 (Vite hace proxy de /api)
```

Puertos: web **43123**, API **43124**. Variables en `.env.example` (copia a `.env` si quieres cambiarlas; `.env` no se versiona).

### Cuentas de ejemplo

Contraseña de desarrollo para las tres: `GpaDemo-2026`

| Rol | Correo |
| --- | --- |
| Estudiante | `estudiante@gpa.example` |
| Instructor | `instructor@gpa.example` |
| Administración | `admin@gpa.example` |

Son datos de **ejemplo** (`is_example`): la interfaz los rotula como tales. El registro público solo crea estudiantes. La contraseña de ejemplo es solo para desarrollo local; no uses estas cuentas en un despliegue real.

### Modo demostración (sin servidor)

`npm run build:demo` compila la interfaz con una API **en memoria dentro del navegador** (`apps/web/src/lib/demoApi.ts`) y deja una carpeta estática en `apps/web/dist-demo/`, útil para publicar una prueba sin PostgreSQL ni API. Usa el mismo motor de `packages/shared` (puntaje, sesión, analítica, datos de ejemplo), pero **no hay servidor**: los datos se pierden al recargar, la navegación no cambia la URL y el puntaje no tiene valor de autoridad. La interfaz lo avisa con un banner.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run start:local` | Todo en uno (ver arriba) |
| `npm run dev` | API + web en modo desarrollo |
| `npm run typecheck` | TypeScript en los tres paquetes |
| `npm test` | Vitest: motor compartido + integración de la API contra PostgreSQL real |
| `npm run test:e2e` | Playwright (levanta la app si no está corriendo; `PW_CHROMIUM=/ruta/chromium` para usar un Chromium instalado) |

**Las pruebas e2e no requieren preparar PostgreSQL a mano:** `npm run test:e2e` ejecuta `scripts/start-local.sh`, que usa Docker si está disponible (en macOS intenta abrir Docker Desktop) y, si no, un PostgreSQL local (`initdb`), y luego migra, siembra y levanta la API y la web. Si no hay ni Docker ni PostgreSQL instalados, instala uno de los dos (`brew install postgresql@16` en macOS) y vuelve a correr el comando; con `DATABASE_URL` puedes apuntar a una base existente. Si ya tienes la app corriendo con `npm run start:local`, las pruebas la reutilizan.
| `npm run build` | Compilación de producción |
| `npm run build:demo` | Compilación estática en modo demostración (ver arriba) |
| `node scripts/capture-evidence.mjs` | Regenera capturas y video en `docs/evidence/` |

## Estructura

```
apps/web        React 18 + Vite + Tailwind 4 + React Three Fiber (interfaz y visor 3D)
apps/api        Hono + Drizzle + PostgreSQL 16 (autoridad de puntaje y sesión)
packages/shared Geometría, catálogos clínicos versionados, reductor de sesión y puntaje
e2e/            Pruebas de humo con Playwright
docs/           Arquitectura, módulos y estado
```

Más: [docs/GUIDED_PRACTICE.md](docs/GUIDED_PRACTICE.md) · [docs/AUDITORIA_CLINICA.md](docs/AUDITORIA_CLINICA.md) · [docs/LEARNING_PATH.md](docs/LEARNING_PATH.md) · [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/FLAPS_MODULE.md](docs/FLAPS_MODULE.md) · [docs/SUTURE_MODULE.md](docs/SUTURE_MODULE.md) · [docs/STATUS.md](docs/STATUS.md).

## Seguridad en pocas líneas

- Contraseñas con bcrypt (coste 10, implementación `bcryptjs` en JavaScript puro).
- Sesión: token aleatorio de 32 bytes; en la base solo se guarda su SHA-256. Cookie `gpa_session` HttpOnly, SameSite=Lax, 7 días, `Secure` con `NODE_ENV=production`.
- Máximo 25 intentos de acceso por minuto y por IP (en memoria). Detrás de un proxy hay que fijar `TRUST_PROXY=1` para que se confíe en `X-Forwarded-For`; `start:local` ya lo hace porque Vite es el único proxy.
- Un estudiante solo ve sus propios intentos; `/api/instructor/students` responde 403 a estudiantes.
- No hay secretos en el repositorio.

## Límite conocido del puntaje

El servidor **repite las acciones y vuelve a evaluar la geometría**, y descarta cualquier puntaje que mande el cliente. Pero la *lista de acciones* (revisar, marcar, confirmar, mover, ayuda) la manda el navegador y un cliente manipulado podría fabricarla (por ejemplo, para evitar saltos de secuencia). La parte geométrica (precisión y cierre) sí deriva de los puntos y pasadas enviados y no de lo que el cliente declare. Esta plataforma es de práctica y formación, no un examen con valor oficial.
