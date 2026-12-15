import { createEffect, createMemo, createRoot, createSignal, onCleanup, untrack, type Accessor, type Setter } from "solid-js";

// A small query cache, in the spirit of TanStack Query: one entry per key, shared by every
// screen that reads it, refreshed when a screen opens it again and after changes (invalidate).

type State<T> = { data?: T; error?: unknown; loading: boolean; at: number };
type Entry<T> = { get: Accessor<State<T>>; set: Setter<State<T>>; fetcher?: () => Promise<T>; inflight?: Promise<void>; users: number };

const entries = new Map<string, Entry<unknown>>();
const STALE_MS = 30_000;

function entry<T>(key: string): Entry<T> {
  let found = entries.get(key) as Entry<T> | undefined;
  if (!found) {
    const [get, set] = createRoot(() => createSignal<State<T>>({ loading: false, at: 0 }));
    found = { get, set, users: 0 };
    entries.set(key, found as Entry<unknown>);
  }
  return found;
}

function load<T>(item: Entry<T>): Promise<void> {
  if (!item.fetcher) return Promise.resolve();
  if (item.inflight) return item.inflight;
  item.set((state) => ({ ...state, loading: true }));
  const run = item
    .fetcher()
    .then(
      (data) => {
        item.set({ data, error: undefined, loading: false, at: Date.now() });
      },
      (error) => {
        item.set((state) => ({ ...state, error, loading: false, at: Date.now() }));
      },
    )
    .finally(() => {
      item.inflight = undefined;
    });
  item.inflight = run;
  return run;
}

export type Query<T> = {
  data: Accessor<T | undefined>;
  error: Accessor<unknown>;
  loading: Accessor<boolean>;
  /** True until the first answer (data or error) arrives. */
  pending: Accessor<boolean>;
  refetch: () => Promise<void>;
};

/** Reads `key` with `fetcher`; a null key waits (like `enabled: false`). */
export function createQuery<T>(key: () => string | null | false, fetcher: () => Promise<T>, options: { interval?: number } = {}): Query<T> {
  const current = createMemo(() => {
    const value = key();
    return value ? entry<T>(value) : null;
  });
  createEffect(() => {
    const item = current();
    if (!item) return;
    item.fetcher = fetcher;
    item.users += 1;
    const state = untrack(item.get);
    if (!state.at || Date.now() - state.at > STALE_MS || state.error) void load(item);
    let timer: ReturnType<typeof setInterval> | undefined;
    if (options.interval) timer = setInterval(() => { if (!document.hidden) void load(item); }, options.interval);
    onCleanup(() => {
      item.users -= 1;
      if (timer) clearInterval(timer);
    });
  });
  return {
    data: () => current()?.get().data,
    error: () => current()?.get().error,
    loading: () => current()?.get().loading ?? false,
    pending: () => {
      const item = current();
      return !!item && !item.get().at;
    },
    refetch: () => {
      const item = current();
      return item ? load(item) : Promise.resolve();
    },
  };
}

/** Marks every key that starts with `prefix` as old, and reloads those a screen shows. */
export async function invalidate(...prefixes: string[]) {
  const runs: Promise<void>[] = [];
  for (const [key, item] of entries) {
    if (!prefixes.some((prefix) => key === prefix || key.startsWith(`${prefix}:`))) continue;
    item.set((state) => ({ ...state, at: 0 }));
    if (item.users > 0) runs.push(load(item));
  }
  await Promise.all(runs);
}

/** Forgets everything (sign-out, another account). */
export function clearQueries() {
  for (const item of entries.values()) item.set({ loading: false, at: 0 });
  for (const [key, item] of entries) if (item.users <= 0) entries.delete(key);
}

/** Replaces the data of `key` with a fresh answer, as after a reply that returns the new state. */
export function setQueryData<T>(key: string, data: T) {
  entry<T>(key).set({ data, error: undefined, loading: false, at: Date.now() });
}
