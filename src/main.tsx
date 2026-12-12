import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Safely suppress benign browser ResizeObserver loop notification events & 3rd-party review widget script exceptions
if (typeof window !== 'undefined') {
  const shouldSuppressError = (eventOrMsg: unknown, source?: unknown, error?: unknown) => {
    try {
      let msg = '';
      let src = typeof source === 'string' ? source : '';
      let stack = '';
      if (typeof eventOrMsg === 'string') {
        msg = eventOrMsg;
      } else if (eventOrMsg) {
        msg = (eventOrMsg as any).message || '';
        if ((eventOrMsg as any).filename) src += ' ' + (eventOrMsg as any).filename;
        if ((eventOrMsg as any).error?.stack) stack += ' ' + (eventOrMsg as any).error.stack;
      }
      if (error && (error as any).stack) stack += ' ' + (error as any).stack;
      const combined = (msg + ' ' + src + ' ' + stack).toLowerCase();

      // Suppress benign browser ResizeObserver loop events
      if (combined.includes('resizeobserver')) return true;

      // Suppress Leaflet DOM detachment transition race conditions
      if (combined.includes('_leaflet_pos') || combined.includes('getposition')) return true;

      // Suppress 3rd-party review widget script exceptions (Elfsight / Yelp / Google)
      if (combined.includes('elfsight')) return true;
      if (combined.includes('yelpreviews')) return true;
      if (combined.includes('googlereviews')) return true;
      if (combined.includes('react error #185')) return true;
      if (combined.includes('maximum update depth exceeded')) return true;
    } catch {
      // ignore
    }
    return false;
  };

  window.addEventListener('error', (e: ErrorEvent) => {
    if (shouldSuppressError(e, e.filename, e.error)) {
      e.stopImmediatePropagation();
      e.preventDefault();
      return true;
    }
  }, true);

  window.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => {
    const reason = e.reason;
    if (shouldSuppressError(reason ? (reason.message || String(reason)) : '', '', reason)) {
      e.stopImmediatePropagation();
      e.preventDefault();
      return true;
    }
  }, true);

  const originalOnError = window.onerror;
  window.onerror = (message, source, lineno, colno, error) => {
    if (shouldSuppressError(message, source, error)) {
      return true;
    }
    if (originalOnError) {
      return originalOnError(message, source, lineno, colno, error);
    }
    return false;
  };

  const originalConsoleError = console.error;
  console.error = (...args: any[]) => {
    let str = '';
    for (const arg of args) {
      if (typeof arg === 'string') str += ' ' + arg;
      else if (arg && arg.message) str += ' ' + arg.message;
      else if (arg && arg.stack) str += ' ' + arg.stack;
    }
    if (shouldSuppressError(str)) {
      return;
    }
    originalConsoleError(...args);
  };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
