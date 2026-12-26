"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Smoothly interpolates a numeric value with cubic ease-out using requestAnimationFrame.
 * Automatically snaps immediately when prefers-reduced-motion is enabled.
 */
export function useAnimatedNumber(target: number, durationMs = 450): number {
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const from = currentRef.current;
    if (prefersReduced || from === target || durationMs <= 0) {
      currentRef.current = target;
      const id = window.requestAnimationFrame(() => setDisplay(target));
      return () => window.cancelAnimationFrame(id);
    }

    let frameId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (target - from) * eased;
      currentRef.current = next;
      setDisplay(next);

      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [target, durationMs]);

  return display;
}
