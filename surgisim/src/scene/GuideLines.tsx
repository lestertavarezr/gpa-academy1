'use client';

import { Line } from '@react-three/drei';
import { useMemo } from 'react';
import { activeGuides, helpTarget, traceOf, useSim, visibleView } from '../ui/store';
import { guidePoints, pointAt } from './geometry';
import type { Guide, SceneData } from './registry';

/** The drawn part of the cut and suture guides; the handles are in Controls. */
function GuideLine({ scene, guide }: { scene: SceneData; guide: Guide }) {
  const hint = useSim((s) => helpTarget(s) === guide.id);
  const { progress } = useSim((s) => traceOf(s, guide.id));
  const points = useMemo(() => guidePoints(scene, guide), [scene, guide]);
  const passed = Math.floor(progress * (points.length - 1)) + 1;
  return (
    <>
      <Line
        points={points}
        color={hint ? '#ffd45c' : '#eafcfd'}
        lineWidth={3}
        dashed
        dashSize={0.06}
        gapSize={0.045}
        depthTest={false}
        transparent
        renderOrder={2}
      />
      {progress > 0 && (
        <Line
          points={[...points.slice(0, passed), pointAt(points, progress)]}
          color="#ff7a66"
          lineWidth={5}
          depthTest={false}
          transparent
          renderOrder={3}
        />
      )}
    </>
  );
}

export function GuideLines({ scene }: { scene: SceneData }) {
  const view = useSim(visibleView);
  const tool = useSim((s) => s.tool);
  const active = useSim((s) => !s.anatomy && s.view?.status === 'in_progress');
  const done = useSim((s) => s.view?.done);
  return activeGuides(scene, view, active ? tool : 'explore', done).map((g) => (
    <GuideLine key={g.id} scene={scene} guide={g} />
  ));
}
