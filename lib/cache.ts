// זיכרון קצר לנתונים שכבר נטענו (הפרופיל, מצב האירוח וכו'): מסך שנפתח שוב מציג אותם מיד,
// ומרענן ברקע. מתרוקן בהתנתקות.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

const store = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();

function notify(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}

export function peek<T>(key: string): T | undefined {
  return store.get(key) as T | undefined;
}

export function put<T>(key: string, value: T) {
  store.set(key, value);
  notify(key);
}

export function clearCache() {
  const keys = [...store.keys()];
  store.clear();
  keys.forEach(notify);
}

// רק מאזין לערך השמור, בלי לטעון (למשל אייקון בסרגל הטאבים).
export function useCacheValue<T>(key: string): T | undefined {
  const [data, setData] = useState<T | undefined>(() => peek<T>(key));
  useEffect(() => {
    const fn = () => setData(peek<T>(key));
    const set = listeners.get(key) ?? new Set();
    set.add(fn);
    listeners.set(key, set);
    fn();
    return () => {
      set.delete(fn);
    };
  }, [key]);
  return data;
}

// מחזיר את הערך השמור מיד (אם יש), ומרענן בכל כניסה למסך.
export function useCached<T>(key: string, load: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(() => peek<T>(key));
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    const fn = () => setData(peek<T>(key));
    const set = listeners.get(key) ?? new Set();
    set.add(fn);
    listeners.set(key, set);
    return () => {
      set.delete(fn);
    };
  }, [key]);

  const refresh = useCallback(() => {
    setError(null);
    return loadRef
      .current()
      .then((value) => put(key, value))
      .catch((e: Error) => setError(e.message));
  }, [key]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return { data, error, refresh };
}
