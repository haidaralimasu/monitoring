import { useState } from 'react';
import { useErrorMonitor } from './hooks/useErrorMonitor';
import { API } from './config';

/**
 * Demo app showing how the error monitor catches different types of errors.
 */
export default function App() {
  const { reportError, reportWalletError } = useErrorMonitor({
    endpoint: API.ERRORS,
    sessionId: `session-${Date.now()}`,
  });

  const [crashToggle, setCrashToggle] = useState(false);

  // This will crash the component and be caught by ErrorBoundary
  if (crashToggle) {
    throw new Error('Intentional render crash for testing!');
  }

  return (
    <div style={{ padding: 40, fontFamily: 'system-ui, sans-serif', maxWidth: 700 }}>
      <h1>Error Monitor — Demo</h1>
      <p style={{ color: '#666', marginBottom: 32 }}>
        Click the buttons below to simulate different error types.
        All errors are silently sent to the backend.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* 1. Runtime error */}
        <button onClick={() => {
          // @ts-expect-error intentional error
          undefined.property.access;
        }} style={btnStyle('#dc2626')}>
          Trigger Runtime Error
        </button>

        {/* 2. Unhandled promise rejection */}
        <button onClick={() => {
          Promise.reject(new Error('Unhandled async failure in demo'));
        }} style={btnStyle('#ea580c')}>
          Trigger Unhandled Promise Rejection
        </button>

        {/* 3. Network error (fetch to a non-existent endpoint) */}
        <button onClick={async () => {
          try {
            await fetch(`${API.BASE_URL}/api/non-existent-endpoint`);
          } catch {
            // Network errors are caught by the patched fetch
          }
        }} style={btnStyle('#ca8a04')}>
          Trigger 404 / Network Error
        </button>

        {/* 4. Wallet connection error */}
        <button onClick={() => {
          try {
            throw new Error('MetaMask: User rejected the request');
          } catch (err) {
            reportWalletError(err);
          }
        }} style={btnStyle('#7c3aed')}>
          Simulate Wallet Error
        </button>

        {/* 5. Manual async error */}
        <button onClick={() => {
          try {
            JSON.parse('not valid json {{{');
          } catch (err) {
            reportError(err, 'async');
          }
        }} style={btnStyle('#2563eb')}>
          Simulate Caught Async Error
        </button>

        {/* 6. Component crash (ErrorBoundary) */}
        <button onClick={() => setCrashToggle(true)} style={btnStyle('#be123c')}>
          Crash Component (ErrorBoundary Test)
        </button>
      </div>
    </div>
  );
}

function btnStyle(bg: string): React.CSSProperties {
  return {
    padding: '12px 20px',
    background: bg,
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    cursor: 'pointer',
    fontSize: 15,
    fontWeight: 500,
    textAlign: 'left',
  };
}
