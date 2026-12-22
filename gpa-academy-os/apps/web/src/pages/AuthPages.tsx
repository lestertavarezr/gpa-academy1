import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '../components/shell';
import { Button, Field, inputCls, Notice, Spinner } from '../components/ui';
import { DEMO } from '../lib/api';
import portada from '../assets/portada-simulador.jpg';
import { useAuth } from '../lib/auth';

function Frame({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="grid min-h-full lg:grid-cols-[1.15fr_1fr]">
      <div className="relative flex min-h-60 flex-col justify-end overflow-hidden sm:min-h-72 lg:min-h-0">
        <img src={portada} alt="Plan de un colgajo de Limberg sobre el modelo de cabeza del simulador" className="absolute inset-0 h-full w-full object-cover object-[60%_55%]" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink from-5% via-ink/45 via-40% to-transparent to-75%" aria-hidden />
        <div className="relative p-5 sm:p-8 lg:p-12">
          <p className="font-brand text-4xl leading-[1.08] text-white lg:text-6xl">Educación que<br />Salva Vidas</p>
          <p className="mt-3 max-w-md text-base text-white/90 max-sm:hidden lg:text-lg">Practica colgajos y suturas paso a paso en un simulador educativo.</p>
          <p className="mt-4 text-xs text-white/75 max-lg:hidden">Modelo de cabeza: Lee Perry-Smith / Infinite-Realities e InfiniteScan, CC BY 3.0. No representa a ningún paciente.</p>
        </div>
      </div>
      <div className="flex items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-sm">
          <Logo />
          <h1 className="mt-8 font-display text-3xl font-semibold">{title}</h1>
          <p className="mt-1.5 text-sm text-fg-2">{subtitle}</p>
          <div className="mt-6">{children}</div>
          <p className="mt-6 text-sm text-fg-2">{footer}</p>
          <p className="mt-8 border-t border-edge pt-4 text-xs text-fg-3">GPA Academy · Santo Domingo, República Dominicana<span className="mt-1 block lg:hidden">Modelo de cabeza: Lee Perry-Smith / Infinite-Realities e InfiniteScan, CC BY 3.0.</span></p>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading) return <Spinner />;
  if (user) return <Navigate to="/app" replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true);
    try { await login(email, password); nav((loc.state as { from?: string } | null)?.from ?? '/app', { replace: true }); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <Frame title="Iniciar sesión" subtitle="Accede a tu laboratorio de simulación quirúrgica." footer={<>¿No tienes cuenta? <Link className="inline-block py-1.5 text-accent underline underline-offset-4" to="/registro">Regístrate como estudiante</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Correo"><input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" /></Field>
        <Field label="Contraseña"><input className={inputCls} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <Notice tone="error">{err}</Notice>}
        <Button type="submit" className="w-full" disabled={busy || !email || !password}>{busy ? 'Entrando…' : 'Entrar'}</Button>
      </form>
      {DEMO && (
        <div className="mt-5 rounded-xl border border-gold/40 bg-fg/5 p-4 text-sm" data-testid="demo-accesos">
          <div className="font-medium text-warn">Modo demostración: entra con una cuenta de ejemplo</div>
          <div className="mt-1 text-xs text-fg-2">Contraseña de todas: <span className="font-data">GpaDemo-2026</span></div>
          <div className="mt-3 flex flex-wrap gap-2">
            {[['estudiante@gpa.example', 'Estudiante'], ['instructor@gpa.example', 'Instructor'], ['admin@gpa.example', 'Administración']].map(([m, l]) => (
              <Button key={m} type="button" size="sm" variant="ghost" onClick={() => { setEmail(m); setPassword('GpaDemo-2026'); }}>{l}</Button>
            ))}
          </div>
        </div>
      )}
    </Frame>
  );
}

export function RegisterPage() {
  const { user, loading, register } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading) return <Spinner />;
  if (user) return <Navigate to="/app" replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true);
    try { await register(name, email, password); nav('/app', { replace: true }); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <Frame title="Crear cuenta de estudiante" subtitle="El alta pública crea cuentas de estudiante. Las cuentas de instructor y administración las crea el equipo de GPA Academy." footer={<>¿Ya tienes cuenta? <Link className="inline-block py-1.5 text-accent underline underline-offset-4" to="/entrar">Inicia sesión</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Nombre completo"><input className={inputCls} autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Correo"><input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Contraseña" hint="Mínimo 8 caracteres."><input className={inputCls} type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <Notice tone="error">{err}</Notice>}
        <Button type="submit" className="w-full" disabled={busy || !name || !email || password.length < 8}>{busy ? 'Creando…' : 'Crear cuenta'}</Button>
      </form>
    </Frame>
  );
}
