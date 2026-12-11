import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Red de seguridad: si una pantalla falla, se muestra un aviso en español en vez de dejar la página en blanco. */
export class ErrorBoundary extends Component<{ children: ReactNode; compact?: boolean }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('Error de pantalla:', error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className={`mx-auto max-w-xl rounded-2xl border border-danger/40 bg-danger/10 p-6 ${this.props.compact ? '' : 'mt-16'}`} data-testid="error-pantalla">
        <h2 className="font-display text-xl font-semibold text-white">Algo salió mal en esta pantalla</h2>
        <p className="mt-2 text-sm text-slate-200">Tu trabajo guardado no se pierde. Puedes reintentar; si se repite, recarga la página.</p>
        <p className="mt-2 break-words font-data text-xs text-slate-400">{this.state.error.message}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="rounded-lg bg-cyan px-4 py-2 text-sm font-semibold text-ink hover:bg-cyan-300" onClick={() => this.setState({ error: null })}>Reintentar</button>
          <button className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm text-white hover:bg-white/10" onClick={() => window.location.reload()}>Recargar la página</button>
        </div>
      </div>
    );
  }
}
