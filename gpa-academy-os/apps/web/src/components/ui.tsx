import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';

type Variant = 'primary' | 'ghost' | 'quiet' | 'gold' | 'danger';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-action text-on-action hover:bg-action-hover disabled:bg-fg/10 disabled:text-fg-3',
  gold: 'bg-gold text-ink hover:brightness-110 disabled:bg-fg/10 disabled:text-fg-3',
  ghost: 'bg-fg/5 text-fg hover:bg-fg/10 border border-edge disabled:text-fg-3 disabled:opacity-60 disabled:hover:bg-fg/5',
  quiet: 'text-fg-2 hover:bg-fg/8 disabled:opacity-50',
  danger: 'bg-danger/15 text-danger hover:bg-danger/25 border border-danger/30 disabled:opacity-40',
};

export function Button({ variant = 'primary', size = 'md', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  return <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors ${size === 'sm' ? 'min-h-9 px-3 py-1.5 text-[13px] pointer-coarse:min-h-11' : 'min-h-11 px-4 py-2.5 text-sm'} ${VARIANT[variant]} ${className}`} />;
}

/** Botón de icono con nombre accesible y zona táctil suficiente. */
export function IconButton({ icon, label, className = '', ...p }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { icon: IconName; label: string }) {
  return <button {...p} aria-label={label} title={label} className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-fg/8 hover:text-fg disabled:opacity-40 pointer-coarse:h-11 pointer-coarse:w-11 ${className}`}><Icon name={icon} /></button>;
}

export function Panel({ title, action, children, className = '', pad = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`glass rounded-2xl ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-4 pt-4">
          <h3 className="font-display text-base font-semibold text-fg">{title}</h3>
          {action}
        </header>
      )}
      <div className={pad ? 'p-4' : title ? 'pt-3' : ''}>{children}</div>
    </section>
  );
}

/** Único selector de opciones de la app (secciones, modos, vistas): grupo de botones con `aria-pressed`. */
export function Segmented<T extends string>({ value, onChange, items, label, size = 'md', className = '' }: {
  value: T; onChange: (v: T) => void; items: { id: T; label: string; badge?: string; testid?: string; disabled?: boolean; title?: string }[]; label: string; size?: 'sm' | 'md'; className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`inline-flex rounded-xl border border-edge bg-well p-1 ${className}`}>
      {items.map((it) => (
        <button key={it.id} aria-pressed={value === it.id} onClick={() => onChange(it.id)} disabled={it.disabled} title={it.title} data-testid={it.testid}
          className={`flex-1 whitespace-nowrap rounded-lg font-medium transition-colors disabled:opacity-40 ${size === 'sm' ? 'min-h-8 px-2.5 text-[13px] pointer-coarse:min-h-9' : 'min-h-9 px-3.5 text-sm pointer-coarse:min-h-10'} ${value === it.id ? 'bg-action text-on-action' : 'text-fg-2 hover:bg-fg/8'}`}>
          {it.label}{it.badge && <span className="ml-1.5 text-xs opacity-80">{it.badge}</span>}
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
              <button onClick={onClose} aria-label="Cerrar" className="rounded-lg px-2 py-1 text-fg-3 hover:bg-fg/10 hover:text-fg">✕</button>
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
    <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 w-full overflow-hidden rounded-full bg-fg/10">
      <div className={`h-full rounded-full ${color} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Stat({ label, value, unit, hint }: { label: string; value: ReactNode; unit?: string; hint?: string }) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className="text-sm text-fg-3">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5"><span className="font-display text-3xl font-semibold text-fg font-data">{value}</span>{unit && <span className="text-sm text-fg-3">{unit}</span>}</div>
      {hint && <div className="mt-1 text-xs text-fg-3">{hint}</div>}
    </div>
  );
}

export function Notice({ tone = 'info', title, children, className = '' }: { tone?: 'info' | 'warn' | 'example' | 'error'; title?: string; children: ReactNode; className?: string }) {
  const t = { info: 'border-edge bg-fg/5', warn: 'border-edge bg-fg/5', example: 'border-edge bg-fg/5', error: 'border-danger/40 bg-danger/10' }[tone];
  const ic = { info: 'text-accent', warn: 'text-warn', example: 'text-warn', error: 'text-danger' }[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'note'} className={`flex gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed ${t} ${className}`}>
      <Icon name="info" size={18} className={`mt-0.5 ${ic}`} />
      <div className="min-w-0">
        {title && <div className="mb-0.5 font-display font-semibold text-fg">{title}</div>}
        <div className="max-w-[80ch] text-fg-2">{children}</div>
      </div>
    </div>
  );
}

export function Badge({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'cyan' | 'gold' | 'muted' | 'ok' }) {
  const t = { default: 'bg-fg/10 text-fg-2', cyan: 'bg-cyan/15 text-accent', gold: 'bg-gold/15 text-warn', muted: 'bg-fg/5 text-fg-3', ok: 'bg-ok/15 text-ok' }[tone];
  return <span className={`inline-flex items-center rounded-full whitespace-nowrap px-2 py-0.5 text-xs font-medium ${t}`}>{children}</span>;
}

export function Spinner({ label = 'Cargando…' }: { label?: string }) {
  return <div role="status" className="flex items-center gap-3 p-6 text-fg-2"><span className="h-4 w-4 animate-spin rounded-full border-2 border-cyan border-t-transparent" />{label}</div>;
}

export const inputCls = 'w-full rounded-lg border border-fg-3/70 bg-well min-h-11 px-3 py-2.5 text-base text-fg sm:text-sm placeholder:text-fg-3 focus:border-accent focus:outline-none';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-medium text-fg-2">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-fg-3">{hint}</span>}</label>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="font-display text-3xl font-semibold text-fg">{title}</h1>{subtitle && <p className="mt-1 max-w-3xl text-sm text-fg-2">{subtitle}</p>}</div>
      {actions}
    </div>
  );
}

export const fmtScore = (n: number | null | undefined) => (n === null || n === undefined ? '—' : String(Math.round(n * 10) / 10).replace('.', ','));
export const fmtDate = (s: string | Date | null) => (s ? new Date(s).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
