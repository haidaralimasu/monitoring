import { useEffect, useRef, useCallback, useMemo } from 'react';
import { ErrorMonitorConfig, DEFAULT_CONFIG, ErrorType } from '../types/error';
import { sendError, installGlobalListeners } from '../utils/errorReporter';

/**
 * React hook that installs global error listeners on mount and cleans up on unmount.
 *
 * Usage:
 * ```tsx
 * function App() {
 *   const { reportError, reportWalletError } = useErrorMonitor({
 *     endpoint: '/api/errors',
 *     sessionId: 'user-123',
 *   });
 *
 *   const connectWallet = async () => {
 *     try {
 *       await window.ethereum.request({ method: 'eth_requestAccounts' });
 *     } catch (err) {
 *       reportWalletError(err);
 *     }
 *   };
 *
 *   return <button onClick={connectWallet}>Connect Wallet</button>;
 * }
 * ```
 */
export function useErrorMonitor(overrides: Partial<ErrorMonitorConfig> = {}) {
  const config = useMemo<ErrorMonitorConfig>(
    () => ({ ...DEFAULT_CONFIG, ...overrides }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overrides.endpoint, overrides.enabled, overrides.sessionId]
  );

  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!config.enabled) return;

    cleanupRef.current = installGlobalListeners(config);

    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [config]);

  /**
   * Manually report an error (e.g., caught in a try/catch).
   */
  const reportError = useCallback(
    (error: unknown, type: ErrorType = 'async') => {
      if (error instanceof Error) {
        sendError(error.message, type, config, { stack: error.stack });
      } else if (typeof error === 'string') {
        sendError(error, type, config);
      } else {
        sendError('Unknown error', type, config);
      }
    },
    [config]
  );

  /**
   * Convenience method for wallet connection errors.
   */
  const reportWalletError = useCallback(
    (error: unknown) => {
      reportError(error, 'wallet');
    },
    [reportError]
  );

  return { reportError, reportWalletError };
}
