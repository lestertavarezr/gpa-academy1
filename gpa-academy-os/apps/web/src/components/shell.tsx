import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ROLE_LABEL, useAuth } from '../lib/auth';
import { DEMO } from '../lib/api';
import { ErrorBoundary } from './ErrorBoundary';
import { Icon, type IconName } from './icons';
import { Badge, Button, IconButton } from './ui';

interface NavItem { to: string; label: string; staff?: boolean; end?: boolean; icon: IconName }
const NAV: { group: string | null; items: NavItem[] }[] = [
  { group: null, items: [{ to: '/app', label: 'Panel', end: true, icon: 'inicio' }] },
  { group: 'Aprender', items: [
    { to: '/app/ruta', label: 'Ruta de aprendizaje', icon: 'ruta' },
    { to: '/app/tecnicas', label: 'Biblioteca de técnicas', icon: 'libro' },
  ] },
  { group: 'Practicar', items: [
    { to: '/app/laboratorio', label: 'Laboratorio de simulación', icon: 'matraz' },
    { to: '/app/evaluaciones', label: 'Evaluaciones', icon: 'evaluacion' },
  ] },
  { group: 'Seguimiento', items: [
    { to: '/app/progreso', label: 'Mi progreso', icon: 'barras' },
    { to: '/app/cohorte', label: 'Cohorte', staff: true, icon: 'grupo' },
  ] },
];

export function LogoMark({ size = 34 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" className="shrink-0" aria-hidden><rect width="32" height="32" rx="9" fill="#0B1E3D" stroke="#00C2D1" strokeOpacity=".5" /><path d="M7 21c4.5-10 13.500-10 18 0" stroke="#00C2D1" strokeWidth="2.4" fill="none" strokeLinecap="round" /><circle cx="16" cy="11" r="2.4" fill="#C9A227" /></svg>;
}
function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="leading-tight"><div className="font-display text-[15px] font-semibold tracking-wide text-fg">GPA ACADEMY <span className="text-cyan">OS</span></div><div className="text-xs text-fg-3">Surgical Interactive</div></div>
    </div>
  );
}

