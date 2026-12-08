import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

// One shared store for every query, so switching tabs never refetches and the last
// good data is saved on the phone for offline use.

interface Entry {
  data?: unknown;
  savedAt?: number;
  error?: string;
  refreshing?: boolean;
  hydrated?: boolean;
}

const REFRESH_MS = 90_000;
const EMPTY: Entry = {};
const store = new Map<string, Entry>();
const inflight = new Set<string>();
const listeners = new Set<() => void>();

function patch(key: string, p: Partial<Entry>) {
  store.set(key, { ...store.get(key), ...p });
  listeners.forEach(l => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

async function hydrate(key: string) {
  if (store.get(key)?.hydrated) return;
  patch(key, { hydrated: true });
  try {
    const raw = await AsyncStorage.getItem(`cache:${key}`);
    if (raw && !store.get(key)?.savedAt) {
      const saved = JSON.parse(raw) as { data: unknown; savedAt: number };
      patch(key, { data: saved.data, savedAt: saved.savedAt });
    }
  } catch {
    // No saved copy; the network fetch fills it.
  }
}

async function refresh(key: string, fetcher: () => Promise<unknown>, manual = false) {
  if (inflight.has(key)) return;
  inflight.add(key);
  if (manual) patch(key, { refreshing: true });
  try {
    const data = await fetcher();
    const savedAt = Date.now();
    patch(key, { data, savedAt, error: undefined, refreshing: false });
    AsyncStorage.setItem(`cache:${key}`, JSON.stringify({ data, savedAt })).catch(() => {});
  } catch (e) {
    patch(key, { error: e instanceof Error ? e.message : 'Could not load data', refreshing: false });
  } finally {
    inflight.delete(key);
  }
}

/**
 * Shows the last saved data at once (works offline), then refreshes from Supabase,
 * every 90 seconds and whenever the app comes back to the foreground.
 */
export function useCachedQuery<T>(key: string | null, fetcher: () => Promise<T>) {
  const entry = useSyncExternalStore(subscribe, () => (key ? (store.get(key) ?? EMPTY) : EMPTY));

  useEffect(() => {
    if (!key) return;
    hydrate(key);
    const savedAt = store.get(key)?.savedAt;
    if (!savedAt || Date.now() - savedAt > REFRESH_MS) refresh(key, fetcher);
    const timer = setInterval(() => refresh(key, fetcher), REFRESH_MS);
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') refresh(key, fetcher);
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
    // The fetcher is fully described by the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return {
    data: (entry.data as T | undefined) ?? null,
    updatedAt: entry.savedAt ? new Date(entry.savedAt) : null,
    loading: !!key && !entry.savedAt && !entry.error,
    refreshing: !!entry.refreshing,
    offline: !!entry.error && !!entry.savedAt,
    error: entry.savedAt ? null : (entry.error ?? null),
    refresh: () => {
      if (key) refresh(key, fetcher, true);
    },
  };
}
