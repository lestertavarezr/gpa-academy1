# Sistema visual

Fuente única: `apps/web/src/index.css` (`@theme` y `.lab`). Los componentes usan tokens semánticos, no colores sueltos.

| Token | Uso | App (oscuro) | Laboratorio (claro) |
|---|---|---|---|
| `fg`, `fg-2`, `fg-3` | texto principal, secundario y auxiliar | claros | azul marino y grises azulados |
| `accent` | texto y enlaces de acento | cian claro | cian oscuro |
| `action` / `on-action` | botón principal y opción activa | cian / tinta | azul marino / blanco |
| `warn`, `ok`, `danger` | estados | dorado, verde, rojo claros | versiones oscuras |
| `card`, `well`, `edge` | tarjeta, hueco y borde | azules | blancos y grises |

- **Por qué cambia la acción en claro:** el cian y el dorado de la marca tienen contraste 2,2 y 2,4 sobre blanco; no llegan al 4,5 de WCAG AA.
- **Tipografía:** Outfit (títulos), IBM Plex Sans (texto), IBM Plex Mono (cifras) y Playfair Display solo para el lema.
- **Componentes:** `Button`, `IconButton`, `Segmented` (único selector de opciones), `Panel`, `Badge`, `Notice` en `components/ui.tsx`; iconos en `components/icons.tsx`.
- **Laboratorio:** `components/labframe.tsx` es el marco de los tres laboratorios (cabecera de una línea, panel plegable, pantalla completa y aviso de 3D por software). Si el navegador no permite pantalla completa, ocupa la ventana.
- **Avisos obligatorios:** «Modo demostración» (barra fija y etiqueta en pantalla completa) y «Rev. experto: pendiente» / «Revisión pendiente» se muestran siempre que sean ciertos.
- **Escena:** los cambios de luz, color, grosor y halo viven en `features/*`; las coordenadas de incisiones y colgajos, en `packages/shared`.

Comprobaciones automáticas en `e2e/visual.spec.ts`: espacio del modelo, controles y vértices sin tapar en móvil sin WebGL, motivo de bloqueo, pantalla completa y estado de revisión en las tarjetas.
