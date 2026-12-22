import * as THREE from 'three';

/** Fondo de estudio claro y neutro: no compite con la piel ni tiñe la escena. */
export function makeBackdrop(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d')!;
  const r = g.createLinearGradient(0, 0, 0, 512);
  r.addColorStop(0, '#fbfcfe'); r.addColorStop(0.42, '#f1f5fa'); r.addColorStop(0.6, '#dfe6f0'); r.addColorStop(1, '#c6d0de');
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
  r.addColorStop(0, 'rgba(28,38,58,0.5)'); r.addColorStop(0.6, 'rgba(28,38,58,0.2)'); r.addColorStop(1, 'rgba(28,38,58,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
