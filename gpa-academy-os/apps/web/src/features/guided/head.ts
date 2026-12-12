import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildHeightField, makeFrame, type Frame, type HeightField } from '@gpa/shared';

/**
 * Superficie de práctica: escaneo de cabeza de Lee Perry-Smith / Infinite-Realities (vía three.js, CC BY 3.0),
 * con textura de color y mapa de normales de InfiniteScan. Atribución completa en CREDITS.md de esta carpeta
 * y en la sección «Créditos» de la práctica guiada.
 */
export interface HeadData {
  geometry: THREE.BufferGeometry;
  frame: Frame;
  field: HeightField;
  map: THREE.Texture;
  normalMap: THREE.Texture;
}

const url = (name: string) => new URL(`${import.meta.env.BASE_URL}assets/head/${name}`, window.location.href).href;

/** Mitad del lado del mapa de alturas, en unidades de la malla (la cabeza mide ≈ 3,6 de ancho). */
export const FIELD_HALF = 1.05;
/** Punto aproximado de la mejilla (derecha de quien mira) donde se apoya el ejercicio. */
const CHEEK_TARGET: [number, number, number] = [1.0, 0.95, 1.6];

let cache: Promise<HeadData> | null = null;

export function loadHead(): Promise<HeadData> {
  if (!cache) {
    cache = (async () => {
      const [gltf, map, normalMap] = await Promise.all([
        new GLTFLoader().loadAsync(url('LeePerrySmith.glb')),
        new THREE.TextureLoader().loadAsync(url('Map-COL.jpg')),
        new THREE.TextureLoader().loadAsync(url('Infinite-Level_02_Tangent_SmoothUV.jpg')),
      ]);
      let geometry: THREE.BufferGeometry | null = null;
      gltf.scene.traverse((o) => { if (!geometry && (o as THREE.Mesh).isMesh) geometry = (o as THREE.Mesh).geometry; });
      if (!geometry) throw new Error('El modelo de cabeza no contiene malla.');
      const g = geometry as THREE.BufferGeometry;
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const pos = g.getAttribute('position').array, nor = g.getAttribute('normal').array, uv = g.getAttribute('uv').array, idx = g.getIndex()!.array;
      const frame = makeFrame(pos, nor, CHEEK_TARGET, [0, 1, 0], 0.3);
      const field = buildHeightField(pos, uv, idx, frame, FIELD_HALF, 224);
      return { geometry: g, frame, field, map, normalMap };
    })().catch((e) => { cache = null; throw e; });
  }
  return cache;
}
