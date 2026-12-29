"use client";

import { createElement, useState } from "react";
import { format, parseISO, isValid } from "date-fns";
import { cn, formatCurrency } from "@/lib/utils";
import { iconMap } from "@/lib/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { TransactionWithRelations, TransactionType } from "@/types";
import { StickyNote, Circle } from "lucide-react";

interface TransactionCardProps {
  transaction: TransactionWithRelations;
  onClick?: () => void;
  variant?: "card" | "compact";
  className?: string;
  style?: React.CSSProperties;
}

export function TransactionCard({
  transaction,
  onClick,
  variant = "card",
  className,
  style,
}: TransactionCardProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  const transactionType = transaction.type as TransactionType;
  const isIncome = transactionType === "income";

  // Get icon name from subcategory first, then category
  const iconName =
    transaction.subCategory?.icon || transaction.category?.icon || "circle";

  const typeColors: Record<TransactionType, string> = {
    income: "bg-income/15 text-income",
    needs: "bg-needs/15 text-needs",
    wants: "bg-wants/15 text-wants",
    savings: "bg-savings/15 text-savings",
    investments: "bg-savings/15 text-savings",
  };

  // Main title: subcategory name if exists, otherwise category name
  const title =
    transaction.subCategory?.name ||
    transaction.category?.name ||
    "Uncategorized";

  // Show description if provided
  const hasDescription =
    transaction.description && transaction.description.trim().length > 0;
  const hasNotes = transaction.notes && transaction.notes.trim().length > 0;

  const handleNotesClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setNotesOpen(!notesOpen);
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onClick || e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  };

  const iconElement = createElement(iconMap[iconName] ?? Circle, {
    className: variant === "compact" ? "h-4 w-4" : "h-5 w-5",
    strokeWidth: 1.75,
  });

  if (variant === "compact") {
    return (
      <div
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        aria-label={
          onClick
            ? `${title}, ${isIncome ? "income" : "expense"} ${formatCurrency(transaction.amount)}`
            : undefined
        }
        className={cn(
          "group flex items-center gap-3 px-3.5 py-2.5 sm:px-4 sm:py-3 transition-colors hover:bg-secondary/60 active:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          onClick && "cursor-pointer",
          className
        )}
        onClick={onClick}
        onKeyDown={handleCardKeyDown}
        style={style}
      >
        {/* Compact Icon */}
        <div
          className={cn(
            "flex items-center justify-center w-9 h-9 rounded-lg shrink-0",
            typeColors[transactionType]
          )}
        >
          {iconElement}
        </div>

        {/* Title + Sub-meta (no redundant date — shown in sticky day header) */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="font-medium text-sm text-foreground truncate leading-tight">
              {title}
            </p>
            {hasNotes && (
              <Popover open={notesOpen} onOpenChange={setNotesOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="View transaction notes"
                    onClick={handleNotesClick}
                    className="shrink-0 p-0.5 rounded hover:bg-muted/60 transition-colors text-muted-foreground/60 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <StickyNote className="h-3 w-3" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-72 p-3"
                  align="end"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <StickyNote className="h-4 w-4 text-muted-foreground" />
                      Notes
                    </div>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {transaction.notes}
                    </p>
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </div>
          {(hasDescription || transaction.account) && (
            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-muted-foreground min-w-0">
              {hasDescription && (
                <span className="truncate">{transaction.description}</span>
              )}
              {hasDescription && transaction.account && (
                <span className="text-muted-foreground/40 shrink-0">·</span>
              )}
              {transaction.account && (
                <span className="truncate shrink-0 max-w-[110px]">
                  {transaction.account.name}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Amount — Space Mono tabular alignment */}
        <p
          className={cn(
            "font-mono font-bold text-[13px] sm:text-sm tabular-nums text-right shrink-0 privacy-blur",
            isIncome ? "text-income" : "text-foreground"
          )}
        >
          {isIncome ? "+" : "-"}
          {formatCurrency(transaction.amount)}
        </p>
      </div>
    );
  }

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={
        onClick
          ? `${title}, ${isIncome ? "income" : "expense"} ${formatCurrency(transaction.amount)}`
          : undefined
      }
      className={cn(
        "card-modern group relative overflow-hidden rounded-2xl p-4 transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        onClick && "cursor-pointer",
        className
      )}
      onClick={onClick}
      onKeyDown={handleCardKeyDown}
      style={style}
    >
      {/* Subtle gradient overlay */}
      <div className="absolute inset-0 bg-linear-to-br from-white/2 via-transparent to-transparent pointer-events-none" />

      <div className="relative flex items-center gap-4">
        {/* Icon */}
        <div
          className={cn(
            "flex items-center justify-center w-12 h-12 rounded-xl shrink-0 transition-all duration-200 group-hover:scale-105",
            typeColors[transactionType]
          )}
        >
          {iconElement}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 flex items-center gap-3">
          {/* Left side - Text content */}
          <div className="flex-1 min-w-0">
            {/* Subcategory/Category name as main title */}
            <p className="font-semibold text-[15px] text-foreground truncate leading-tight">
              {title}
            </p>

            {/* Meta row: Date + Account */}
            <div className="flex items-center gap-1.5 mt-1 text-[11px] text-muted-foreground">
              <span>
                {(() => {
                  const raw: string | Date = transaction.transactionDate;
                  const d = typeof raw === "string" ? parseISO(raw) : raw;
                  return isValid(d) ? format(d, "MMM d") : "";
                })()}
              </span>
              {transaction.account && (
                <>
                  <span className="text-muted-foreground/40">•</span>
                  <span className="truncate max-w-[100px]">
                    {transaction.account.name}
                  </span>
                </>
              )}
            </div>

            {/* Description with notes icon inline */}
            {(hasDescription || hasNotes) && (
              <div className="flex items-center gap-1.5 mt-1.5">
                {hasDescription && (
                  <p className="text-xs text-muted-foreground/70 truncate">
                    {transaction.description}
                  </p>
                )}
                {!hasDescription && hasNotes && (
                  <span className="text-xs text-muted-foreground/50">
                    No description
                  </span>
                )}
                {hasNotes && (
                  <Popover open={notesOpen} onOpenChange={setNotesOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label="View transaction notes"
                        onClick={handleNotesClick}
                        className="shrink-0 p-0.5 rounded hover:bg-muted/50 transition-colors text-muted-foreground/50 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <StickyNote className="h-3 w-3" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-72 p-3"
                      align="end"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <StickyNote className="h-4 w-4 text-muted-foreground" />
                          Notes
                        </div>
                        <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                          {transaction.notes}
                        </p>
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            )}
          </div>

          {/* Right side - Amount (vertically centered) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <p
              className={cn(
                "font-bold text-base tabular-nums text-right privacy-blur",
                isIncome ? "text-income" : "text-foreground"
              )}
            >
              {isIncome ? "+" : "-"}
              {formatCurrency(transaction.amount)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
