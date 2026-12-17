import * as THREE from 'three';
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

import meshUrl from './assets/head-mesh.json?url';
import colorUrl from './assets/Map-COL.jpg';
import normalUrl from './assets/Infinite-Level_02_Tangent_SmoothUV.jpg';

/** Mitad del lado del mapa de alturas, en unidades de la malla (la cabeza mide ≈ 3,6 de ancho). */
export const FIELD_HALF = 1.05;
/** Punto aproximado de la mejilla (derecha de quien mira) donde se apoya el ejercicio. */
const CHEEK_TARGET: [number, number, number] = [1.0, 0.95, 1.6];

interface MeshJson { position: string; normal: string; uv: string; index: string }
const bytes = (b64: string): ArrayBuffer => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
const f32 = (b64: string) => new Float32Array(bytes(b64));
const u16 = (b64: string) => new Uint16Array(bytes(b64));

let cache: Promise<HeadData> | null = null;

export function loadHead(): Promise<HeadData> {
  if (!cache) {
    cache = (async () => {
      const [mesh, map, normalMap] = await Promise.all([
        fetch(meshUrl).then((r) => { if (!r.ok) throw new Error('No se pudo descargar la malla de la cabeza.'); return r.json() as Promise<MeshJson>; }),
        new THREE.TextureLoader().loadAsync(colorUrl),
        new THREE.TextureLoader().loadAsync(normalUrl),
      ]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(f32(mesh.position), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(f32(mesh.normal), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(f32(mesh.uv), 2));
      g.setIndex(new THREE.BufferAttribute(u16(mesh.index), 1));
      g.computeBoundingSphere();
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
