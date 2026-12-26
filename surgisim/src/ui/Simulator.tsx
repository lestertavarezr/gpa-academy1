'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { PublicDefinition } from '../content/publish';
import { undoStroke } from '../engine/trace';
import { saveDetail } from '../scene/quality';
import { formatTime } from '../scoring/format';
import { offeredScene, scenes, type SceneData, type View } from '../scene/registry';
import { AnatomyPanel } from './AnatomyPanel';
import { InstrumentTray } from './InstrumentTray';
import { ReviewBadge } from './ReviewBadge';
import { StepPanel } from './StepPanel';
import { isTrace, useSim, visibleView, type CameraCommand, type Resumed, type SimulatorMode, type Tool } from './store';

const Stage = dynamic(() => import('../scene/Stage'), {
  ssr: false,
  loading: () => <p className="p-6 text-white">Cargando la escena 3D…</p>,
});

const MODE_LABEL = { guided: 'Guiado', evaluation: 'Evaluación', anatomy: 'Anatomía' };

export function Simulator({
  definition,
  mode,
  reviewed,
  resume,
}: {
  definition: PublicDefinition;
  mode: SimulatorMode;
  reviewed: boolean;
  resume?: Resumed;
}) {
  const start = useSim((s) => s.start);
  const ready = useSim((s) => s.definition?.id === definition.id && s.mode === mode);
  useEffect(() => void start(definition, mode, resume), [start, definition, mode, resume]);
  const anatomy = useSim((s) => s.anatomy);
  const scope = useSim((s) => s.camera === 'scope' && visibleView(s) === 'laparoscopic');

  return (
    <main className="flex min-h-dvh flex-col lg:h-dvh">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-panel px-4 py-2">
        <Link href="/" className="text-sm font-medium text-accent underline underline-offset-4">
          Procedimientos
        </Link>
        <h1 className="text-lg font-semibold">{definition.title}</h1>
        {!reviewed && <ReviewBadge />}
        <div className="ml-auto flex items-center gap-4 text-sm">
          <span>Modo {MODE_LABEL[mode]}</span>
          {mode === 'evaluation' && <Clock limit={definition.timeLimitSec} />}
        </div>
      </header>

      {/* On phones the step comes right after the tools, before the camera buttons. */}
      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[1fr_24rem] lg:grid-rows-[1fr_auto_auto]">
        <section
          aria-label="Escena 3D"
          className="isolate h-[44dvh] min-h-72 overflow-hidden bg-[#0f1c1e] max-lg:sticky max-lg:top-0 max-lg:z-10 lg:relative lg:h-auto lg:min-h-0"
        >
          <div className="absolute inset-0">{ready && <Stage sceneId={definition.scene} />}</div>
          {scope && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{ background: 'radial-gradient(circle closest-side, transparent 97%, #050808 100%)' }}
            />
          )}
        </section>
        {ready && <Tools />}
        <aside className="border-line bg-panel p-4 max-lg:border-t lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:overflow-y-auto lg:border-l">
          {ready && (anatomy ? <AnatomyPanel scene={scenes[definition.scene]} /> : <StepPanel />)}
        </aside>
        {ready && <CameraBar mode={mode} />}
      </div>
    </main>
  );
}

function Clock({ limit }: { limit: number }) {
  const view = useSim((s) => s.view);
  const receivedAt = useSim((s) => s.receivedAt);
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [receivedAt]);
  if (!view) return null;
  const running = view.status === 'in_progress' ? Math.max(0, Math.floor((now - receivedAt) / 1000)) : 0;
  const total = view.elapsedSec + running;
  return (
    <span className={`tabular-nums ${total > limit ? 'font-semibold text-danger' : ''}`}>
      Tiempo {formatTime(total)} de {formatTime(limit)}
    </span>
  );
}

const TOOLS: { id: Tool; label: string }[] = [
  { id: 'explore', label: 'Explorar' },
  { id: 'instruments', label: 'Instrumentos' },
  { id: 'retract', label: 'Traccionar' },
  { id: 'identify', label: 'Señalar' },
  { id: 'cut', label: 'Disecar y cortar' },
  { id: 'clip', label: 'Clips' },
  { id: 'suture', label: 'Suturar' },
];

/** Whether the view has anything to use the tool on. */
function useful(tool: Tool, scene: SceneData, view: View): boolean {
  if (tool === 'explore') return true;
  if (tool === 'instruments') return view === 'external' && scene.ports.length > 0;
  if (tool === 'clip') return view === 'laparoscopic' && scene.markers.length > 0;
  if (tool === 'identify') return scene.landmarks.some((l) => l.view === view);
  return scene.guides.some((g) => g.view === view && g.gestures.includes(tool));
}

