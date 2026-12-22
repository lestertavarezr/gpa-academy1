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
        <h2 className="font-display text-xl font-semibold text-fg">Algo salió mal en esta pantalla</h2>
        <p className="mt-2 text-sm text-fg-2">Tu trabajo guardado no se pierde. Puedes reintentar; si se repite, recarga la página.</p>
        <p className="mt-2 break-words font-data text-xs text-fg-3">{this.state.error.message}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="rounded-lg bg-action px-4 py-2 text-sm font-semibold text-on-action hover:bg-action-hover" onClick={() => this.setState({ error: null })}>Reintentar</button>
          <button className="rounded-lg border border-edge bg-fg/5 px-4 py-2 text-sm text-fg hover:bg-fg/10" onClick={() => window.location.reload()}>Recargar la página</button>
        </div>
      </div>
    );
  }
}
