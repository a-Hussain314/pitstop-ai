import { useEffect, useState } from 'react';

// Returns `value`, but only after it stopped changing for `delay` ms.
// Used for search boxes: one request when the user pauses typing, not one per key.
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer); // typed again before the delay → restart the wait
  }, [value, delay]);

  return debounced;
}
