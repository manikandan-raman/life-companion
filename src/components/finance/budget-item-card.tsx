"use client";

import { createElement } from "react";
import { cn, formatCurrency } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MoreVertical,
  Check,
  AlertCircle,
  Clock,
  Calendar,
  Wallet,
  Target,
  Repeat,
} from "lucide-react";
import { getIcon } from "@/lib/icons";
import type { BudgetItemStatus } from "@/types";
import type { BudgetItemWithRelations } from "@/hooks/use-budgets";

const statusConfig: Record<
  BudgetItemStatus,
  {
    label: string;
    variant: "default" | "destructive" | "secondary" | "outline";
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  paid: { label: "Paid", variant: "secondary", icon: Check },
  unpaid: { label: "Pending", variant: "outline", icon: Clock },
  overdue: { label: "Overdue", variant: "destructive", icon: AlertCircle },
  due_today: { label: "Due Today", variant: "outline", icon: Clock },
  upcoming: { label: "Upcoming", variant: "secondary", icon: Calendar },
};

function formatDueDay(dueDay: number | null | undefined): string | null {
  if (!dueDay) return null;
  const suffix =
    dueDay === 1 || dueDay === 21 || dueDay === 31
      ? "st"
      : dueDay === 2 || dueDay === 22
        ? "nd"
        : dueDay === 3 || dueDay === 23
          ? "rd"
          : "th";
  return `${dueDay}${suffix}`;
}

interface BudgetItemCardProps {
  item: BudgetItemWithRelations;
  onEdit?: () => void;
  onDelete?: () => void;
  onMarkAsPaid?: () => void;
  variant?: "card" | "compact";
  className?: string;
}

