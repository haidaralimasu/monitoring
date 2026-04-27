import { Component, ErrorInfo, ReactNode } from 'react';
import { sendError } from '../utils/errorReporter';
import { ErrorMonitorConfig, DEFAULT_CONFIG } from '../types/error';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Optional fallback UI to show when an error is caught. */
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode);
  /** Error monitor config overrides. */
  config?: Partial<ErrorMonitorConfig>;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * React Error Boundary that catches render-time crashes and reports them
 * to the error monitoring backend.
 *
 * Usage:
 * ```tsx
 * <ErrorBoundary
 *   fallback={(error, reset) => (
 *     <div>
 *       <h2>Something went wrong</h2>
 *       <p>{error.message}</p>
 *       <button onClick={reset}>Try Again</button>
 *     </div>
 *   )}
 *   config={{ endpoint: '/api/errors' }}
 * >
 *   <App />
 * </ErrorBoundary>
 * ```
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    const config: ErrorMonitorConfig = { ...DEFAULT_CONFIG, ...this.props.config };

    // Combine React component stack with the JS stack
    const fullStack = [error.stack, 'React Component Stack:', errorInfo.componentStack]
      .filter(Boolean)
      .join('\n');

    sendError(error.message, 'runtime', config, { stack: fullStack });
  }

  resetError = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (this.state.hasError && this.state.error) {
      if (typeof this.props.fallback === 'function') {
        return this.props.fallback(this.state.error, this.resetError);
      }
      if (this.props.fallback) {
        return this.props.fallback;
      }
      // Default fallback — minimal, user doesn't see error details
      return null;
    }

    return this.props.children;
  }
}
