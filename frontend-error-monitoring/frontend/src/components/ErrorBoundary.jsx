import React from 'react';
import { logFrontendError } from '../utils/errorLogger';

export class ErrorBoundary extends React.Component {
  componentDidCatch(error, errorInfo) {
    logFrontendError(error, {
      source: 'react_error_boundary',
      stackTrace: errorInfo?.componentStack,
    });
  }

  render() {
    if (this.state?.hasError) return this.props.fallback || null;
    return this.props.children;
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }
}
