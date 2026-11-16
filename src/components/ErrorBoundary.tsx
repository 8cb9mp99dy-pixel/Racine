import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Logo } from './Logo';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Last line of defence: a throw during render used to unmount the whole
 * tree and leave a blank white page, with the reason only visible in the
 * console. Your data lives in IndexedDB and is untouched by this, so the
 * useful thing to offer is a reload.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Racine crashed while rendering:', error, info.componentStack);
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-page px-6 text-center">
        <Logo size={64} />
        <div>
          <h1 className="text-lg font-semibold">Something went wrong on this screen</h1>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
            Your data is safe on this device — nothing was lost. Reloading usually clears it.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg bg-ink px-5 py-2.5 text-sm font-medium text-page"
        >
          Reload Racine
        </button>
        <details className="max-w-lg text-left">
          <summary className="cursor-pointer text-2xs text-muted">Technical details</summary>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-lg border border-line p-3 text-2xs text-muted">
            {error.message}
          </pre>
        </details>
      </div>
    );
  }
}
