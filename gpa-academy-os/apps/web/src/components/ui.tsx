import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, type ButtonHTMLAttributes, type ReactNode } from 'react';

type Variant = 'primary' | 'ghost' | 'gold' | 'danger';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-cyan text-ink hover:bg-cyan-300 shadow-[0_0_24px_rgba(0,194,209,0.25)] disabled:bg-white/10 disabled:text-white/40 disabled:shadow-none',
  gold: 'bg-gold text-ink hover:bg-gold-300 disabled:bg-white/10 disabled:text-white/40',
  ghost: 'bg-white/5 text-slate-100 hover:bg-white/10 border border-white/10 disabled:text-white/35 disabled:hover:bg-white/5',
  danger: 'bg-danger/15 text-danger hover:bg-danger/25 border border-danger/30 disabled:opacity-40',
};

export function Button({ variant = 'primary', size = 'md', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  return <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors ${size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'} ${VARIANT[variant]} ${className}`} />;
}

export function Panel({ title, action, children, className = '', pad = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`glass rounded-2xl ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b hairline px-4 py-3">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-cyan-300">{title}</h3>
          {action}
        </header>
      )}
      <div className={pad ? 'p-4' : ''}>{children}</div>
    </section>
  );
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; badge?: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-xl border hairline bg-black/20 p-1">
      {items.map((it) => (
        <button key={it.id} role="tab" aria-selected={value === it.id} onClick={() => onChange(it.id)}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${value === it.id ? 'bg-cyan text-ink shadow' : 'text-slate-300 hover:bg-white/5'}`}>
          {it.label}{it.badge && <span className="ml-1.5 text-[10px] opacity-70">{it.badge}</span>}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby={id} className="glass-solid max-h-[92vh] w-full max-w-3xl overflow-auto rounded-t-2xl p-5 shadow-2xl sm:rounded-2xl"
            initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between gap-4">
              <h2 id={id} className="font-display text-xl font-semibold">{title}</h2>
              <button onClick={onClose} aria-label="Cerrar" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-white/10 hover:text-white">✕</button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Bar({ value, max = 100, tone = 'cyan', label }: { value: number; max?: number; tone?: 'cyan' | 'gold' | 'ok' | 'danger'; label?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const color = { cyan: 'bg-cyan', gold: 'bg-gold', ok: 'bg-ok', danger: 'bg-danger' }[tone];
  return (
    <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      <div className={`h-full rounded-full ${color} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Stat({ label, value, unit, hint }: { label: string; value: ReactNode; unit?: string; hint?: string }) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className="text-xs uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5"><span className="font-display text-3xl font-semibold text-white font-data">{value}</span>{unit && <span className="text-sm text-slate-400">{unit}</span>}</div>
      {hint && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
    </div>
  );
}

export function Notice({ tone = 'info', title, children, className = '' }: { tone?: 'info' | 'warn' | 'example' | 'error'; title?: string; children: ReactNode; className?: string }) {
  const t = { info: 'border-cyan/30 bg-cyan/10', warn: 'border-gold/40 bg-gold/10', example: 'border-gold/40 bg-gold/10', error: 'border-danger/40 bg-danger/10' }[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'note'} className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${t} ${className}`}>
      {title && <div className="mb-0.5 font-display font-semibold">{title}</div>}
      <div className="text-slate-200">{children}</div>
    </div>
  );
}

export function Badge({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'cyan' | 'gold' | 'muted' | 'ok' }) {
  const t = { default: 'bg-white/10 text-slate-200', cyan: 'bg-cyan/15 text-cyan-300', gold: 'bg-gold/15 text-gold-300', muted: 'bg-white/5 text-slate-400', ok: 'bg-ok/15 text-ok' }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${t}`}>{children}</span>;
}

export function Spinner({ label = 'Cargando…' }: { label?: string }) {
  return <div role="status" className="flex items-center gap-3 p-6 text-slate-300"><span className="h-4 w-4 animate-spin rounded-full border-2 border-cyan border-t-transparent" />{label}</div>;
}

export const inputCls = 'w-full rounded-lg border border-white/15 bg-black/25 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan focus:outline-none';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block"><span className="mb-1 block text-xs font-medium uppercase tracking-wider text-slate-400">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}</label>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="font-display text-3xl font-semibold text-white">{title}</h1>{subtitle && <p className="mt-1 max-w-3xl text-sm text-slate-300">{subtitle}</p>}</div>
      {actions}
    </div>
  );
}

export const fmtScore = (n: number | null | undefined) => (n === null || n === undefined ? '—' : String(Math.round(n * 10) / 10).replace('.', ','));
export const fmtDate = (s: string | Date | null) => (s ? new Date(s).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
