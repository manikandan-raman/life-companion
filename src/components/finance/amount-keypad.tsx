"use client";

import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";

interface AmountKeypadProps {
  value: string;
  onChange: (next: string) => void;
  className?: string;
}

const MAX_INT_DIGITS = 9;
const MAX_DEC_DIGITS = 2;

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "backspace"] as const;

export function applyKeypadKey(current: string, key: (typeof KEYS)[number]): string {
  if (key === "backspace") {
    return current.slice(0, -1);
  }
  if (key === ".") {
    if (current.includes(".")) return current;
    return current === "" ? "0." : `${current}.`;
  }
  // Digit 0–9
  if (current === "0") {
    return key === "0" ? "0" : key;
  }
  const [intPart = "", decPart] = current.split(".");
  if (decPart !== undefined) {
    if (decPart.length >= MAX_DEC_DIGITS) return current;
    return `${current}${key}`;
  }
  if (intPart.length >= MAX_INT_DIGITS) return current;
  return `${current}${key}`;
}

export function AmountKeypad({ value, onChange, className }: AmountKeypadProps) {
  const handlePress = (key: (typeof KEYS)[number]) => {
    const next = applyKeypadKey(value, key);
    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <div
      role="group"
      aria-label="Amount keypad"
      className={cn(
        "grid grid-cols-3 gap-1 border-t border-border bg-background/80 px-3 pt-2 pb-1 select-none",
        className
      )}
    >
      {KEYS.map((key) => {
        const isBackspace = key === "backspace";
        return (
          <button
            key={key}
            type="button"
            aria-label={isBackspace ? "Delete digit" : key === "." ? "Decimal point" : key}
            onClick={() => handlePress(key)}
            className={cn(
              "h-11 rounded-xl text-foreground",
              "flex items-center justify-center font-display text-xl font-semibold tabular-nums",
              "transition-[transform,background-color] duration-100 ease-out",
              "active:scale-95 active:bg-secondary hover:bg-secondary/60",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isBackspace && "text-muted-foreground"
            )}
          >
            {isBackspace ? <Delete aria-hidden="true" className="h-5 w-5" /> : key}
          </button>
        );
      })}
    </div>
  );
}
