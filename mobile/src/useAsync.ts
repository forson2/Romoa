import { type DependencyList, useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from './api';

interface AsyncState<T> {
  data: T | undefined;
  error: ApiError | null;
  loading: boolean;
  refreshing: boolean;
}

/** Load data when the inputs change; `reload(true)` refreshes without hiding what is on screen. */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<AsyncState<T>>({ data: undefined, error: null, loading: true, refreshing: false });
  const latest = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);

  const reload = useCallback(
    async (refresh = false) => {
      const call = ++latest.current;
      setState((s) => ({ ...s, error: null, loading: !refresh, refreshing: refresh }));
      try {
        const data = await run();
        if (call === latest.current) setState({ data, error: null, loading: false, refreshing: false });
      } catch (e) {
        const error = e instanceof ApiError ? e : new ApiError(0, 'unknown', 'Something went wrong. Please try again.');
        if (call === latest.current) setState((s) => ({ ...s, error, loading: false, refreshing: false }));
      }
    },
    [run],
  );

  useEffect(() => {
    reload();
    return () => {
      latest.current++; // ignore answers that arrive after leaving the screen
    };
  }, [reload]);

  return { ...state, reload, setData: (data: T) => setState((s) => ({ ...s, data })) };
}
