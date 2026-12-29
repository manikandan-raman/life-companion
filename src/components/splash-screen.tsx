"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

const MIN_SPLASH_DURATION_MS = 1000;
const MAX_SPLASH_DURATION_MS = 6000;
const EXIT_TRANSITION_MS = 150;

interface SplashContextValue {
  reportDashboardReady: () => void;
  isSplashVisible: boolean;
}

const SplashContext = createContext<SplashContextValue>({
  reportDashboardReady: () => {},
  isSplashVisible: false,
});

export function useReportDashboardReady(ready: boolean) {
  const { reportDashboardReady } = useContext(SplashContext);

  useEffect(() => {
    if (ready) {
      reportDashboardReady();
    }
  }, [ready, reportDashboardReady]);
}

function SplashOverlay({ fading }: { fading: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading MK Digi"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#000000]"
      style={{
        opacity: fading ? 0 : 1,
        pointerEvents: fading ? "none" : "auto",
        transition: `opacity ${EXIT_TRANSITION_MS}ms cubic-bezier(0.3, 0, 1, 1)`,
      }}
    >
      {/* A02 stacked Swiss lockup with L05 wordmark stagger animation */}
      <div
        aria-hidden="true"
        className="relative h-36 w-36 rounded-[32px] border border-[#27272A] bg-[#111113] select-none"
      >
        <span
          className="splash-stagger-mk absolute left-[27px] top-[26px] font-display text-[47px] font-bold leading-none tracking-[-0.04em] text-[#FAFAFA]"
        >
          mk
        </span>
        <span
          className="splash-stagger-digi absolute left-[27px] top-[72px] font-display text-[39px] font-bold leading-none tracking-[-0.036em] text-[#2563EB]"
        >
          digi
        </span>
        <span
          className="splash-stagger-dot absolute right-[26px] top-[34px] h-[14px] w-[14px] rounded-full bg-[#2563EB]"
        />
      </div>
    </div>
  );
}

interface SplashProviderProps {
  children: ReactNode;
}

export function SplashProvider({ children }: SplashProviderProps) {
  const pathname = usePathname();
  const [isDashboardInitial] = useState(() => pathname === "/");

  const [minElapsed, setMinElapsed] = useState(false);
  const [windowLoaded, setWindowLoaded] = useState(false);
  const [dashboardReady, setDashboardReady] = useState(false);
  const [forceExit, setForceExit] = useState(false);
  const [fading, setFading] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const reportDashboardReady = useCallback(() => {
    setDashboardReady(true);
  }, []);

  // Minimum display timer (1s) + safety cap (6s)
  useEffect(() => {
    const minTimer = window.setTimeout(() => {
      setMinElapsed(true);
    }, MIN_SPLASH_DURATION_MS);

    const maxTimer = window.setTimeout(() => {
      setForceExit(true);
    }, MAX_SPLASH_DURATION_MS);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  // Track window load completion for non-dashboard initial routes
  useEffect(() => {
    if (document.readyState === "complete") {
      const id = window.setTimeout(() => setWindowLoaded(true), 0);
      return () => window.clearTimeout(id);
    }

    const handleLoad = () => setWindowLoaded(true);
    window.addEventListener("load", handleLoad, { once: true });
    return () => window.removeEventListener("load", handleLoad);
  }, []);

  const navigatedAwayFromDashboard = isDashboardInitial && pathname !== "/";
  const contentReady = isDashboardInitial
    ? dashboardReady || navigatedAwayFromDashboard
    : windowLoaded;

  // Trigger exit fade once ready + min duration elapsed (or safety timeout fired)
  useEffect(() => {
    if (dismissed || fading) return;
    if ((minElapsed && contentReady) || forceExit) {
      const fadeId = window.setTimeout(() => setFading(true), 0);
      return () => window.clearTimeout(fadeId);
    }
  }, [dismissed, fading, minElapsed, contentReady, forceExit]);

  // Unmount splash overlay after D08 surface-exit transition finishes
  useEffect(() => {
    if (!fading || dismissed) return;
    const unmountTimer = window.setTimeout(() => {
      setDismissed(true);
    }, EXIT_TRANSITION_MS + 20);
    return () => window.clearTimeout(unmountTimer);
  }, [fading, dismissed]);

  const value = useMemo<SplashContextValue>(
    () => ({
      reportDashboardReady,
      isSplashVisible: !dismissed,
    }),
    [reportDashboardReady, dismissed]
  );

  return (
    <SplashContext.Provider value={value}>
      {children}
      {!dismissed && <SplashOverlay fading={fading} />}
    </SplashContext.Provider>
  );
}
