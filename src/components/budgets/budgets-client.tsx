"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Plus,
  Target,
  ReceiptIndianRupee,
  Check,
  ChevronDown,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Header } from "@/components/layout/header";
import { BudgetItemCard } from "@/components/finance/budget-item-card";
import { BudgetItemForm } from "@/components/finance/budget-item-form";
import { BudgetPaymentDialog } from "@/components/finance/budget-payment-dialog";
import { MonthPicker } from "@/components/finance/month-picker";
import { cn, formatCurrency } from "@/lib/utils";
import {
  useBudget,
  useCreateBudgetItem,
  useUpdateBudgetItem,
  useDeleteBudgetItem,
  usePayBudgetItem,
  type BudgetItemWithRelations,
  type BudgetItemFormValues,
  type BudgetItemPaymentFormValues,
} from "@/hooks/use-budgets";

type BudgetTab = "all" | "payment" | "limit";

const PAYMENT_PRIORITY: Record<string, number> = {
  overdue: 0,
  due_today: 1,
  upcoming: 2,
  unpaid: 3,
  paid: 4,
};

export function BudgetsClient() {
  const searchParams = useSearchParams();
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingItem, setEditingItem] =
    useState<BudgetItemWithRelations | null>(null);
  const [deletingItem, setDeletingItem] =
    useState<BudgetItemWithRelations | null>(null);
  const [payingItem, setPayingItem] =
    useState<BudgetItemWithRelations | null>(null);
  const [showPaid, setShowPaid] = useState(false);
  const [activeTab, setActiveTab] = useState<BudgetTab>(() => {
    const raw = searchParams.get("filter");
    if (raw === "limit" || raw === "payment") return raw;
    return "all";
  });

  const month = selectedMonth.getMonth() + 1;
  const year = selectedMonth.getFullYear();

  // Fetch full month once — switching All / Bills / Limits pills is instant
  const { data: budgetData, isLoading } = useBudget({ month, year });

  const createItem = useCreateBudgetItem();
  const updateItem = useUpdateBudgetItem();
  const deleteItem = useDeleteBudgetItem();
  const payItem = usePayBudgetItem();

  const handleCreateItem = async (data: BudgetItemFormValues) => {
    try {
      await createItem.mutateAsync({ ...data, month, year });
      toast.success("Budget item created successfully");
      setIsAddDialogOpen(false);
    } catch {
      toast.error("Failed to create budget item");
    }
  };

  const handleUpdateItem = async (data: BudgetItemFormValues) => {
    if (!editingItem) return;
    try {
      await updateItem.mutateAsync({ id: editingItem.id, data });
      toast.success("Budget item updated successfully");
      setEditingItem(null);
    } catch {
      toast.error("Failed to update budget item");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    try {
      await deleteItem.mutateAsync(deletingItem.id);
      toast.success("Budget item deleted successfully");
      setDeletingItem(null);
    } catch {
      toast.error("Failed to delete budget item");
    }
  };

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

  const summary = budgetData?.summary;

  const { pendingPayments, paidPayments, sortedLimits, totalLimitsSpent, overBudgetCount } =
    useMemo(() => {
      const rawPayments = budgetData?.data?.payments || [];
      const pending = rawPayments
        .filter((i) => i.status !== "paid")
        .sort((a, b) => {
          const pa = PAYMENT_PRIORITY[a.status] ?? 3;
          const pb = PAYMENT_PRIORITY[b.status] ?? 3;
          if (pa !== pb) return pa - pb;
          return (a.dueDay ?? 32) - (b.dueDay ?? 32);
        });
      const paid = rawPayments.filter((i) => i.status === "paid");

      const rawLimits = budgetData?.data?.limits || [];
      let spentSum = 0;
      let overCount = 0;
      const limitsSorted = [...rawLimits].sort((a, b) => {
        const aAmt = parseFloat(String(a.amount));
        const bAmt = parseFloat(String(b.amount));
        const aPct = aAmt > 0 ? (a.actualSpent || 0) / aAmt : 0;
        const bPct = bAmt > 0 ? (b.actualSpent || 0) / bAmt : 0;
        return bPct - aPct; // Over-budget & highest utilization first
      });
      for (const l of rawLimits) {
        spentSum += l.actualSpent || 0;
        if ((l.actualSpent || 0) > parseFloat(String(l.amount))) overCount += 1;
      }

      return {
        pendingPayments: pending,
        paidPayments: paid,
        sortedLimits: limitsSorted,
        totalLimitsSpent: spentSum,
        overBudgetCount: overCount,
      };
    }, [budgetData]);

  const totalItems =
    pendingPayments.length + paidPayments.length + sortedLimits.length;
  const totalPaymentsAmount =
    (summary?.payments.paidAmount ?? 0) + (summary?.payments.unpaidAmount ?? 0);
  const billsPaidPct =
    totalPaymentsAmount > 0
      ? Math.min(
          ((summary?.payments.paidAmount ?? 0) / totalPaymentsAmount) * 100,
          100
        )
      : 0;
  const totalLimitsBudget = summary?.limits.total ?? 0;
  const limitsUsedPct =
    totalLimitsBudget > 0
      ? Math.min((totalLimitsSpent / totalLimitsBudget) * 100, 100)
      : 0;
  const overdueCount = summary?.payments.overdue ?? 0;

  const showPaymentsColumn =
    activeTab === "all" || activeTab === "payment";
  const showLimitsColumn =
    activeTab === "all" || activeTab === "limit";

  return (
    <div className="min-h-screen bg-background">
      <Header
        title="Budgets"
        action={
          <div className="hidden md:flex items-center gap-2">
            <Button size="sm" onClick={() => setIsAddDialogOpen(true)}>
              <Plus aria-hidden="true" className="h-4 w-4 mr-1.5" />
              Add Item
            </Button>
          </div>
        }
      />

      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        {/* Top Bar: Month Picker + Desktop Summary Trigger */}
        <div className="flex items-center justify-center lg:justify-between gap-3">
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
          <p className="hidden lg:block text-xs font-medium text-muted-foreground tabular-nums">
            {totalItems} item{totalItems !== 1 ? "s" : ""} planned
          </p>
        </div>

        {/* Single Compact Monthly Commitment Summary Card */}
        {isLoading ? (
          <Skeleton className="h-28 rounded-2xl" />
        ) : (
          summary &&
          totalItems > 0 && (
            <section className="rounded-2xl bg-card border border-border p-4 sm:p-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                {/* Bills Progress */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ReceiptIndianRupee className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Bills Paid
                      </span>
                      {overdueCount > 0 && (
                        <Badge
                          variant="destructive"
                          className="text-[10px] py-0 h-4 px-1.5 gap-0.5"
                        >
                          <AlertCircle className="h-2.5 w-2.5" />
                          {overdueCount} overdue
                        </Badge>
                      )}
                    </div>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {summary.payments.paid}/
                      {summary.payments.paid + summary.payments.unpaid} paid
                    </span>
                  </div>
                  <Progress
                    value={billsPaidPct}
                    className={cn(
                      "h-2",
                      overdueCount > 0 && "[&>div]:bg-destructive"
                    )}
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-foreground tabular-nums privacy-blur">
                      {formatCurrency(summary.payments.paidAmount, {
                        alwaysDecimals: false,
                      })}{" "}
                      <span className="text-muted-foreground font-normal">
                        /{" "}
                        {formatCurrency(totalPaymentsAmount, {
                          alwaysDecimals: false,
                        })}
                      </span>
                    </span>
                    <span className="font-mono text-muted-foreground tabular-nums privacy-blur">
                      {formatCurrency(summary.payments.unpaidAmount, {
                        alwaysDecimals: false,
                      })}{" "}
                      due
                    </span>
                  </div>
                </div>

                {/* Limits Progress */}
                <div className="space-y-2 pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-border md:pl-6">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Target className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Limits Used
                      </span>
                      {overBudgetCount > 0 && (
                        <Badge
                          variant="destructive"
                          className="text-[10px] py-0 h-4 px-1.5"
                        >
                          {overBudgetCount} over
                        </Badge>
                      )}
                    </div>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {sortedLimits.length} limit
                      {sortedLimits.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <Progress
                    value={limitsUsedPct}
                    className={cn(
                      "h-2",
                      overBudgetCount > 0 && "[&>div]:bg-destructive"
                    )}
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={cn(
                        "font-mono font-semibold tabular-nums privacy-blur",
                        totalLimitsSpent > totalLimitsBudget && totalLimitsBudget > 0
                          ? "text-destructive"
                          : "text-foreground"
                      )}
                    >
                      {formatCurrency(totalLimitsSpent, {
                        alwaysDecimals: false,
                      })}{" "}
                      <span className="text-muted-foreground font-normal">
                        /{" "}
                        {formatCurrency(totalLimitsBudget, {
                          alwaysDecimals: false,
                        })}
                      </span>
                    </span>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {totalLimitsBudget > 0
                        ? `${Math.round((totalLimitsSpent / totalLimitsBudget) * 100)}% used`
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )
        )}

        {/* Instant Client-Side Pill Tabs (mobile & quick focus) */}
        {!isLoading && totalItems > 0 && (
          <div
            role="group"
            aria-label="Filter budget items"
            className="flex items-center gap-1.5 lg:hidden"
          >
            {(
              [
                { value: "all", label: `All (${totalItems})` },
                {
                  value: "payment",
                  label: `Bills (${pendingPayments.length + paidPayments.length})`,
                },
                { value: "limit", label: `Limits (${sortedLimits.length})` },
              ] as Array<{ value: BudgetTab; label: string }>
            ).map((pill) => {
              const isActive = activeTab === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveTab(pill.value)}
                  className={cn(
                    "h-8 px-3.5 rounded-full text-xs font-semibold transition-colors border whitespace-nowrap tabular-nums",
                    isActive
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-secondary"
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Main Content */}
        {isLoading ? (
          <div className="lg:grid lg:grid-cols-12 lg:gap-6 space-y-5 lg:space-y-0">
            <Skeleton className="h-64 rounded-2xl lg:col-span-7" />
            <Skeleton className="h-64 rounded-2xl lg:col-span-5" />
          </div>
        ) : totalItems === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
            <Target className="h-10 w-10 mx-auto text-muted-foreground/60" />
            <h3 className="mt-4 text-base font-semibold">
              No budget items for this month
            </h3>
            <p className="mt-1 text-sm text-muted-foreground max-w-xs mx-auto">
              Add spending limits and recurring bills to stay ahead of your
              monthly plan.
            </p>
            <Button onClick={() => setIsAddDialogOpen(true)} className="mt-5">
              <Plus className="h-4 w-4 mr-1.5" />
              Add Budget Item
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-5 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
            {/* PAYMENTS COLUMN */}
            <section
              className={cn(
                "space-y-3 lg:col-span-7",
                !showPaymentsColumn && "hidden lg:block"
              )}
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <ReceiptIndianRupee className="h-4 w-4 text-primary" />
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Payments &amp; Bills
                  </h2>
                  <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-secondary text-muted-foreground tabular-nums">
                    {pendingPayments.length} due
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="hidden lg:inline-flex h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => setIsAddDialogOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add
                </Button>
              </div>

              {pendingPayments.length === 0 ? (
                <div className="rounded-2xl bg-card border border-border p-6 text-center">
                  <Check className="h-7 w-7 mx-auto text-income mb-2" />
                  <p className="text-sm font-medium">
                    All bills paid for this month
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {paidPayments.length > 0
                      ? `${paidPayments.length} completed below`
                      : "Add a recurring bill to track due dates"}
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-card border border-border overflow-hidden divide-y divide-border animate-list-stagger">
                  {pendingPayments.map((item) => (
                    <BudgetItemCard
                      key={item.id}
                      item={item}
                      variant="compact"
                      onEdit={() => setEditingItem(item)}
                      onDelete={() => setDeletingItem(item)}
                      onMarkAsPaid={() => setPayingItem(item)}
                    />
                  ))}
                </div>
              )}

              {/* Collapsible Paid Section */}
              {paidPayments.length > 0 && (
                <div className="rounded-2xl bg-card border border-border overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={showPaid}
                    onClick={() => setShowPaid((prev) => !prev)}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/40 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-income" />
                      Paid ({paidPayments.length})
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono tabular-nums privacy-blur">
                        {formatCurrency(summary?.payments.paidAmount ?? 0, {
                          alwaysDecimals: false,
                        })}
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 transition-transform duration-200",
                          showPaid && "rotate-180"
                        )}
                      />
                    </span>
                  </button>
                  <div
                    className="accordion-grid"
                    data-open={showPaid}
                    aria-hidden={!showPaid}
                    inert={!showPaid}
                  >
                    <div className="accordion-inner border-t border-border divide-y divide-border">
                      {paidPayments.map((item) => (
                        <BudgetItemCard
                          key={item.id}
                          item={item}
                          variant="compact"
                          onEdit={() => setEditingItem(item)}
                          onDelete={() => setDeletingItem(item)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* SPENDING LIMITS COLUMN */}
            <section
              className={cn(
                "space-y-3 lg:col-span-5",
                !showLimitsColumn && "hidden lg:block"
              )}
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-primary" />
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Spending Limits
                  </h2>
                  <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-secondary text-muted-foreground tabular-nums">
                    {sortedLimits.length}
                  </span>
                </div>
              </div>

              {sortedLimits.length === 0 ? (
                <div className="rounded-2xl bg-card border border-dashed border-border p-6 text-center">
                  <Target className="h-7 w-7 mx-auto text-muted-foreground/50 mb-2" />
                  <p className="text-sm text-muted-foreground">
                    No category spending limits yet
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() => setIsAddDialogOpen(true)}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add Limit
                  </Button>
                </div>
              ) : (
                <div className="rounded-2xl bg-card border border-border overflow-hidden divide-y divide-border animate-list-stagger">
                  {sortedLimits.map((item) => (
                    <BudgetItemCard
                      key={item.id}
                      item={item}
                      variant="compact"
                      onEdit={() => setEditingItem(item)}
                      onDelete={() => setDeletingItem(item)}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Mobile Floating Action Button (D08 Signal Blue) */}
        <Button
          size="lg"
          aria-label="Add budget item"
          onClick={() => setIsAddDialogOpen(true)}
          className="md:hidden fixed right-4 bottom-24 h-14 w-14 rounded-full fab-modern z-30"
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>

      {/* Add Item Dialog */}
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="sm:max-w-106.25">
          <DialogHeader>
            <DialogTitle>Add Budget Item</DialogTitle>
          </DialogHeader>
          <BudgetItemForm
            onSubmit={handleCreateItem}
            onCancel={() => setIsAddDialogOpen(false)}
            isLoading={createItem.isPending}
            submitLabel="Create Item"
          />
        </DialogContent>
      </Dialog>

      {/* Edit Item Dialog */}
      <Dialog
        open={!!editingItem}
        onOpenChange={(open) => !open && setEditingItem(null)}
      >
        <DialogContent className="sm:max-w-106.25">
          <DialogHeader>
            <DialogTitle>Edit Budget Item</DialogTitle>
          </DialogHeader>
          {editingItem && (
            <BudgetItemForm
              defaultValues={{
                itemType: editingItem.itemType,
                categoryId: editingItem.categoryId,
                name: editingItem.name,
                amount: parseFloat(String(editingItem.amount)),
                dueDay: editingItem.dueDay,
                isRecurring: editingItem.isRecurring ?? false,
                accountId: editingItem.accountId,
                notes: editingItem.notes,
              }}
              onSubmit={handleUpdateItem}
              onCancel={() => setEditingItem(null)}
              isLoading={updateItem.isPending}
              submitLabel="Save Changes"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* In-App Delete Confirmation Dialog (replaces native confirm()) */}
      <Dialog
        open={!!deletingItem}
        onOpenChange={(open) => !open && setDeletingItem(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete budget item?</DialogTitle>
            <DialogDescription>
              This will remove{" "}
              <span className="font-medium text-foreground">
                {deletingItem?.name}
              </span>{" "}
              from this month&apos;s budget.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingItem(null)}
              disabled={deleteItem.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleteItem.isPending}
            >
              {deleteItem.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payment Dialog */}
      <BudgetPaymentDialog
        item={payingItem}
        open={!!payingItem}
        onOpenChange={(open) => !open && setPayingItem(null)}
        onSubmit={handlePayItem}
        isLoading={payItem.isPending}
        month={month}
        year={year}
      />
    </div>
  );
}
