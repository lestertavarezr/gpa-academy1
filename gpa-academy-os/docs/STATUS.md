# Estado

Última verificación: `npm run typecheck`, `npm test` (219 pruebas) y `npm run build` limpios; Playwright 36/36 (`npm run test:e2e`) contra la app corriendo con PostgreSQL 16 real, incluida la prueba de solapamiento de la tarjeta de puntaje a 1440×900. El CI también las ejecuta con un PostgreSQL 16 de servicio.

## Hecho

- Monorepo (`apps/web`, `apps/api`, `packages/shared`), `npm run start:local` de un solo comando, docker-compose de PostgreSQL 16, migraciones SQL con registro en `schema_migrations`, seed repetible.
- Auth con tres roles, bcrypt coste 10, token opaco (solo SHA-256 en base), cookie HttpOnly/SameSite=Lax/7 días (`Secure` en producción), registro público solo estudiantes, límite de 25 accesos/min/IP.
- API completa (salud, auth, procedimientos, intentos con repetición de acciones y reevaluación geométrica en servidor, analítica, cohorte).
- Motor común (modos, acciones, puntaje 0,22/0,43/0,25/0,10, saltos de secuencia, ayudas).
- Colgajos: 26 interactivos + 13 de catálogo. Suturas: 27 interactivas + 8 de catálogo. Biblioteca de **74** fichas con búsqueda y filtros (especialidad, región, dificultad, tipo, formato) y ficha con descripción, pasos, notas y referencias.
- Visor 3D procedural con PBR, ACES, SMAA y, en `high`, MSAA×2, N8AO, Bloom y viñeta; calidad adaptativa expuesta en `document.body.dataset.render`; plano 2D de respaldo si falla WebGL.
- **Ruta de aprendizaje** de 10 niveles con las 53 técnicas interactivas, avance por escalones (guiado 60 / práctica 70 / evaluación 80), siguiente paso recomendado y resumen tras cada intento. Orden y umbrales **pendientes de revisión por el cirujano responsable**.
- Visor 3D con bloque de tejido en capas, sombras, lecho cruento, guía de arco/sector con el ángulo en vivo, colgajo con espesor, hilo y aguja con volumen, y selector manual de calidad.
- Laboratorios con las **acciones y las medidas pegadas al simulador**; el Kessler se dibuja sobre un **tendón seccionado** (sin bloque de piel).
- **Auditoría de calidad** (recorrido de las técnicas interactivas por la interfaz con la figura de referencia: todas puntúan 99–100; recorrido de todas las pantallas en escritorio y móvil y de su 3D sin errores). Corregido: animación que podía dejar la pantalla en blanco, aviso de error en español, mensajes de conexión, regreso al inicio de sesión al vencer la sesión, límite de cuerpo, contraseñas > 72 bytes, limpieza de sesiones e intentos abandonados, PostgreSQL de Docker solo en 127.0.0.1, progreso de la ruta sin el tope de 300 intentos, objetivos táctiles pequeños y un arranque local más claro (Docker apagado, puertos ocupados).
- **Auditoría clínica del contenido** ([AUDITORIA_CLINICA.md](AUDITORIA_CLINICA.md)): se corrigieron fichas imprecisas (Donati, Connell, Y-V, polea, Parker-Kerr, glabelar, Abbe, hélice…), se pasaron a catálogo la W-plastia y Webster 30° (su figura no las representaba) y los colgajos de comparación con una figura avisan de lo que son. **No es una validación clínica**: todo sigue *pendiente* de revisión por el cirujano responsable.
- Panel, Evaluaciones, Mi progreso y Cohorte con aviso de datos de ejemplo.
- Menú lateral (escritorio) y desplegable (móvil).
- CI en GitHub Actions.

## Hecho, con límites explícitos

- **Puntaje**: la lista de acciones la manda el cliente y podría fabricarse; la parte geométrica sí se reevalúa en el servidor (ver README).
- **Contenido clínico**: 100 % *pendiente* de revisión por experto (la auditoría clínica de la plataforma la hizo un asistente de IA con conocimiento general de la literatura: no sustituye la revisión de un cirujano); los mm son de una figura de práctica; la referencia de cada ficha puede decir "referencia pendiente de revisión" en lugar de inventar una cita.
- **Colgajos "añadidos"**: ajuste a una construcción de referencia, no simulación del tejido. Solapamiento inicial en O-Z (≈ 0,27), Karapandzic (≈ 0,10) y Webster 30° (≈ 0,02).
- **Suturas**: geometría de pasadas sobre herida lineal; profundidad dibujada comprimida en 3D; el acercamiento es un índice, no una fuerza.
- **Calidad 3D**: los umbrales de fps los decide el gobernador según el hardware de cada usuario. Aquí el render es por software (muy lento), así que solo se ha comprobado que el nivel `high` se dibuja bien fijándolo a mano con el selector; **su fluidez en una GPU real no está medida**.
- **Video de evidencia**: armado con capturas periódicas (el grabador de Playwright no funcionó con el Chromium de este entorno); es de baja fluidez.
- **bcryptjs** en lugar de bcrypt nativo (mismo formato de hash).

## Pendiente

- **Anatomía 3D**, **Instrumental quirúrgico** y **Animaciones**: se quitaron de la aplicación (menú y rutas); no hay nada de eso por hacer salvo que se retome.
- Revisión por expertos del contenido clínico y de las referencias bibliográficas de cada ficha.
- Modelos 3D/HDRI externos (carpeta reservada: `apps/web/public/models/`).
- Medir el rendimiento del nivel `high` en GPU real y ajustar umbrales.
- Prueba de accesibilidad completa (hay roles ARIA y foco visible, pero no se ha auditado con lector de pantalla).
- **No hay todavía una ruta de producción**: `npm run build` genera la web, pero ningún proceso sirve la web compilada junto con la API (hoy se corre con el servidor de desarrollo). Falta un `start:prod` que sirva `apps/web/dist` con cabeceras de seguridad.
- Antes de un despliegue real: HTTPS, `NODE_ENV=production`, `TRUST_PROXY` según el proxy, rotación de la contraseña de ejemplo o no sembrar cuentas de ejemplo, límite de intentos en almacén compartido si hay varias instancias.

## Evidencia

Capturas de escritorio (1440×900) y móvil (390×844), panel, biblioteca, un colgajo (Limberg), una sutura (punto simple) y una ficha de catálogo (DIEP), más un video corto: [docs/evidence/](evidence/). Se regeneran con `node scripts/capture-evidence.mjs`.
