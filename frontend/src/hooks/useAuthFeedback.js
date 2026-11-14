import { useEffect, useState } from 'react';

export default function useAuthFeedback() {
  const [errorMessage, setErrorMessage] = useState('');
  const [retryAfter, setRetryAfter] = useState(0);

  useEffect(() => {
    if (retryAfter <= 0) return undefined;
    const timer = window.setTimeout(() => setRetryAfter((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [retryAfter]);

  function clearError() {
    setErrorMessage('');
    setRetryAfter(0);
  }

  function showError(error) {
    setErrorMessage(error?.message || 'Something went wrong. Try again.');
    if (error?.status === 429) setRetryAfter(Math.max(1, error.retryAfter || 60));
  }

  return { errorMessage, retryAfter, clearError, showError };
}
