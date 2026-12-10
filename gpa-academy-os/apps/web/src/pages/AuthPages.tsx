import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '../components/shell';
import { Button, Field, inputCls, Notice, Spinner } from '../components/ui';
import { DEMO } from '../lib/api';
import { useAuth } from '../lib/auth';

function Frame({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <div className="glass rounded-2xl p-6 sm:p-8">
          <h1 className="font-display text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-slate-300">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
        <p className="mt-5 text-center text-sm text-slate-400">{footer}</p>
        <p className="mt-6 text-center text-xs text-slate-500">GPA Academy · Santo Domingo, República Dominicana</p>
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
    <Frame title="Iniciar sesión" subtitle="Accede a tu laboratorio de simulación quirúrgica." footer={<>¿No tienes cuenta? <Link className="text-cyan-300 underline" to="/registro">Regístrate como estudiante</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Correo"><input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" /></Field>
        <Field label="Contraseña"><input className={inputCls} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <Notice tone="error">{err}</Notice>}
        <Button type="submit" className="w-full" disabled={busy || !email || !password}>{busy ? 'Entrando…' : 'Entrar'}</Button>
      </form>
      {DEMO && (
        <div className="mt-5 rounded-xl border border-gold/30 bg-gold/10 p-4 text-sm" data-testid="demo-accesos">
          <div className="font-medium text-gold-200">Modo demostración: entra con una cuenta de ejemplo</div>
          <div className="mt-1 text-xs text-slate-300">Contraseña de todas: <span className="font-data">GpaDemo-2026</span></div>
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
    <Frame title="Crear cuenta de estudiante" subtitle="El alta pública crea cuentas de estudiante. Las cuentas de instructor y administración las crea el equipo de GPA Academy." footer={<>¿Ya tienes cuenta? <Link className="text-cyan-300 underline" to="/entrar">Inicia sesión</Link></>}>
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
