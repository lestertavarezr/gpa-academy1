'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Outcome } from '../engine/engine';
import { formatScore, verdict } from '../scoring/format';
import { useSim } from './store';

export function StepPanel() {
  const { definition, mode, view, outcome, busy, error, start, send } = useSim();
  if (!definition) return null;
  const restart = () => void start(definition, mode);

  if (!view) {
    return error === 'start' ? (
      <div role="alert">
        <p>No se pudo iniciar el caso. Revisa la conexión.</p>
        <button type="button" className="btn btn-primary mt-3" onClick={restart}>
          Reintentar
        </button>
      </div>
    ) : (
      <p>Preparando el caso…</p>
    );
  }

  const phase = definition.phases[view.phase];
  const { prompt } = view;

  return (
    <div className="space-y-6">
      <ol className="flex gap-1.5" aria-label="Fases">
        {definition.phases.map((p, i) => {
          const complete = view.status === 'completed' || i < view.phase;
          return (
            <li key={p.id} className="flex-1" aria-current={i === view.phase ? 'step' : undefined}>
              <span
                className={`block h-1.5 rounded-full ${complete ? 'bg-accent' : i === view.phase ? 'bg-accent/50' : 'bg-line'}`}
              />
              <span className="sr-only">
                {p.title}
                {complete ? ', completada' : ''}
              </span>
            </li>
          );
        })}
      </ol>

      {view.status === 'in_progress' && (
        <div>
          <p className="text-sm text-muted">
            Fase {view.phase + 1} de {definition.phases.length}
          </p>
          <h2 className="text-xl font-semibold">{phase.title}</h2>
          <p className="mt-2">{phase.objective}</p>
        </div>
      )}

      <div aria-live="polite">
        {error === 'action' && (
          <p className="text-danger">No se registró la acción por un problema de conexión. Inténtalo de nuevo.</p>
        )}
        {!error && outcome && view.status !== 'failed_critical' && <Feedback outcome={outcome} />}
      </div>

      {prompt?.kind === 'info' && (
        <div>
          <p>{prompt.text}</p>
          <button
            type="button"
            className="btn btn-primary mt-3"
            disabled={busy}
            onClick={() => void send({ type: 'acknowledge', stepId: prompt.stepId })}
          >
            Continuar
          </button>
        </div>
      )}
      {prompt?.kind === 'decision' && <Decision key={prompt.stepId} {...prompt} />}
      {prompt?.kind === 'action' && prompt.help && (
        <div className="rounded-md bg-page p-3">
          <h3 className="font-medium text-accent">Siguiente paso</h3>
          <p className="mt-1">{prompt.help.text}</p>
        </div>
      )}
      {prompt?.kind === 'action' && !prompt.help && (
        <p className="text-muted">Elige la herramienta y realiza el siguiente paso.</p>
      )}

      {view.status === 'in_progress' && view.advice && (
        <details className="border-t border-line pt-3">
          <summary className="min-h-6 cursor-pointer font-medium">Errores frecuentes en esta fase</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {view.advice.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </details>
      )}

      {view.status !== 'in_progress' && <Ending restart={restart} />}
    </div>
  );
}

function Feedback({ outcome }: { outcome: Outcome }) {
  if (outcome.kind === 'correct') return <p className="font-medium text-accent">Correcto.</p>;
  if (outcome.kind === 'wrong_order') {
    return (
      <p className="font-medium text-danger">Ese no es el siguiente paso. Quedó registrado como error de orden.</p>
    );
  }
  if (outcome.kind !== 'answered') return null;
  return (
    <div className="rounded-md border border-line p-3">
      <p className={`font-medium ${outcome.correct ? 'text-accent' : 'text-danger'}`}>
        {outcome.correct ? 'Respuesta correcta' : 'Respuesta incorrecta'}
      </p>
      {!outcome.correct && <p className="mt-1">La opción correcta era: {outcome.correctOption}.</p>}
      <p className="mt-1">{outcome.rationale}</p>
    </div>
  );
}

function Decision({ stepId, question, options }: { stepId: string; question: string; options: string[] }) {
  const [choice, setChoice] = useState<number | null>(null);
  const busy = useSim((s) => s.busy);
  const send = useSim((s) => s.send);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (choice !== null) void send({ type: 'decide', stepId, option: choice });
      }}
    >
      <fieldset>
        <legend className="mb-3 text-lg font-semibold">{question}</legend>
        <div className="space-y-2">
          {options.map((option, i) => (
            <label
              key={i}
              className="flex min-h-11 items-center gap-3 rounded-md border border-line p-3 has-checked:border-accent"
            >
              <input
                type="radio"
                name="option"
                className="size-5 shrink-0 accent-accent"
                checked={choice === i}
                onChange={() => setChoice(i)}
              />
              {option}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" className="btn btn-primary mt-3" disabled={busy || choice === null}>
        Responder
      </button>
    </form>
  );
}

function Ending({ restart }: { restart: () => void }) {
  const view = useSim((s) => s.view)!;
  const attemptId = useSim((s) => s.attemptId);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div>
      <h2 ref={heading} tabIndex={-1} className={`text-xl font-semibold ${view.failure ? 'text-danger' : ''}`}>
        {view.failure ? 'Error crítico: caso detenido' : 'Caso completado'}
      </h2>
      {view.failure && (
        <div className="mt-3 space-y-2">
          <p className="font-medium">{view.failure.consequence}</p>
          <p>{view.failure.rationale}</p>
        </div>
      )}
      {view.result && (
        <p className="mt-4 text-lg">
          Puntuación: <strong className="tabular-nums">{formatScore(view.result.total)}</strong> de 100
          {view.result.passed !== null && <> ({verdict({ status: view.status, passed: view.result.passed })})</>}
        </p>
      )}
      <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1 border-y border-line py-3">
        <dt>Errores de orden</dt>
        <dd className="tabular-nums">{view.slips}</dd>
        <dt>Decisiones incorrectas</dt>
        <dd className="tabular-nums">{view.wrongDecisions}</dd>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/intentos/${attemptId}`} className="btn btn-primary">
          Ver reporte
        </Link>
        <button type="button" className="btn" onClick={restart}>
          Repetir caso
        </button>
        <Link href="/" className="btn">
          Elegir otro modo
        </Link>
      </div>
    </div>
  );
}
