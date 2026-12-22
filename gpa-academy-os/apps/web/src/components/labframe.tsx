import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { DEMO } from '../lib/api';
import type { ProcedureDetail } from '../lib/types';
import { Icon } from './icons';
import { Badge, IconButton, Segmented } from './ui';

export interface LabHeader { p: ProcedureDetail; classic?: boolean; setClassic?: (c: boolean) => void }

/** Aviso compacto de la vista 3D sin aceleración: vive en la cabecera (nunca sobre el modelo), explica al abrirlo y se puede descartar. */
function SoftChip({ detail }: { detail: string | null }) {
  const [open, setOpen] = useState(false);
  const [gone, setGone] = useState(() => { try { return sessionStorage.getItem('gpa.aviso3d') === '0'; } catch { return false; } });
  if (gone) return null;
  const dismiss = () => { setGone(true); try { sessionStorage.setItem('gpa.aviso3d', '0'); } catch { /* sin almacenamiento: vuelve a salir al recargar */ } };
  return (
    <div className="relative flex shrink-0 items-center rounded-lg border border-edge bg-card text-[13px]" role="status" data-testid="aviso-3d-software" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <button className="flex min-h-8 items-center gap-1.5 whitespace-nowrap pl-2.5 pr-1 pointer-coarse:min-h-10" aria-expanded={open} onClick={() => setOpen((v) => !v)}><Icon name="info" size={16} className="text-accent" />3D por software</button>
      <button className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-3 hover:text-fg pointer-coarse:h-10 pointer-coarse:w-10" aria-label="Descartar el aviso" onClick={dismiss}><Icon name="cerrar" size={14} /></button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1.5 w-72 rounded-xl border border-edge bg-card p-3 leading-relaxed text-fg-2 shadow-xl">
          Tu navegador no tiene WebGL, así que la vista 3D se dibuja sin aceleración: funciona igual, pero puede ir algo más lenta.
          {detail && <details className="mt-2"><summary className="cursor-pointer py-1">Detalle técnico</summary><code className="break-words text-xs">{detail}</code></details>}
        </div>
      )}
    </div>
  );
}

/**
 * Marco común de los tres laboratorios: cabecera de una línea, superficie clara y pantalla completa.
 * La pantalla completa usa la API del navegador y, si no está disponible (iPhone, marcos incrustados), ocupa la ventana.
 */
export function LabFrame({ head, soft, children, flow, testid, label }: { head: LabHeader; soft?: { detail: string | null } | null; children: ReactNode; flow?: boolean; testid?: string; label: string }) {
  const ref = useRef<HTMLElement>(null);
  const [full, setFull] = useState(false);
  const [side, setSide] = useState(true);
  const { p, classic, setClassic } = head;

  const enter = () => { setFull(true); ref.current?.requestFullscreen?.().catch(() => { /* se queda ocupando la ventana */ }); };
  const exit = () => { setFull(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* ya había salido */ }); };
  useEffect(() => {
    const native = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener('fullscreenchange', native);
    return () => document.removeEventListener('fullscreenchange', native);
  }, []);
  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) setFull(false); };
    window.addEventListener('keydown', esc); document.documentElement.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.documentElement.style.overflow = ''; };
  }, [full]);

  return (
    <section ref={ref} className="lab" data-full={full || undefined} data-side={side ? 'on' : 'off'} data-flow={flow || undefined} data-testid={testid} aria-label={label}>
      <header className="lab-head">
        <div className="flex min-w-0 items-center gap-1">
          <Link to="/app/laboratorio" aria-label="Volver al laboratorio" title="Volver al laboratorio" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-fg/8 pointer-coarse:h-11 pointer-coarse:w-11"><Icon name="volver" /></Link>
          <h1 className="truncate font-display text-lg font-semibold">{p.name}</h1>
        </div>
        <div className="lab-meta">
          {DEMO && full && <Badge tone="gold">Modo demostración</Badge>}
          {setClassic && <Segmented size="sm" label="Tipo de laboratorio" value={classic ? 'clasico' : 'guiado'} onChange={(v) => setClassic(v === 'clasico')} items={[{ id: 'guiado', label: 'Práctica guiada', testid: 'lab-guiado' }, { id: 'clasico', label: 'Con puntaje', testid: 'lab-clasico', title: 'Laboratorio clásico: diseñas tú y recibes puntaje' }]} />}
          <Badge tone="gold">Rev. experto: {p.revisionExperto}</Badge>
          <Link className="inline-flex min-h-8 shrink-0 items-center px-1 text-[13px] text-accent underline underline-offset-4 pointer-coarse:min-h-10" to={`/app/tecnicas/${p.id}`}>Ver ficha</Link>
          {soft && <SoftChip detail={soft.detail} />}
        </div>
        <div className="lab-actions">
          <IconButton icon="panel" label={side ? 'Ocultar el panel' : 'Mostrar el panel'} aria-pressed={side} onClick={() => setSide((v) => !v)} className="max-xl:hidden" data-testid="lab-panel" />
          <IconButton icon={full ? 'reducir' : 'ampliar'} label={full ? 'Salir de pantalla completa' : 'Pantalla completa'} onClick={full ? exit : enter} data-testid="lab-pantalla-completa" />
        </div>
      </header>
      {children}
    </section>
  );
}
