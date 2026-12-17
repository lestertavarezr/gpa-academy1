# Integrar GPA ACADEMY OS en el programa de sutura del LMS (GPA Academy SaaS platform)

Texto para pegar en la sesión de Claude Code «GPA Academy SaaS platform» (la del LMS en Next.js), abierta en el escritorio.
No autoriza nada sobre producción: trabajar en local o en `gpa-lms-staging` y pedir el OK del dueño antes de desplegar.

## Qué es la app
Simulador educativo de colgajos y suturas, interfaz en español (práctica guiada, laboratorio de sutura con demostración previa y vista 3D, ruta de aprendizaje, evaluación). Datos de ejemplo; todo el contenido figura «revisión por experto: pendiente».

- Repo: `lestertavarezr/gpa-academy1`, rama `claude/eager-brahmagupta-1gb7lh`, carpeta `gpa-academy-os/` (Node 22, Vite + React 18).
- Build estático autónomo, sin backend ni login real (API en memoria): `cd gpa-academy-os && npm ci && npm run build:demo` → `apps/web/dist-demo/` (rutas relativas, `base './'`). Se sirve como carpeta estática.
- La cabeza 3D usa un escaneo con crédito CC BY 3.0 que la app muestra (`CREDITS.md`): conservarlo.

## Qué se pide
Añadir la app al **programa de sutura** del LMS (rutas `/api/programas`, `/api/contenido`, `director/programas/[id]/contenido`, `estudiante/programa/[id]`): por ejemplo servir `dist-demo` como estático (en `public/` o una ruta propia) y crear en ese programa un contenido o enlace que lo abra (iframe o enlace).

La parte de sutura está en `/app/laboratorio/<técnica>` (`punto-simple`, `colchonero-vertical`, `colchonero-horizontal`…). La demo usa `MemoryRouter` y arranca en el panel: abrir directo una técnica requiere pasar una ruta inicial (se puede añadir en la app).

## Pasos sugeridos
1. Traer la rama y construir `dist-demo`.
2. Revisar cómo el LMS modela Programa/Contenido y localizar el programa de sutura.
3. Probar en local o en staging.
4. Proponer el cambio al dueño y esperar su aprobación explícita antes de desplegar a producción.
