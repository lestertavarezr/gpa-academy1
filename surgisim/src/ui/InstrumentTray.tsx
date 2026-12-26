'use client';

import { useState } from 'react';
import { useSim } from './store';

/** Drag to a port, or pick one and then press the port. */
export function InstrumentTray() {
  const instruments = useSim((s) => s.definition!.instruments);
  const held = useSim((s) => s.held);
  const hint = useSim((s) => (s.view?.prompt?.kind === 'action' ? s.view.prompt.help?.instrument : undefined));
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const { set, send } = useSim.getState();

  return (
    <div>
      <p id="tray" className="mb-2 text-sm text-muted">
        Mesa: arrastra un instrumento a su destino, o elígelo y pulsa el destino.
      </p>
      <div role="group" aria-labelledby="tray" className="flex flex-wrap gap-2">
        {instruments.map((i) => (
          <button
            key={i.id}
            type="button"
            aria-pressed={held === i.id}
            data-hint={hint === i.id}
            className="btn touch-none select-none aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent data-[hint=true]:ring-3 data-[hint=true]:ring-[#e0a800]"
            onClick={() => set({ held: i.id })}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              set({ held: i.id });
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) setGhost({ x: e.clientX, y: e.clientY });
            }}
            onPointerCancel={() => setGhost(null)}
            onPointerUp={(e) => {
              setGhost(null);
              const port = document
                .elementsFromPoint(e.clientX, e.clientY)
                .map((el) => el.closest<HTMLElement>('[data-port]')?.dataset.port)
                .find(Boolean);
              if (port) void send({ type: 'select_instrument', target: port, instrument: i.id });
            }}
          >
            {i.name}
          </button>
        ))}
      </div>
      {ghost && held && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-[130%] rounded-md bg-accent px-3 py-2 text-sm font-medium text-on-accent"
          style={{ left: ghost.x, top: ghost.y }}
        >
          {instruments.find((i) => i.id === held)?.name}
        </div>
      )}
    </div>
  );
}
