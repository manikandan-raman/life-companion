"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";

const STORAGE_KEY = "mkdigi-privacy-mode";
const listeners = new Set<() => void>();
let fallbackState = false;

function subscribe(callback: () => void) {
  listeners.add(callback);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === null) return fallbackState;
    return stored === "true";
  } catch {
    return fallbackState;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

interface PrivacyContextValue {
  isHidden: boolean;
  togglePrivacy: () => void;
}

const PrivacyContext = createContext<PrivacyContextValue>({
  isHidden: false,
  togglePrivacy: () => {},
});

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const isHidden = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  useEffect(() => {
    document.documentElement.dataset.privacy = isHidden ? "true" : "false";
  }, [isHidden]);

  const togglePrivacy = useCallback(() => {
    const next = !getSnapshot();
    fallbackState = next;
    document.documentElement.dataset.privacy = next ? "true" : "false";
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors (in-memory state still updates)
    }
    listeners.forEach((cb) => cb());
  }, []);

  return (
    <PrivacyContext.Provider value={{ isHidden, togglePrivacy }}>
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy() {
  return useContext(PrivacyContext);
}
