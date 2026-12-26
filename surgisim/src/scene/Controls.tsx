'use client';

import { useMemo, useRef, type KeyboardEvent } from 'react';
import { Vector3 } from 'three';
import { beginStroke, followSegment, keyboardStep, undoStroke, type Point } from '../engine/trace';
import { activeGuides, helpTarget, isTrace, traceOf, useSim, visibleView } from '../ui/store';
import { curveOf, guidePoints, pointAt } from './geometry';
import { Pinned, pointerPosition, toScreen } from './overlay';
import type { Guide, SceneData, TraceGesture } from './registry';

function Ports({ scene }: { scene: SceneData }) {
  const hint = useSim(helpTarget);
  const done = useSim((s) => s.view?.done);
  const ports = useMemo(() => scene.ports.map((p) => ({ ...p, at: new Vector3(...p.position) })), [scene]);
  return ports.map((port, i) => (
    <Pinned key={port.id} position={port.at}>
      <button
        type="button"
        // Smaller once taken, to leave the trocar in sight.
        className={`node ${done?.some((d) => d.startsWith(`select_instrument:${port.id}:`)) ? '!size-6 !text-xs' : ''}`}
        data-port={port.id}
        data-hint={hint === port.id}
        aria-label={port.label}
        title={port.label}
        onClick={() => {
          const { held, send } = useSim.getState();
          if (held) void send({ type: 'select_instrument', target: port.id, instrument: held });
        }}
      >
        {port.mark ?? i + 1}
      </button>
    </Pinned>
  ));
}

function ClipPoints({ scene }: { scene: SceneData }) {
  const hint = useSim(helpTarget);
  const done = useSim((s) => s.view?.done);
  const points = useMemo(
    () => scene.markers.map((m) => ({ ...m, position: curveOf(scene.tubes[m.tube]).getPointAt(m.at) })),
    [scene],
  );
  return points
    .filter((m) => !done?.includes(`clip:${m.id}`))
    .map((m) => (
      <Pinned key={m.id} position={m.position}>
        <button
          type="button"
          className="node !size-7 !text-xs"
          data-hint={hint === m.id}
          aria-label={`Colocar clip: ${m.label}`}
          title={m.label}
          onClick={() => void useSim.getState().send({ type: 'clip', target: m.id, precision: null })}
        >
          {m.id.at(-1)}
        </button>
      </Pinned>
    ));
}

function Landmarks({ scene }: { scene: SceneData }) {
  const view = useSim(visibleView);
  const hint = useSim(helpTarget);
  const done = useSim((s) => s.view?.done);
  // Letters stay put when a spot is done.
  const spots = useMemo(
    () =>
      scene.landmarks.map((l, i) => ({ ...l, letter: String.fromCharCode(65 + i), at: new Vector3(...l.position) })),
    [scene],
  );
  return spots
    .filter((l) => l.view === view && !done?.includes(`identify:${l.id}`))
    .map((l) => (
      <Pinned key={l.id} position={l.at}>
        <button
          type="button"
          className="node !size-7 !text-xs"
          data-landmark={l.id}
          data-hint={hint === l.id}
          aria-label={`Señalar: ${l.label}`}
          title={l.label}
          onClick={() => void useSim.getState().send({ type: 'identify', target: l.id, precision: null })}
        >
          {l.letter}
        </button>
      </Pinned>
    ));
}

const VERB: Record<TraceGesture, string> = { cut: 'Cortar', suture: 'Suturar', retract: 'Traccionar' };

function GuideHandle({ scene, guide, gesture }: { scene: SceneData; guide: Guide; gesture: TraceGesture }) {
  const hint = useSim((s) => helpTarget(s) === guide.id);
  const trace = useSim((s) => traceOf(s, guide.id));
  const setTrace = useSim((s) => s.setTrace);
  const points = useMemo(() => guidePoints(scene, guide), [scene, guide]);
  const position = useMemo(() => pointAt(points, trace.progress), [points, trace.progress]);
  const last = useRef<Point | null>(null);

  const onKeyDown = (e: KeyboardEvent) => {
    const forward = ['ArrowRight', 'ArrowDown', 'Enter', ' '].includes(e.key);
    const back = ['ArrowLeft', 'ArrowUp', 'Backspace'].includes(e.key);
    if (!forward && !back) return;
    e.preventDefault();
    setTrace(guide.id, gesture, forward ? keyboardStep(trace, 0.1) : undoStroke(trace));
  };

  return (
    <Pinned position={position}>
      <button
        type="button"
        role="slider"
        className="node !size-7"
        data-guide={guide.id}
        data-hint={hint}
        aria-label={`${VERB[gesture]}: ${guide.label}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(trace.progress * 100)}
        title={guide.label}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = pointerPosition(e);
          setTrace(guide.id, gesture, beginStroke(trace));
        }}
        onPointerMove={(e) => {
          if (!last.current) return;
          const to = pointerPosition(e);
          const now = traceOf(useSim.getState(), guide.id);
          const next = followSegment(now, points.map(toScreen), last.current, to);
          last.current = to;
          if (next !== now) setTrace(guide.id, gesture, next);
        }}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
      >
        <span className="size-2 rounded-full bg-current" />
      </button>
    </Pinned>
  );
}

/** Names of the structures on screen. */
export function Labels({ scene }: { scene: SceneData }) {
  const view = useSim(visibleView);
  const shown = useSim((s) => s.labels && s.mode !== 'evaluation');
  const hidden = useSim((s) => (s.anatomy ? s.hiddenLayers : none));
  const done = useSim((s) => s.view?.done);
  const pins = useMemo(() => scene.structures.map((s) => ({ ...s, at: new Vector3(...s.anchor) })), [scene]);
  if (!shown) return null;
  return pins
    .filter((s) => scene.layers.find((l) => l.id === s.layer)?.view === view && !hidden.includes(s.layer))
    .filter((s) => s.id !== 'peritoneum' || !done?.includes('cut:peritoneum-line'))
    .map((s) => (
      <Pinned key={s.id} position={s.at}>
        <div className="pin">
          <span>{s.label}</span>
        </div>
      </Pinned>
    ));
}
const none: string[] = [];

/** What can be touched in the scene with the current tool. */
export function Controls({ scene }: { scene: SceneData }) {
  const view = useSim(visibleView);
  const tool = useSim((s) => s.tool);
  const active = useSim((s) => !s.anatomy && s.view?.status === 'in_progress');
  const done = useSim((s) => s.view?.done);

  if (!active) return null;
  if (tool === 'instruments' && view === 'external') return <Ports scene={scene} />;
  if (tool === 'clip' && view === 'laparoscopic') return <ClipPoints scene={scene} />;
  if (tool === 'identify') return <Landmarks scene={scene} />;
  if (!isTrace(tool)) return null;
  return activeGuides(scene, view, tool, done).map((g) => (
    <GuideHandle key={g.id} scene={scene} guide={g} gesture={tool} />
  ));
}
