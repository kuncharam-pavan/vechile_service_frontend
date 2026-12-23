import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

/** A lazily loaded page failed to download (new deployment, flaky network). */
export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
      error.message,
    )
  );
}

interface Props {
  children: ReactNode;
  /** Changing this value clears the error (e.g. the current path). */
  resetKey?: string;
  /** Full-screen variant for errors outside the app shell. */
  fullScreen?: boolean;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error', error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  private retry = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = isChunkLoadError(error);
    return (
      <div
        role="alert"
        className={
          this.props.fullScreen
            ? 'flex min-h-screen items-center justify-center bg-slate-50 p-6'
            : 'flex min-h-[60vh] items-center justify-center p-6'
        }
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200/70 bg-white p-8 text-center shadow-sm animate-fade-in">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <AlertTriangle size={22} aria-hidden />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">
            {chunk ? 'A new version is available' : 'Something went wrong on this page'}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {chunk
              ? 'Part of the application could not be downloaded. Reload the page to get the latest version.'
              : 'The page hit an unexpected error. You can try again; your other work is unaffected.'}
          </p>
          {!chunk && error.message && (
            <p className="mt-3 break-words rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500">{error.message}</p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {chunk ? (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-600"
              >
                <RefreshCw size={16} aria-hidden /> Reload page
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={this.retry}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-600"
                >
                  <RotateCcw size={16} aria-hidden /> Try again
                </button>
                <button
                  type="button"
                  onClick={() => window.location.assign('/')}
                  className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  Go to start page
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }
}
