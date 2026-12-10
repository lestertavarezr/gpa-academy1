import * as THREE from 'three';

/** Fondo del quirófano: degradado radial azul marino con un halo cian muy suave detrás del campo. */
export function makeBackdrop(): THREE.CanvasTexture {
  // Degradado vertical para una esfera: base casi negra, halo azul-cian en el horizonte, cúpula oscura arriba.
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d')!;
  const r = g.createLinearGradient(0, 0, 0, 512);
  r.addColorStop(0, '#050d1b'); r.addColorStop(0.38, '#0b2342'); r.addColorStop(0.5, '#215f95'); r.addColorStop(0.68, '#15426f'); r.addColorStop(1, '#0a2243');
  g.fillStyle = r; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sombra de contacto suave bajo el bloque de tejido (alfa radial). */
export function makeBlobShadow(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(128, 128, 20, 128, 128, 128);
  r.addColorStop(0, 'rgba(0,0,0,0.75)'); r.addColorStop(0.6, 'rgba(0,0,0,0.35)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
