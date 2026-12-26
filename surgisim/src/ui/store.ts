import { create } from 'zustand';
import type { PublicDefinition } from '../content/publish';
import type { Action, Outcome } from '../engine/engine';
import { emptyTrace, isComplete, precisionOf, type Trace } from '../engine/trace';
import type { AttemptView } from '../engine/view';
import { prefersDetail } from '../scene/quality';
import type { Guide, SceneData, TraceGesture, View } from '../scene/registry';
import type { ActionResponse, StartResponse } from '../server/attempts';

export type Tool = 'explore' | 'cut' | 'clip' | 'suture' | 'retract' | 'identify' | 'instruments';
export type SimulatorMode = 'guided' | 'evaluation' | 'anatomy';
export type CameraCommand = 'left' | 'right' | 'up' | 'down' | 'in' | 'out' | 'reset';

export type Resumed = Pick<StartResponse, 'attemptId' | 'view'>;

interface State {
  definition: PublicDefinition | null;
  mode: SimulatorMode;
  attemptId: string | null;
  view: AttemptView | null;
  /** When `view` arrived, to keep the clock running between answers. */
  receivedAt: number;
  outcome: Outcome | null;
  busy: boolean;
  error: 'start' | 'action' | null;

  tool: Tool;
  held: string | null;
  traces: Record<string, Trace>;
  /** Layers on screen, with the case paused. Always on in anatomy mode. */
  anatomy: boolean;
  anatomyView: View;
  hiddenLayers: string[];
  selected: string | null;
  /** Names pinned to the structures; never offered in evaluation. */
  labels: boolean;
  /** Shadows, tissue relief and high resolution. */
  detailed: boolean;
  camera: 'orbit' | 'scope';
  /** Rotation of the 30° scope around its axis, in degrees. */
  roll: number;
  command: { name: CameraCommand; n: number } | null;

  set: (patch: Partial<State>) => void;
  /** Opens a new attempt, or goes on with `resume`. */
  start: (definition: PublicDefinition, mode: SimulatorMode, resume?: Resumed) => Promise<void>;
  send: (action: Action) => Promise<void>;
  setTrace: (guide: string, gesture: TraceGesture, trace: Trace) => void;
  toggleLayer: (id: string) => void;
  moveCamera: (name: CameraCommand) => void;
}

const fresh = {
  attemptId: null,
  view: null,
  receivedAt: 0,
  outcome: null,
  busy: false,
  error: null,
  tool: 'explore' as Tool,
  held: null,
  traces: {},
  anatomyView: 'laparoscopic' as View,
  hiddenLayers: [],
  selected: null,
  labels: false,
  camera: 'orbit' as const,
  roll: 0,
  command: null,
};

/** Traces left once an action is settled: its own starts over. */
function without(traces: Record<string, Trace>, action: Action): Record<string, Trace> {
  if (!('target' in action)) return traces;
  const { [action.target]: _, ...rest } = traces;
  return rest;
}

async function post<T>(url: string, body: unknown): Promise<{ status: number; data: T }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.status === 401) {
    const { pathname, search } = window.location;
    window.location.assign(`/entrar?volver=${encodeURIComponent(pathname + search)}`);
  }
  if (!response.ok && response.status !== 409) throw new Error(`HTTP ${response.status}`);
  return { status: response.status, data: await response.json() };
}

/** Bumped on every start, so answers to an abandoned attempt are dropped. */
let session = 0;

/** The action on its way to the server, and the last one made meanwhile. */
let sending: Action | null = null;
let waiting: Action | null = null;
const sameAction = (a: Action, b: Action | null) =>
  JSON.stringify({ ...a, precision: null }) === JSON.stringify(b && { ...b, precision: null });

export const useSim = create<State>((set, get) => ({
  definition: null,
  mode: 'guided',
  anatomy: false,
  detailed: true,
  ...fresh,

  set: (patch) => set(patch),

  start: async (definition, mode, resume) => {
    const current = ++session;
    waiting = null;
    set({ ...fresh, detailed: prefersDetail(), definition, mode, anatomy: mode === 'anatomy' });
    if (mode === 'anatomy') return;
    if (resume) return set({ ...resume, receivedAt: Date.now() });
    set({ busy: true });
    try {
      const { data } = await post<StartResponse>('/api/attempts', { procedureId: definition.id, mode });
      if (current !== session) return;
      set({ attemptId: data.attemptId, view: data.view, receivedAt: Date.now(), busy: false });
      // Reloading the page goes on with this attempt.
      const url = new URL(window.location.href);
      url.searchParams.set('intento', data.attemptId);
      window.history.replaceState(null, '', url);
    } catch {
      if (current === session) set({ busy: false, error: 'start' });
    }
  },

  send: async (action) => {
    const { attemptId, view, busy } = get();
    if (!attemptId || !view || view.status !== 'in_progress') return;
    if (busy) {
      // It takes its turn instead of getting lost; a double press counts once.
      if (!sameAction(action, sending)) waiting = action;
      return;
    }
    const current = session;
    sending = action;
    set({ busy: true, error: null });
    try {
      const { status, data } = await post<ActionResponse>(`/api/attempts/${attemptId}/actions`, {
        seq: view.seq,
        action,
      });
      if (current !== session) return;
      const phaseChanged = data.view.phase !== view.phase;
      set({
        view: data.view,
        receivedAt: Date.now(),
        outcome: status === 409 ? null : data.outcome,
        busy: false,
        traces: phaseChanged ? {} : without(get().traces, action),
        ...(action.type === 'select_instrument' && get().held === action.instrument && { held: null }),
        ...(phaseChanged && { tool: 'explore' as Tool, camera: 'orbit' as const, roll: 0, held: null }),
      });
    } catch {
      if (current !== session) return;
      waiting = null;
      set({ busy: false, error: 'action', traces: {} });
    }
    const next = waiting;
    waiting = null;
    // What was meant for the phase that just ended does not apply to the new one.
    if (next && get().view?.phase === view.phase) await get().send(next);
  },

  setTrace: (guide, gesture, trace) => {
    set({ traces: { ...get().traces, [guide]: trace } });
    if (isComplete(trace)) void get().send({ type: gesture, target: guide, precision: precisionOf(trace) });
  },

  toggleLayer: (id) => {
    const { hiddenLayers } = get();
    set({ hiddenLayers: hiddenLayers.includes(id) ? hiddenLayers.filter((l) => l !== id) : [...hiddenLayers, id] });
  },

  moveCamera: (name) => set({ command: { name, n: (get().command?.n ?? 0) + 1 } }),
}));

export const traceOf = (s: State, guide: string): Trace => s.traces[guide] ?? emptyTrace;

/** The view on screen: the current phase's, or the chosen one while exploring. */
export function visibleView(s: State): View {
  if (s.mode === 'anatomy') return s.anatomyView;
  return s.definition?.phases[s.view?.phase ?? 0]?.view ?? 'external';
}

/** Node to highlight; the server only names it in guided mode. */
export const helpTarget = (s: State) => (s.view?.prompt?.kind === 'action' ? s.view.prompt.help?.target : undefined);

export const isTrace = (tool: Tool): tool is TraceGesture => tool === 'cut' || tool === 'suture' || tool === 'retract';

export function activeGuides(scene: SceneData, view: View, tool: Tool, done: string[] = []): Guide[] {
  if (!isTrace(tool)) return [];
  return scene.guides.filter((g) => g.view === view && g.gestures.includes(tool) && !done.includes(`${tool}:${g.id}`));
}
