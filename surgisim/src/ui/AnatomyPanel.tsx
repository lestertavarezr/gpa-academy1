'use client';

import type { SceneData } from '../scene/registry';
import { useSim, visibleView } from './store';

export function AnatomyPanel({ scene }: { scene: SceneData }) {
  const { mode, hiddenLayers, selected, toggleLayer, set } = useSim();
  const view = useSim(visibleView);
  const layers = scene.layers.filter((l) => l.view === view);
  const structures = scene.structures.filter((s) => layers.some((l) => l.id === s.layer));
  const current = structures.find((s) => s.id === selected);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Anatomía</h2>
        <p className="mt-1 text-sm text-muted">
          {mode === 'anatomy' ? 'Exploración libre, sin puntuación.' : 'El caso está en pausa.'} Toca una estructura de
          la escena o de la lista.
        </p>
      </div>
      {mode === 'anatomy' && (
        <div role="group" aria-label="Vista" className="flex gap-2">
          {(['laparoscopic', 'external'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className="btn aria-pressed:border-accent aria-pressed:text-accent"
              aria-pressed={view === v}
              onClick={() => set({ anatomyView: v, selected: null })}
            >
              {v === 'laparoscopic' ? 'Laparoscópica' : 'Externa'}
            </button>
          ))}
        </div>
      )}
      <fieldset>
        <legend className="mb-1 font-medium">Capas visibles</legend>
        {layers.map((l) => (
          <label key={l.id} className="flex min-h-10 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-accent"
              checked={!hiddenLayers.includes(l.id)}
              onChange={() => toggleLayer(l.id)}
            />
            {l.label}
          </label>
        ))}
      </fieldset>
      <div>
        <h3 className="mb-2 font-medium">Estructuras</h3>
        <ul className="flex flex-wrap gap-2">
          {structures.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="btn aria-pressed:border-accent aria-pressed:text-accent"
                aria-pressed={selected === s.id}
                onClick={() => set({ selected: s.id })}
              >
                {s.label}
              </button>
            </li>
          ))}
        </ul>
        <div aria-live="polite" className="mt-4 min-h-20">
          {current && (
            <>
              <h4 className="font-semibold">{current.label}</h4>
              <p className="mt-1">{current.description}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
