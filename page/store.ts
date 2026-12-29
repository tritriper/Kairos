import { useSyncExternalStore } from 'react';

/** A value shared by several screens, that outlives each of them. */
export interface Store<T> {
  get: () => T;
  set: (value: T) => void;
  /** Calls back at each change, until the returned function is called. */
  subscribe: (listener: () => void) => () => void;
  use: () => T;
}

export function createStore<T>(initial: T): Store<T> {
  let current = initial;
  const listeners = new Set<() => void>();
  const get = () => current;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    get,
    subscribe,
    set(value) {
      current = value;
      for (const listener of listeners) listener();
    },
    use: () => useSyncExternalStore(subscribe, get),
  };
}

/** The same, kept on the phone. `read` turns what was saved, or null, into a valid value. */
export function createSavedStore<T>(key: string, read: (saved: unknown) => T): Store<T> {
  const load = () => {
    try {
      return read(JSON.parse(localStorage.getItem(key) ?? 'null'));
    } catch {
      return read(null);
    }
  };
  const store = createStore(load());
  // Another tab changed it.
  window.addEventListener('storage', (event) => {
    if (event.key === key) store.set(load());
  });
  return {
    ...store,
    set(value) {
      localStorage.setItem(key, JSON.stringify(value));
      store.set(value);
    },
  };
}
