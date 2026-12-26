"use client";

import { useMemo } from "react";
import { format, subMonths, addMonths, startOfMonth } from "date-fns";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
  ariaLabel = "Select month",
}: MonthPickerProps) {
  // Generate list of months (future months + current month + past months)
  const months = useMemo(() => {
    const result: { value: string; label: string; date: Date }[] = [];
    const today = new Date();

    // Add future months first (most future at top)
    for (let i = futureMonths; i >= 1; i--) {
      const date = startOfMonth(addMonths(today, i));
      result.push({
        value: format(date, "yyyy-MM"),
        label: format(date, "MMMM yyyy"),
        date,
      });
    }

    // Add current month and past months
    for (let i = 0; i <= monthsToShow; i++) {
      const date = startOfMonth(subMonths(today, i));
      result.push({
        value: format(date, "yyyy-MM"),
        label: format(date, "MMMM yyyy"),
        date,
      });
    }

    return result;
  }, [monthsToShow, futureMonths]);

  const currentValue = format(startOfMonth(value), "yyyy-MM");
  const currentIndex = months.findIndex((m) => m.value === currentValue);
  // months[] is ordered newest -> oldest, so index + 1 is previous month and index - 1 is next month
  const canGoPrev = currentIndex !== -1 && currentIndex < months.length - 1;
  const canGoNext = currentIndex > 0;

  const handleChange = (selectedValue: string) => {
    const selected = months.find((m) => m.value === selectedValue);
    if (selected) {
      onChange(selected.date);
    }
  };

  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-muted/50 border border-border/50 p-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Previous month"
        disabled={!canGoPrev}
        onClick={() => canGoPrev && onChange(months[currentIndex + 1].date)}
        className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground transition-transform duration-150 active:scale-90 disabled:opacity-30"
      >
        <ChevronLeft aria-hidden="true" className="h-4 w-4" />
      </Button>

      <Select value={currentValue} onValueChange={handleChange}>
        <SelectTrigger
          aria-label={ariaLabel}
          className="w-auto min-w-[146px] h-8 px-2.5 border-0 bg-transparent shadow-none hover:bg-muted/60 rounded-full transition-colors focus-visible:ring-1"
        >
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <SelectValue placeholder="Select month" />
          </div>
        </SelectTrigger>
        <SelectContent>
          {months.map((month) => (
            <SelectItem key={month.value} value={month.value}>
              {month.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Next month"
        disabled={!canGoNext}
        onClick={() => canGoNext && onChange(months[currentIndex - 1].date)}
        className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground transition-transform duration-150 active:scale-90 disabled:opacity-30"
      >
        <ChevronRight aria-hidden="true" className="h-4 w-4" />
      </Button>
    </div>
  );
}