const CAMERA: { name: CameraCommand; label: string; icon: string }[] = [
  { name: 'left', label: 'Girar a la izquierda', icon: '←' },
  { name: 'right', label: 'Girar a la derecha', icon: '→' },
  { name: 'up', label: 'Girar hacia arriba', icon: '↑' },
  { name: 'down', label: 'Girar hacia abajo', icon: '↓' },
  { name: 'in', label: 'Acercar', icon: '+' },
  { name: 'out', label: 'Alejar', icon: '−' },
];

function Tools() {
  const { tool, anatomy, set } = useSim();
  const definition = useSim((s) => s.definition)!;
  const scene = useMemo(() => offeredScene(scenes[definition.scene], definition.hidden), [definition]);
  const view = useSim(visibleView);
  const active = useSim((s) => s.view?.status === 'in_progress');
  const undoable = useSim((s) => Object.keys(s.traces).find((id) => s.traces[id].strokes.length > 0));
  if (anatomy || !active) return null;

  const undo = () => {
    const { traces } = useSim.getState();
    if (undoable) set({ traces: { ...traces, [undoable]: undoStroke(traces[undoable]) } });
  };

  return (
    <div className="space-y-3 border-t border-line bg-panel p-3 lg:col-start-1 lg:row-start-2">
      <div className="flex flex-wrap items-center gap-2">
        <fieldset className="contents">
          <legend className="sr-only">Herramienta</legend>
          {TOOLS.filter((t) => useful(t.id, scene, view)).map((t) => (
            <label
              key={t.id}
              className="btn has-checked:border-accent has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="tool"
                className="sr-only"
                checked={tool === t.id}
                onChange={() => set({ tool: t.id, traces: {} })}
              />
              {t.label}
            </label>
          ))}
        </fieldset>
        {isTrace(tool) && (
          <button type="button" className="btn" onClick={undo} disabled={!undoable}>
            Deshacer tramo
          </button>
        )}
      </div>
      {tool === 'instruments' && <InstrumentTray />}
    </div>
  );
}

function CameraBar({ mode }: { mode: SimulatorMode }) {
  const { anatomy, camera, roll, labels, detailed, set, moveCamera } = useSim();
  const view = useSim(visibleView);
  const scope = camera === 'scope' && view === 'laparoscopic';
  return (
    <div
      role="group"
      aria-label="Cámara"
      className="flex flex-wrap items-center gap-2 border-t border-line bg-panel p-3 lg:col-start-1 lg:row-start-3"
    >
      {CAMERA.filter((c) => !scope || c.name === 'in' || c.name === 'out').map((c) => (
        <button
          key={c.name}
          type="button"
          className="btn !px-0 w-11 text-base"
          aria-label={c.label}
          title={c.label}
          onClick={() => moveCamera(c.name)}
        >
          {c.icon}
        </button>
      ))}
      <button
        type="button"
        className="btn"
        onClick={() => {
          set({ roll: 0 });
          moveCamera('reset');
        }}
      >
        Centrar
      </button>
      {view === 'laparoscopic' && (
        <button
          type="button"
          className="btn aria-pressed:border-accent aria-pressed:text-accent"
          aria-pressed={scope}
          onClick={() => set({ camera: scope ? 'orbit' : 'scope', roll: 0 })}
        >
          Vista de 30°
        </button>
      )}
      {scope && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          Rotar óptica
          <input
            type="range"
            min={-90}
            max={90}
            step={5}
            value={roll}
            onChange={(e) => set({ roll: Number(e.target.value) })}
            className="w-36 accent-accent"
          />
          <output className="w-10 tabular-nums">{roll}°</output>
        </label>
      )}
      <label className="flex min-h-11 items-center gap-2 px-2 text-sm">
        <input
          type="checkbox"
          className="size-5 accent-accent"
          checked={detailed}
          onChange={() => {
            saveDetail(!detailed);
            set({ detailed: !detailed });
          }}
        />
        Gráficos detallados
      </label>
      {mode !== 'evaluation' && (
        <label className="flex min-h-11 items-center gap-2 px-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={labels}
            onChange={() => set({ labels: !labels })}
          />
          Mostrar nombres
        </label>
      )}
      {mode === 'guided' && (
        <button
          type="button"
          className="btn ml-auto"
          onClick={() => set({ anatomy: !anatomy, hiddenLayers: [], selected: null })}
        >
          {anatomy ? 'Volver al caso' : 'Pausar y ver anatomía'}
        </button>
      )}
    </div>
  );
}
