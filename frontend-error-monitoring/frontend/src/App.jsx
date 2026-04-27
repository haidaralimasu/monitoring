import { Routes, Route, Link } from 'react-router-dom';
import NotFound from './pages/NotFound';
import { trackAsyncOperation, trackWalletConnection } from './utils/errorLogger';

function Home() {
  const simulateAsyncError = () => {
    trackAsyncOperation(async () => {
      throw new Error('Payment API failed');
    });
  };

  const simulateWalletError = () => {
    trackWalletConnection(async () => {
      throw new Error('Wallet connection rejected by user');
    });
  };

  return (
    <div style={{ padding: 24 }}>
      <h1>Frontend Error Monitoring Demo</h1>
      <button onClick={() => { throw new Error('Button crashed the page'); }}>Crash JS</button>{' '}
      <button onClick={simulateAsyncError}>Async Error</button>{' '}
      <button onClick={simulateWalletError}>Wallet Error</button>{' '}
      <Link to="/missing-page">Open 404</Link>
    </div>
  );
}

export default function App() {
  return <Routes><Route path="/" element={<Home />} /><Route path="*" element={<NotFound />} /></Routes>;
}