/** Menú agrupado. `rail`: solo iconos (dentro del laboratorio, para dar el ancho al simulador). */
function NavList({ rail, onNavigate }: { rail?: boolean; onNavigate?: () => void }) {
  const { user } = useAuth();
  const staff = user?.role === 'instructor' || user?.role === 'admin';
  return (
    <nav aria-label="Navegación principal" className={`flex flex-col ${rail ? 'gap-1' : 'gap-4 short:gap-1'}`}>
      {NAV.map(({ group, items }, i) => (
        <div key={group ?? 'inicio'} className={rail && i > 0 ? 'border-t border-edge pt-1' : ''}>
          {group && !rail && <div className="short:hidden mb-1 px-3 text-xs font-medium text-fg-3">{group}</div>}
          <div className="flex flex-col gap-0.5">
            {items.filter((n) => !n.staff || staff).map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} onClick={onNavigate} aria-label={rail ? n.label : undefined} title={rail ? n.label : undefined}
                className={({ isActive }) => `relative flex min-h-11 short:lg:min-h-9 items-center gap-3 rounded-lg text-sm transition-colors ${rail ? 'w-11 justify-center' : 'px-3'} ${isActive ? 'bg-cyan/14 font-medium text-fg before:absolute before:inset-y-2.5 before:left-0 before:w-0.5 before:rounded-full before:bg-cyan' : 'text-fg-2 hover:bg-fg/5 hover:text-fg'}`}>
                <Icon name={n.icon} className="text-accent" />
                {!rail && <span className="flex-1">{n.label}</span>}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

/** El modo demostración se anuncia siempre, en una línea; el texto completo está a un toque. */
function DemoBar() {
  return (
    <details role="note" data-testid="aviso-demo" className="group border-b border-gold/30 bg-notice text-xs text-fg-2">
      <summary className="flex min-h-8 cursor-pointer list-none items-center justify-center gap-2 px-4 pointer-coarse:min-h-10 [&::-webkit-details-marker]:hidden">
        <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden /><b className="font-medium text-warn">Modo demostración</b><span className="hidden sm:inline">Los datos se pierden al recargar la página</span>
        <span className="flex items-center text-fg-2 underline underline-offset-4">Detalles<Icon name="abajo" size={14} className="transition-transform group-open:rotate-180" /></span>
      </summary>
      <p className="mx-auto max-w-3xl px-4 pb-3 pt-1 text-center text-sm leading-relaxed">No hay servidor ni base de datos. Todo ocurre en tu navegador y se pierde al recargar la página; el puntaje lo calcula el mismo motor, pero sin valor de autoridad.</p>
    </details>
  );
}

export function Shell() {
  const { logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false); // en el laboratorio el menú está plegado salvo que se despliegue
  const labRoute = /^\/app\/laboratorio\/.+/.test(loc.pathname);
  useEffect(() => { setOpen(false); setWide(false); }, [loc.pathname]);
  const rail = labRoute && !wide;

  const out = async () => { await logout(); nav('/entrar'); };

  return (
    <div className="flex min-h-full">
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col gap-5 border-r border-edge bg-rail lg:flex ${rail ? 'w-[4.25rem] items-center px-3 py-4' : 'w-68 p-4 short:gap-3 short:py-3'}`} aria-label="Menú lateral">
        {rail ? <LogoMark size={36} /> : <Logo />}
        {labRoute && <IconButton icon="menu" label={rail ? 'Desplegar el menú' : 'Plegar el menú'} aria-expanded={!rail} onClick={() => setWide((v) => !v)} className={rail ? '' : 'absolute right-3 top-4'} />}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"><NavList rail={rail} /></div>
        <UserBox rail={rail} onLogout={out} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={labRoute ? 'lab-viewport' : ''}>
          {/* Dentro de un laboratorio el teléfono cede esta franja al modelo: la cabecera del laboratorio ya tiene «Volver». */}
          <header className={`sticky top-0 z-30 items-center justify-between gap-3 border-b border-edge bg-rail px-4 py-2 lg:hidden ${labRoute ? 'hidden' : 'flex'}`}>
            <Logo />
            <Button variant="ghost" size="sm" aria-expanded={open} aria-controls="menu-movil" onClick={() => setOpen((o) => !o)}><Icon name={open ? 'cerrar' : 'menu'} size={18} />{open ? 'Cerrar' : 'Menú'}</Button>
          </header>
          {open && (
            <div id="menu-movil" className="glass-solid fixed inset-x-0 top-[3.75rem] z-40 max-h-[calc(100dvh-3.75rem)] overflow-auto border-b p-3 shadow-2xl lg:hidden">
              <NavList onNavigate={() => setOpen(false)} />
              <div className="mt-3 border-t border-edge pt-3"><UserBox onLogout={out} /></div>
            </div>
          )}
          {DEMO && <DemoBar />}
          <main className={labRoute ? 'lab-main' : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6'}><ErrorBoundary key={loc.pathname + loc.search} compact><Outlet /></ErrorBoundary></main>
        </div>
        <footer className="mt-auto border-t border-edge px-6 py-4 text-center text-xs text-fg-3">GPA Academy · Santo Domingo, República Dominicana · Simulación educativa: no sustituye la formación quirúrgica.</footer>
      </div>
    </div>
  );
}

function UserBox({ rail, onLogout }: { rail?: boolean; onLogout: () => void }) {
  const { user } = useAuth();
  if (!user) return null;
  const initials = user.name.split(' ').filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const avatar = <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan/15 text-sm font-semibold text-accent" title={`${user.name} · ${ROLE_LABEL[user.role]}`}>{initials}</span>;
  if (rail) return <div className="flex flex-col items-center gap-2">{avatar}<IconButton icon="salir" label="Cerrar sesión" onClick={onLogout} /></div>;
  return (
    <div className="border-t border-edge pt-4 text-sm short:pt-3">
      <div className="flex items-center gap-3">
        {avatar}
        <div className="min-w-0 flex-1"><div className="truncate font-medium text-fg">{user.name}</div><div className="truncate text-xs text-fg-3">{user.email}</div></div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 short:mt-2"><Badge tone="cyan">{ROLE_LABEL[user.role]}</Badge>{user.isExample && <Badge tone="gold">Cuenta de ejemplo</Badge>}</div>
      <Button variant="ghost" size="sm" className="mt-3 w-full short:mt-2" onClick={onLogout}><Icon name="salir" size={18} />Cerrar sesión</Button>
    </div>
  );
}

export { Logo };
