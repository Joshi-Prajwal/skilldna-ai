import { useCallback, useEffect, useRef, useState } from "react";

/*
 * One piece of server data with its three states. `load` is called whenever `key` changes and
 * again by reload(). Old data stays on screen while a reload is in flight. With key null,
 * nothing is loaded.
 */
export function useResource(load, key) {
  const [state, setState] = useState({ data: null, loading: key != null, error: null });
  const loader = useRef(load);
  loader.current = load;
  const latest = useRef(0);

  const reload = useCallback(() => {
    if (key == null) return Promise.resolve();
    const request = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    return Promise.resolve()
      .then(() => loader.current())
      .then((data) => { if (request === latest.current) setState({ data, loading: false, error: null }); })
      .catch((e) => {
        if (request !== latest.current) return;
        setState((s) => ({ ...s, loading: false, error: e?.message || "Could not load this." }));
      });
  }, [key]);

  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}
