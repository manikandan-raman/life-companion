"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ReceiptIndianRupee,
  ChevronRight,
  AlertCircle,
  Check,
  Clock,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { BudgetPaymentDialog } from "@/components/finance/budget-payment-dialog";
import {
  useBudget,
  usePayBudgetItem,
  type BudgetItemWithRelations,
  type BudgetItemPaymentFormValues,
} from "@/hooks/use-budgets";
import { cn, formatCurrency } from "@/lib/utils";

interface BudgetWidgetProps {
  month?: number;
  year?: number;
  embedded?: boolean;
}

export function BudgetWidget({
  month: monthProp,
  year: yearProp,
  embedded = false,
}: BudgetWidgetProps = {}) {
  const [payingItem, setPayingItem] = useState<BudgetItemWithRelations | null>(null);

  const today = new Date();
  const month = monthProp ?? today.getMonth() + 1;
  const year = yearProp ?? today.getFullYear();

  const { data: budgetData, isLoading } = useBudget({ month, year });
  const payItem = usePayBudgetItem();

  const formatAmount = formatCurrency;

  const handlePayItem = async (data: BudgetItemPaymentFormValues) => {
    if (!payingItem) return;
    try {
      await payItem.mutateAsync({
        itemId: payingItem.id,
        data,
      });
      toast.success("Payment recorded successfully");
      setPayingItem(null);
    } catch {
      toast.error("Failed to record payment");
    }
  };

  // Get unpaid payment items, prioritizing overdue and due today
  const unpaidPayments = (budgetData?.data?.payments || [])
    .filter((i) => i.status !== "paid")
    .sort((a, b) => {
      const priority: Record<string, number> = { overdue: 0, due_today: 1, upcoming: 2, unpaid: 3, paid: 4 };
      return (priority[a.status] ?? 3) - (priority[b.status] ?? 3);
    })
    .slice(0, 3);

  const summary = budgetData?.summary;

  if (isLoading) {
    if (embedded) {
      return (
        <div className="space-y-3">
          <Skeleton className="h-14 rounded-xl" />
          <Skeleton className="h-14 rounded-xl" />
        </div>
      );
    }
    return (
      <div className="card-modern rounded-2xl overflow-hidden">
        <div className="p-5 pb-3 border-b border-border">
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="p-5 space-y-3">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
        </div>
      </div>
    );
  }

  const content = (
    <div className={embedded ? "space-y-3" : "p-5 space-y-3"}>
      {/* Summary Row */}
      {summary && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Due:{" "}
            <span className="text-foreground font-medium privacy-blur tabular-nums">
              {formatAmount(summary.payments.unpaidAmount)}
            </span>
          </span>
          <span className="text-muted-foreground tabular-nums">
            {summary.payments.paid}/{summary.payments.paid + summary.payments.unpaid} paid
          </span>
        </div>
      )}

      {/* Payments List */}
      {unpaidPayments.length === 0 ? (
        <div className="text-center py-6">
          <Check className="h-7 w-7 mx-auto text-income mb-2" />
          <p className="text-sm text-muted-foreground">
            All payments completed for this month!
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {unpaidPayments.map((item) => (
            <div
              key={item.id}
              className={cn(
                "flex items-center justify-between gap-2 p-3 rounded-xl border border-border bg-secondary/40 transition-colors hover:bg-secondary/70",
                item.status === "overdue" && "border-destructive/30 bg-destructive/10 hover:bg-destructive/15",
                item.status === "due_today" && "border-warning/30 bg-warning/10 hover:bg-warning/15"
              )}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                    item.status === "overdue"
                      ? "bg-destructive/15 text-destructive"
                      : item.status === "due_today"
                        ? "bg-warning/15 text-warning"
                        : "bg-primary/15 text-primary"
                  )}
                >
                  {item.status === "overdue" ? (
                    <AlertCircle className="h-4 w-4" />
                  ) : item.status === "due_today" ? (
                    <Clock className="h-4 w-4" />
                  ) : (
                    <ReceiptIndianRupee className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{item.name}</p>
                  {item.dueDay && (
                    <p className="text-xs text-muted-foreground">
                      Due {item.dueDay}
                      {item.dueDay === 1 || item.dueDay === 21 || item.dueDay === 31
                        ? "st"
                        : item.dueDay === 2 || item.dueDay === 22
                          ? "nd"
                          : item.dueDay === 3 || item.dueDay === 23
                            ? "rd"
                            : "th"}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={cn(
                    "font-semibold text-sm privacy-blur tabular-nums",
                    item.status === "overdue" && "text-destructive"
                  )}
                >
                  {formatAmount(item.amount)}
                </span>
                <Button
                  size="sm"
                  variant={item.status === "overdue" ? "destructive" : "secondary"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setPayingItem(item)}
                >
                  Pay
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      {embedded ? (
        content
      ) : (
        <div className="card-modern rounded-2xl overflow-hidden">
          {/* Header */}
          <div className="p-5 pb-3 border-b border-border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" />
                <h3 className="text-base font-semibold">Monthly Budget</h3>
                {summary && summary.payments.overdue > 0 && (
                  <Badge variant="destructive" className="text-xs py-0 h-5">
                    {summary.payments.overdue} overdue
                  </Badge>
                )}
              </div>
              <Link href="/budgets">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:text-foreground -mr-2"
                >
                  View all
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </Link>
            </div>
          </div>
          {content}
        </div>
      )}

      {/* Payment Dialog */}
      <BudgetPaymentDialog
        item={payingItem}
        open={!!payingItem}
        onOpenChange={(open) => !open && setPayingItem(null)}
        onSubmit={handlePayItem}
        isLoading={payItem.isPending}
      />
    </>
  );
}

