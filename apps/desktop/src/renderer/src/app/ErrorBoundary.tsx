import { Component, type ErrorInfo, type PropsWithChildren, type ReactNode } from 'react';
import { CrashScreen } from './CrashScreen';

type State = { error: Error | null };

/**
 * Keeps a failing render from leaving a blank window: what broke is said in
 * plain words, with the reason under it and a way to start again.
 */
export class ErrorBoundary extends Component<PropsWithChildren, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('The interface failed to render', error, info.componentStack);
  }

  override render(): ReactNode {
    return this.state.error === null ? (
      this.props.children
    ) : (
      <CrashScreen error={this.state.error} />
    );
  }
}
