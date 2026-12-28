/**
 * Lightweight zero-dependency reactive store separating Canonical Data (persisted,
 * domain-owned state) from Operational Sidecar state (transient UI flags, hover/scroll
 * locks, loading spinners). Inspired by single-writer canonical/operational separation.
 */

export interface SurfaceStoreState<TCanonical, TOperational> {
  readonly canonical: TCanonical;
  readonly operational: TOperational;
}

export type SurfaceStateUpdater<T> = T | ((current: T) => T);

export type SurfaceEqualityFn<T> = (a: T, b: T) => boolean;

export interface SurfaceStore<TCanonical, TOperational> {
  getState(): SurfaceStoreState<TCanonical, TOperational>;
  getCanonical(): TCanonical;
  getOperational(): TOperational;
  setCanonical(updater: SurfaceStateUpdater<TCanonical>): boolean;
  setOperational(updater: SurfaceStateUpdater<TOperational>): boolean;
  /** Returns a JSON-safe snapshot of canonical domain state, excluding operational sidecars. */
  snapshotCanonical(): TCanonical;
  subscribe(listener: (state: SurfaceStoreState<TCanonical, TOperational>) => void): () => void;
  select<TSlice>(
    selector: (state: SurfaceStoreState<TCanonical, TOperational>) => TSlice,
    listener: (next: TSlice, previous: TSlice) => void,
    equalityFn?: SurfaceEqualityFn<TSlice>,
  ): () => void;
}

export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (
    typeof a !== 'object' ||
    a === null ||
    typeof b !== 'object' ||
    b === null
  ) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!Object.is(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a as Record<string, unknown>);
  const keysB = Object.keys(b as Record<string, unknown>);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (
      !Object.prototype.hasOwnProperty.call(b, key) ||
      !Object.is(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
      )
    ) {
      return false;
    }
  }
  return true;
}

export function createSurfaceStore<TCanonical, TOperational>(initial: {
  canonical: TCanonical;
  operational: TOperational;
}): SurfaceStore<TCanonical, TOperational> {
  let state: SurfaceStoreState<TCanonical, TOperational> = {
    canonical: initial.canonical,
    operational: initial.operational,
  };
  const listeners = new Set<(next: SurfaceStoreState<TCanonical, TOperational>) => void>();

  const notify = () => {
    for (const listener of [...listeners]) {
      listener(state);
    }
  };

  const applyUpdater = <T>(current: T, updater: SurfaceStateUpdater<T>): T =>
    typeof updater === 'function'
      ? (updater as (value: T) => T)(current)
      : updater;

  return {
    getState: () => state,
    getCanonical: () => state.canonical,
    getOperational: () => state.operational,
    setCanonical(updater) {
      const nextCanonical = applyUpdater(state.canonical, updater);
      if (Object.is(nextCanonical, state.canonical)) return false;
      state = {
        canonical: nextCanonical,
        operational: state.operational,
      };
      notify();
      return true;
    },
    setOperational(updater) {
      const nextOperational = applyUpdater(state.operational, updater);
      if (Object.is(nextOperational, state.operational)) return false;
      state = {
        canonical: state.canonical,
        operational: nextOperational,
      };
      notify();
      return true;
    },
    snapshotCanonical() {
      return typeof structuredClone === 'function'
        ? structuredClone(state.canonical)
        : (JSON.parse(JSON.stringify(state.canonical)) as TCanonical);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    select(selector, listener, equalityFn = shallowEqual) {
      let previous = selector(state);
      return this.subscribe((nextState) => {
        const next = selector(nextState);
        if (equalityFn(previous, next)) return;
        const prev = previous;
        previous = next;
        listener(next, prev);
      });
    },
  };
}
