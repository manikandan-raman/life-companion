"use client";

import { cn, formatCurrency } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";
import type { TransactionType } from "@/types";

interface BudgetProgressProps {
  type: TransactionType;
  label: string;
  current: number;
  goal: number;
  className?: string;
}

const typeColors: Record<TransactionType, { bg: string; progress: string; text: string }> = {
  income: {
    bg: "bg-income/10",
    progress: "[&>div]:bg-income",
    text: "text-income",
  },
  needs: {
    bg: "bg-needs/10",
    progress: "[&>div]:bg-needs",
    text: "text-needs",
  },
  wants: {
    bg: "bg-wants/10",
    progress: "[&>div]:bg-wants",
    text: "text-wants",
  },
  savings: {
    bg: "bg-savings/10",
    progress: "[&>div]:bg-savings",
    text: "text-savings",
  },
  investments: {
    bg: "bg-savings/10",
    progress: "[&>div]:bg-savings",
    text: "text-savings",
  },
};

export function BudgetProgress({
  type,
  label,
  current,
  goal,
  className,
}: BudgetProgressProps) {
  const isGoalType = type === "savings" || type === "investments" || type === "income";
  const rawPercentage = goal > 0 ? (current / goal) * 100 : 0;
  const percentage = Math.min(rawPercentage, 100);
  const isOverBudget = current > goal && !isGoalType;
  const isGoalReached = current >= goal && goal > 0 && isGoalType;
  const colors = typeColors[type];

  const formatAmount = formatCurrency;

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className={cn("w-2 h-2 rounded-full", colors.bg.replace("/10", ""))} 
               style={{ backgroundColor: `var(--${type === "investments" ? "savings" : type})` }} />
          <span className="text-sm font-medium">{label}</span>
        </div>
        <div className="flex items-center gap-2 text-sm tabular-nums privacy-blur">
          <span className={cn(isOverBudget ? "text-destructive" : colors.text)}>
            {formatAmount(current)}
          </span>
          <span className="text-muted-foreground">/</span>
          <span className="text-muted-foreground">{formatAmount(goal)}</span>
        </div>
      </div>
      <Progress
        value={percentage}
        className={cn(
          "h-2",
          colors.bg,
          isOverBudget ? "[&>div]:bg-destructive" : colors.progress
        )}
      />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>
          {rawPercentage.toFixed(0)}% {isGoalType ? "saved" : "used"}
        </span>
        {goal > current && (
          <span className="privacy-blur">
            {formatAmount(goal - current)} {isGoalType ? "to goal" : "remaining"}
          </span>
        )}
        {isGoalReached && (
          <span className="text-income font-medium">Goal reached!</span>
        )}
        {isOverBudget && (
          <span className="text-destructive privacy-blur">
            {formatAmount(current - goal)} over budget
          </span>
        )}
      </div>
    </div>
  );
}
