'use client';

import type { ThreeElements } from '@react-three/fiber';
import { useSim } from '../ui/store';

type Look = Pick<
  ThreeElements['meshPhysicalMaterial'],
  'color' | 'map' | 'side' | 'transparent' | 'opacity' | 'metalness' | 'roughness' | 'clearcoat' | 'clearcoatRoughness'
>;

/**
 * Surface of anything that is not tissue. Without a GPU, preparing the full
 * material can freeze the page for seconds, so light graphics use a simple one.
 */
export function Finish({ metalness, roughness, clearcoat, clearcoatRoughness, ...look }: Look) {
  const detailed = useSim((s) => s.detailed);
  // With nothing to reflect, bare metal would look like white plastic.
  if (!detailed) return <meshLambertMaterial {...look} color={Number(metalness) > 0.5 ? '#98a4a9' : look.color} />;
  if (clearcoat === undefined) return <meshStandardMaterial {...look} metalness={metalness} roughness={roughness} />;
  return (
    <meshPhysicalMaterial
      {...look}
      metalness={metalness}
      roughness={roughness}
      clearcoat={clearcoat}
      clearcoatRoughness={clearcoatRoughness}
    />
  );
}
