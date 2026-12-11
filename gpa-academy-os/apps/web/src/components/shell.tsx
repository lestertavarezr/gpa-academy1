import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ROLE_LABEL, useAuth } from '../lib/auth';
import { DEMO } from '../lib/api';
import { ErrorBoundary } from './ErrorBoundary';
import { Badge, Button } from './ui';

const NAV: { to: string; label: string; wip?: boolean; staff?: boolean; end?: boolean; icon: string }[] = [
  { to: '/app', label: 'Panel', end: true, icon: 'M3 12l9-8 9 8M5 10v10h14V10' },
  { to: '/app/ruta', label: 'Ruta de aprendizaje', icon: 'M5 19a2 2 0 100-4 2 2 0 000 4zM19 9a2 2 0 100-4 2 2 0 000 4zM7 17h6a3 3 0 000-6h-2a3 3 0 010-6h6' },
  { to: '/app/anatomia', label: 'Anatomía 3D', wip: true, icon: 'M12 3a5 5 0 015 5c0 4-5 6-5 13M12 3a5 5 0 00-5 5c0 4 5 6 5 13' },
  { to: '/app/tecnicas', label: 'Biblioteca de técnicas', icon: 'M4 5h6a3 3 0 013 3v12a2 2 0 00-2-2H4zM20 5h-6a3 3 0 00-3 3v12a2 2 0 012-2h7z' },
  { to: '/app/instrumentos', label: 'Instrumental quirúrgico', wip: true, icon: 'M14 4l6 6-9 9-3-3zM4 20l4-4' },
  { to: '/app/laboratorio', label: 'Laboratorio de simulación', icon: 'M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3' },
  { to: '/app/animaciones', label: 'Animaciones', wip: true, icon: 'M5 4l14 8-14 8z' },
  { to: '/app/evaluaciones', label: 'Evaluaciones', icon: 'M9 12l2 2 4-4M5 4h14v16H5z' },
  { to: '/app/progreso', label: 'Mi progreso', icon: 'M4 20V10M10 20V4M16 20v-8M22 20H2' },
  { to: '/app/cohorte', label: 'Cohorte', staff: true, icon: 'M16 11a4 4 0 10-8 0M4 20a8 8 0 0116 0' },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#0B1E3D" stroke="#00C2D1" strokeOpacity=".5" /><path d="M7 21c4.5-10 13.500-10 18 0" stroke="#00C2D1" strokeWidth="2.4" fill="none" strokeLinecap="round" /><circle cx="16" cy="11" r="2.4" fill="#C9A227" /></svg>
      <div className="leading-tight"><div className="font-display text-[15px] font-semibold tracking-wide text-white">GPA ACADEMY <span className="text-cyan">OS</span></div><div className="text-[10px] uppercase tracking-[0.18em] text-slate-400">Surgical Interactive</div></div>
    </div>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  return (
    <nav aria-label="Navegación principal" className="flex flex-col gap-1">
      {NAV.filter((n) => !n.staff || user?.role === 'instructor' || user?.role === 'admin').map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} onClick={onNavigate}
          className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${isActive ? 'bg-cyan/15 text-white ring-1 ring-cyan/40' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-cyan-300" aria-hidden><path d={n.icon} /></svg>
          <span className="flex-1">{n.label}</span>
          {n.wip && <Badge tone="muted">En desarrollo</Badge>}
        </NavLink>
      ))}
    </nav>
  );
}

export function Shell() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [loc.pathname]);
  const labRoute = /^\/app\/laboratorio\/.+/.test(loc.pathname);

  const out = async () => { await logout(); nav('/entrar'); };

  return (
    <div className="flex min-h-full">
      <aside className="glass sticky top-0 hidden h-screen w-72 shrink-0 flex-col gap-6 border-r hairline p-4 lg:flex" aria-label="Menú lateral">
        <Logo />
        <div className="flex-1 overflow-auto"><NavList /></div>
        <UserBox onLogout={out} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex items-center justify-between gap-3 border-b hairline px-4 py-3 lg:hidden">
          <Logo />
          <button aria-expanded={open} aria-controls="menu-movil" onClick={() => setOpen((o) => !o)} className="rounded-lg border border-white/15 px-3 py-2 text-sm">{open ? 'Cerrar' : 'Menú'}</button>
        </header>
        {open && (
          <div id="menu-movil" className="glass-solid absolute inset-x-0 top-[62px] z-40 max-h-[75vh] overflow-auto border-b hairline p-3 shadow-2xl lg:hidden">
            <NavList onNavigate={() => setOpen(false)} />
            <div className="mt-3 border-t hairline pt-3"><UserBox onLogout={out} /></div>
          </div>
        )}
        {DEMO && <div role="note" className="border-b border-gold/30 bg-gold/10 px-4 py-2 text-center text-xs text-gold-200" data-testid="aviso-demo"><b>Modo demostración:</b> no hay servidor ni base de datos. Todo ocurre en tu navegador y se pierde al recargar la página; el puntaje lo calcula el mismo motor, pero sin valor de autoridad.</div>}
        <main className={`mx-auto w-full flex-1 px-4 py-6 ${labRoute ? 'max-w-[1600px]' : 'max-w-7xl'} sm:px-6`}><ErrorBoundary key={loc.pathname + loc.search} compact><Outlet /></ErrorBoundary></main>
        <footer className="border-t hairline px-6 py-4 text-center text-xs text-slate-500">GPA Academy · Santo Domingo, República Dominicana · Simulación educativa: no sustituye la formación quirúrgica.</footer>
      </div>
    </div>
  );
}

function UserBox({ onLogout }: { onLogout: () => void }) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="rounded-xl border hairline bg-black/20 p-3 text-sm">
      <div className="truncate font-medium text-white">{user.name}</div>
      <div className="truncate text-xs text-slate-400">{user.email}</div>
      <div className="mt-2 flex items-center justify-between gap-2"><Badge tone="cyan">{ROLE_LABEL[user.role]}</Badge>{user.isExample && <Badge tone="gold">Cuenta de ejemplo</Badge>}</div>
      <Button variant="ghost" size="sm" className="mt-3 w-full" onClick={onLogout}>Cerrar sesión</Button>
    </div>
  );
}

export { Logo };
