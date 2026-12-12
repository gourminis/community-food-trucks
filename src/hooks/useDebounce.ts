import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Custom hook to debounce a fast-changing value (e.g. form inputs, search queries)
 * by a specified delay (default 500ms).
 */
export function useDebouncedValue<T>(value: T, delayMs = 500): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delayMs]);

  return debouncedValue;
}

/**
 * Custom hook to debounce a callback function (e.g. auto-save, search, or API mutations).
 * - Fires after `delayMs` (default 500ms) of inactivity.
 * - Provides `flush()` to immediately bypass delay and execute the latest pending call (e.g. on Submit/Save).
 * - Provides `cancel()` to abort pending calls.
 */
export function useDebouncedCallback<T extends (...args: any[]) => any>(
  callback: T,
  delayMs = 500
): {
  run: (...args: Parameters<T>) => void;
  flush: (...args: any[]) => void;
  cancel: () => void;
  isPending: boolean;
} {
  const timerRef = useRef<NodeJS.Timeout | number | null>(null);
  const callbackRef = useRef<T>(callback);
  const lastArgsRef = useRef<Parameters<T> | null>(null);
  const [isPending, setIsPending] = useState(false);

  // Always keep latest callback reference without resetting timer
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const cancel = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsPending(false);
  }, []);

  const flush = useCallback((...args: any[]) => {
    cancel();
    const argsToUse = args.length > 0 ? (args as Parameters<T>) : lastArgsRef.current;
    if (argsToUse) {
      callbackRef.current(...argsToUse);
      lastArgsRef.current = null;
    }
  }, [cancel]);

  const run = useCallback((...args: Parameters<T>) => {
    lastArgsRef.current = args;
    cancel();
    setIsPending(true);

    timerRef.current = setTimeout(() => {
      if (lastArgsRef.current) {
        callbackRef.current(...lastArgsRef.current);
        lastArgsRef.current = null;
      }
      setIsPending(false);
      timerRef.current = null;
    }, delayMs);
  }, [cancel, delayMs]);

  return { run, flush, cancel, isPending };
}
