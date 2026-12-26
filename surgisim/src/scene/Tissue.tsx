'use client';

import { useEffect, useMemo } from 'react';
import { useSim } from '../ui/store';
import { Color, DoubleSide, FrontSide, MeshLambertMaterial, MeshPhysicalMaterial, type Texture } from 'three';

export interface TissueProps {
  color: string;
  /** Colour towards the silhouette, where light scatters through living tissue. */
  rim?: string;
  /** Colour variation and surface relief, and how fine they are. */
  mottle?: number;
  bump?: number;
  scale?: number;
  gloss?: number;
  map?: Texture;
  vertexColors?: boolean;
  transparent?: boolean;
  selected?: boolean;
}

const NOISE = /* glsl */ `
varying vec3 vTissue;
uniform vec3 uRim;
uniform float uMottle, uBump, uScale;
float tHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float tNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(tHash(i), tHash(i + vec3(1,0,0)), f.x), mix(tHash(i + vec3(0,1,0)), tHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(tHash(i + vec3(0,0,1)), tHash(i + vec3(1,0,1)), f.x), mix(tHash(i + vec3(0,1,1)), tHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float tFbm(vec3 p) { return 0.55 * tNoise(p) + 0.28 * tNoise(p * 2.3) + 0.17 * tNoise(p * 5.1); }
`;

/** Moist living tissue: physical material plus object-space mottling, relief and a soft rim. */
export function Tissue(props: TissueProps) {
  const {
    color,
    rim = '#f3b7a0',
    mottle = 0.3,
    bump = 0.012,
    scale = 3,
    gloss = 0.5,
    map,
    vertexColors,
    transparent,
    selected,
  } = props;
  const detailed = useSim((s) => s.detailed);
  const material = useMemo(() => {
    if (!detailed) {
      return new MeshLambertMaterial({
        color,
        map: map ?? null,
        vertexColors: vertexColors ?? false,
        transparent: transparent ?? false,
        depthWrite: !transparent,
        side: transparent ? DoubleSide : FrontSide,
      });
    }
    const m = new MeshPhysicalMaterial({
      color,
      map: map ?? null,
      vertexColors: vertexColors ?? false,
      transparent: transparent ?? false,
      depthWrite: !transparent,
      side: transparent ? DoubleSide : FrontSide,
      roughness: 0.62 - gloss * 0.2,
      clearcoat: gloss,
      clearcoatRoughness: 0.32,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uRim = { value: new Color(rim) };
      shader.uniforms.uMottle = { value: mottle };
      shader.uniforms.uBump = { value: bump };
      shader.uniforms.uScale = { value: scale };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTissue;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvTissue = (modelMatrix * vec4(position, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${NOISE}`)
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          float tH = tFbm(vTissue * uScale);
          float tFine = tFbm(vTissue * uScale * 4.0 + 7.0);
          float tHeight = (tH + 0.35 * tFine) * uBump;
          vec3 tX = dFdx(-vViewPosition), tY = dFdy(-vViewPosition);
          vec3 tR1 = cross(tY, normal), tR2 = cross(normal, tX);
          float tDet = dot(tX, tR1);
          vec3 tGrad = sign(tDet) * (dFdx(tHeight) * tR1 + dFdy(tHeight) * tR2);
          normal = normalize(abs(tDet) * normal - tGrad);
          diffuseColor.rgb *= 1.0 + uMottle * (tH - 0.5) * 2.0 + uMottle * 0.35 * (tFine - 0.5);
          float tEdge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, uRim * (0.4 + 0.6 * diffuseColor.rgb), tEdge * 0.55);`,
        )
        .replace(
          '#include <clearcoat_normal_fragment_maps>',
          '#include <clearcoat_normal_fragment_maps>\nclearcoatNormal = normalize(mix(clearcoatNormal, normal, 0.7));',
        );
    };
    m.customProgramCacheKey = () => 'tissue';
    return m;
  }, [color, rim, mottle, bump, scale, gloss, map, vertexColors, transparent, detailed]);

  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    material.emissive.set(selected ? '#1f7f88' : '#000000');
    material.emissiveIntensity = 0.55;
  }, [material, selected]);

  return <primitive object={material} attach="material" />;
}
