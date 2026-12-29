"use client";

import { useMemo, useState } from "react";
import { format, subMonths, addMonths, startOfMonth } from "date-fns";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MonthPickerProps {
  value: Date;
  onChange: (date: Date) => void;
  monthsToShow?: number;
  futureMonths?: number;
  ariaLabel?: string;
}

export function MonthPicker({
  value,
  onChange,
  monthsToShow = 12,
  futureMonths = 1,
  ariaLabel = "Selected month",
}: MonthPickerProps) {
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);

  const { minDate, maxDate } = useMemo(() => {
    const today = startOfMonth(new Date());
    return {
      minDate: startOfMonth(subMonths(today, monthsToShow)),
      maxDate: startOfMonth(addMonths(today, futureMonths)),
    };
  }, [monthsToShow, futureMonths]);

  const currentStart = startOfMonth(value);
  const currentKey = format(currentStart, "yyyy-MM");
  const prevMonth = startOfMonth(subMonths(currentStart, 1));
  const nextMonth = startOfMonth(addMonths(currentStart, 1));
  const canGoPrev = prevMonth.getTime() >= minDate.getTime();
  const canGoNext = nextMonth.getTime() <= maxDate.getTime();

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-1 rounded-full bg-card border border-border p-1"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Previous month"
        disabled={!canGoPrev}
        onClick={() => {
          if (!canGoPrev) return;
          setDirection("prev");
          onChange(prevMonth);
        }}
        className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground disabled:opacity-30"
      >
        <ChevronLeft aria-hidden="true" className="h-4 w-4" />
      </Button>

      <div className="flex items-center justify-center gap-1.5 min-w-[144px] h-8 px-2.5 select-none overflow-hidden">
        <Calendar aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <span
          key={currentKey}
          className={cn(
            "text-sm font-medium text-foreground whitespace-nowrap",
            direction === "next" && "animate-month-next",
            direction === "prev" && "animate-month-prev"
          )}
        >
          {format(currentStart, "MMMM yyyy")}
        </span>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Next month"
        disabled={!canGoNext}
        onClick={() => {
          if (!canGoNext) return;
          setDirection("next");
          onChange(nextMonth);
        }}
        className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground disabled:opacity-30"
      >
        <ChevronRight aria-hidden="true" className="h-4 w-4" />
      </Button>
    </div>
  );
}
