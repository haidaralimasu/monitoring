import { useEffect } from 'react';
import { logFrontendError } from '../utils/errorLogger';

export default function NotFound() {
  useEffect(() => {
    logFrontendError(new Error('404 Page Not Found'), { source: '404' });
  }, []);

  return <h2>Page not found</h2>;
}