export function BudgetItemCard({
  item,
  onEdit,
  onDelete,
  onMarkAsPaid,
  variant = "card",
  className,
}: BudgetItemCardProps) {
  const isLimit = item.itemType === "limit";
  const isPayment = item.itemType === "payment";
  const status = statusConfig[item.status];
  const StatusIcon = status.icon;

  const categoryIconName =
    item.category?.icon || (isLimit ? "Target" : "Receipt");

  const budgetAmount = parseFloat(String(item.amount));
  const spentAmount = item.actualSpent || 0;
  const rawPct = budgetAmount > 0 ? (spentAmount / budgetAmount) * 100 : 0;
  const progressPercentage = isLimit ? Math.min(rawPct, 100) : 0;
  const isOverBudget = isLimit && spentAmount > budgetAmount;
  const dueText = formatDueDay(item.dueDay);

  const iconToneClass = isPayment
    ? item.status === "overdue"
      ? "bg-destructive/15 text-destructive"
      : item.status === "due_today"
        ? "bg-warning/15 text-warning"
        : item.status === "paid"
          ? "bg-income/15 text-income"
          : "bg-primary/15 text-primary"
    : isOverBudget
      ? "bg-destructive/15 text-destructive"
      : "bg-primary/15 text-primary";

  const iconElement = createElement(getIcon(categoryIconName), {
    className: variant === "compact" ? "h-4 w-4" : "h-5 w-5",
  });

  if (variant === "compact") {
    return (
      <div
        className={cn(
          "px-3.5 py-3 sm:px-4 transition-colors hover:bg-secondary/50",
          isPayment && item.status === "overdue" && "bg-destructive/5",
          className
        )}
      >
        <div className="flex items-center gap-3">
          {/* Icon */}
          <div
            className={cn(
              "flex items-center justify-center w-9 h-9 rounded-lg shrink-0",
              iconToneClass
            )}
          >
            {iconElement}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="font-medium text-sm text-foreground truncate">
                {item.name}
              </p>
              {isPayment && item.status === "overdue" && (
                <Badge
                  variant="destructive"
                  className="text-[10px] px-1.5 py-0 h-4 shrink-0"
                >
                  Overdue
                </Badge>
              )}
              {isPayment && item.status === "due_today" && (
                <Badge
                  variant="outline"
                  className="text-[10px] px-1.5 py-0 h-4 shrink-0 border-warning/40 text-warning"
                >
                  Today
                </Badge>
              )}
              {item.isRecurring && (
                <Repeat
                  aria-label="Recurring"
                  className="h-3 w-3 text-muted-foreground/70 shrink-0"
                />
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5 min-w-0">
              {item.category && (
                <span className="truncate">{item.category.name}</span>
              )}
              {isPayment && item.category && dueText && (
                <span className="text-muted-foreground/40">·</span>
              )}
              {isPayment && dueText && (
                <span className="whitespace-nowrap">
                  {item.status === "paid" && item.paidDate
                    ? `Paid ${new Date(item.paidDate).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}`
                    : `Due ${dueText}`}
                </span>
              )}
              {isPayment && !dueText && item.status === "paid" && item.paidDate && (
                <span className="whitespace-nowrap">
                  Paid{" "}
                  {new Date(item.paidDate).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              )}
              {isPayment && item.account && (
                <>
                  <span className="text-muted-foreground/40">·</span>
                  <span className="truncate">{item.account.name}</span>
                </>
              )}
              {isLimit && (
                <span
                  className={cn(
                    "font-mono tabular-nums privacy-blur",
                    isOverBudget && "text-destructive"
                  )}
                >
                  {formatCurrency(spentAmount, { alwaysDecimals: false })} /{" "}
                  {formatCurrency(budgetAmount, { alwaysDecimals: false })}
                </span>
              )}
            </div>
          </div>

          {/* Right side: Amount + 1-tap Pay + Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isPayment ? (
              <span
                className={cn(
                  "font-mono font-bold text-sm tabular-nums privacy-blur",
                  item.status === "paid" && "text-muted-foreground line-through",
                  item.status === "overdue" && "text-destructive"
                )}
              >
                {formatCurrency(item.amount, { alwaysDecimals: false })}
              </span>
            ) : (
              <span
                className={cn(
                  "font-mono font-bold text-xs tabular-nums",
                  isOverBudget ? "text-destructive" : "text-muted-foreground"
                )}
              >
                {Math.round(rawPct)}%
              </span>
            )}

            {isPayment && item.status !== "paid" && onMarkAsPaid && (
              <Button
                type="button"
                size="sm"
                variant={item.status === "overdue" ? "destructive" : "default"}
                className="h-7 px-2.5 text-xs ml-1"
                onClick={onMarkAsPaid}
              >
                Pay
              </Button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${item.name}`}
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {isPayment && item.status !== "paid" && onMarkAsPaid && (
                  <DropdownMenuItem onClick={onMarkAsPaid}>
                    <Check className="h-4 w-4 mr-2" />
                    Mark as Paid
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onDelete}
                  className="text-destructive focus:text-destructive"
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Single clean progress bar for spending limits */}
        {isLimit && (
          <div className="mt-2.5 pl-12 space-y-1">
            <Progress
              value={progressPercentage}
              className={cn("h-1.5", isOverBudget && "[&>div]:bg-destructive")}
            />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="truncate">
                {isOverBudget ? "Over limit" : "Within limit"}
              </span>
              <span
                className={cn(
                  "font-mono tabular-nums privacy-blur",
                  isOverBudget && "text-destructive"
                )}
              >
                {formatCurrency(Math.abs(budgetAmount - spentAmount), {
                  alwaysDecimals: false,
                })}{" "}
                {isOverBudget ? "over" : "left"}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <Card
      className={cn(
        "border-border bg-card transition-colors overflow-hidden py-0 gap-0",
        isPayment && item.status === "overdue" && "border-destructive/40",
        isPayment && item.status === "due_today" && "border-warning/40",
        className
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex items-center justify-center w-10 h-10 rounded-xl shrink-0",
              iconToneClass
            )}
          >
            {iconElement}
          </div>

          <div className="flex-1 min-w-0 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 items-center">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-semibold text-sm truncate">{item.name}</h3>
              {isPayment && (
                <Badge
                  variant={status.variant}
                  className={cn(
                    "text-[10px] px-1.5 py-0 h-[18px] gap-0.5 shrink-0",
                    item.status === "due_today" &&
                      "border-warning/40 text-warning"
                  )}
                >
                  <StatusIcon className="h-2.5 w-2.5" />
                  {status.label}
                </Badge>
              )}
              {isLimit && (
                <Badge
                  variant="secondary"
                  className="text-[10px] px-1.5 py-0 h-[18px] gap-0.5 shrink-0"
                >
                  <Target className="h-2.5 w-2.5" />
                  Limit
                </Badge>
              )}
              {item.isRecurring && (
                <Repeat className="h-3 w-3 text-muted-foreground shrink-0" />
              )}
            </div>
            <div className="text-right">
              <p
                className={cn(
                  "font-mono font-bold text-sm tabular-nums privacy-blur",
                  isPayment &&
                    item.status === "paid" &&
                    "text-muted-foreground line-through",
                  isPayment && item.status === "overdue" && "text-destructive",
                  isLimit && isOverBudget && "text-destructive"
                )}
              >
                {formatCurrency(item.amount)}
              </p>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {item.category && (
                <>
                  <span className="truncate">{item.category.name}</span>
                  {isPayment && dueText && (
                    <span className="text-border">·</span>
                  )}
                </>
              )}
              {isPayment && dueText && (
                <span className="whitespace-nowrap">Due {dueText}</span>
              )}
              {isLimit && (
                <span
                  className={cn(
                    "font-mono privacy-blur tabular-nums",
                    isOverBudget && "text-destructive"
                  )}
                >
                  {formatCurrency(spentAmount)} spent
                </span>
              )}
            </div>
            <div className="text-right">
              {isPayment && item.paidDate ? (
                <p className="text-xs text-muted-foreground whitespace-nowrap">
                  Paid{" "}
                  {new Date(item.paidDate).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}
                </p>
              ) : isLimit ? (
                <p
                  className={cn(
                    "font-mono text-xs whitespace-nowrap privacy-blur tabular-nums",
                    isOverBudget ? "text-destructive" : "text-muted-foreground"
                  )}
                >
                  {formatCurrency(Math.abs(budgetAmount - spentAmount))}{" "}
                  {isOverBudget ? "over" : "left"}
                </p>
              ) : (
                <div className="h-4" />
              )}
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 -mr-1"
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isPayment && item.status !== "paid" && onMarkAsPaid && (
                <DropdownMenuItem onClick={onMarkAsPaid}>
                  <Check className="h-4 w-4 mr-2" />
                  Mark as Paid
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
              <DropdownMenuItem
                onClick={onDelete}
                className="text-destructive focus:text-destructive"
              >
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {isLimit && (
          <div className="mt-3 pt-3 border-t border-border">
            <Progress
              value={progressPercentage}
              className={cn("h-2", isOverBudget && "[&>div]:bg-destructive")}
            />
          </div>
        )}

        {isPayment && item.account && (
          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border text-xs text-muted-foreground">
            <Wallet className="h-3.5 w-3.5" />
            <span className="truncate">Pay from: {item.account.name}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
