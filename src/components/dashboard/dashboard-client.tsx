"use client";

import { useState, useMemo, useRef } from "react";
import Link from "next/link";
import {
  startOfMonth,
  endOfMonth,
  getDaysInMonth,
  isSameMonth,
  format,
} from "date-fns";
import {
  Plus,
  ChevronRight,
  Settings2,
  AlertCircle,
  AlertTriangle,
  ReceiptIndianRupee,
  FileText,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { Header } from "@/components/layout/header";
import { BudgetProgress } from "@/components/finance/budget-progress";
import { TransactionCard } from "@/components/finance/transaction-card";
import { EditTransactionDialog } from "@/components/finance/edit-transaction-dialog";
import { MonthPicker } from "@/components/finance/month-picker";
import { SpendingBreakdown } from "@/components/finance/spending-breakdown";
import { BudgetWidget } from "@/components/dashboard/budget-widget";
import { CategoryLimitsWidget } from "@/components/dashboard/category-limits-widget";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useSummary } from "@/hooks/use-transactions";
import { useSpendingBreakdown } from "@/hooks/use-spending-breakdown";
import { useBudget } from "@/hooks/use-budgets";
import { useAuth } from "@/hooks/use-auth";
import { useReportDashboardReady } from "@/components/splash-screen";
import { useAnimatedNumber } from "@/hooks/use-animated-number";
import { mapToTransactionWithRelations } from "@/lib/transaction-mappers";
import { cn, formatCurrency } from "@/lib/utils";
import type { TransactionWithRelations } from "@/types";

type InsightTab = "allocation" | "limits" | "spending";

export function DashboardClient() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [monthDirection, setMonthDirection] = useState<"next" | "prev" | null>(
    null
  );
  const [activeInsightTab, setActiveInsightTab] =
    useState<InsightTab>("allocation");
  const prevDateRef = useRef(currentDate);
  const insightsRef = useRef<HTMLDivElement>(null);
  const [editingTransaction, setEditingTransaction] =
    useState<TransactionWithRelations | null>(null);

  const startDate = startOfMonth(currentDate);
  const endDate = endOfMonth(currentDate);
  const selectedMonth = currentDate.getMonth() + 1;
  const selectedYear = currentDate.getFullYear();

  const handleMonthChange = (nextDate: Date) => {
    setMonthDirection(
      nextDate.getTime() >= prevDateRef.current.getTime() ? "next" : "prev"
    );
    prevDateRef.current = nextDate;
    setCurrentDate(nextDate);
  };

  const { isLoading: isLoadingAuth } = useAuth();

  const { data: summary, isLoading } = useSummary({
    startDate,
    endDate,
  });

  const { data: spendingBreakdown, isLoading: isLoadingBreakdown } =
    useSpendingBreakdown({
      startDate,
      endDate,
    });

  const { data: budgetData, isLoading: isLoadingBudget } = useBudget({
    month: selectedMonth,
    year: selectedYear,
  });

  // Gate initial splash dismissal on dashboard data fetches settling (success or error)
  useReportDashboardReady(
    !isLoadingAuth && !isLoading && !isLoadingBreakdown && !isLoadingBudget
  );

  const renderMomBadge = (
    delta: number | null | undefined,
    positiveWhenUp: boolean
  ) => {
    if (delta === null || delta === undefined) return null;
    const isUp = delta >= 0;
    const isGood = positiveWhenUp ? isUp : !isUp;
    const arrow = isUp ? "↑" : "↓";
    return (
      <span
        className={cn(
          "text-[11px] font-medium px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 tabular-nums",
          isGood
            ? "bg-income/15 text-income"
            : "bg-destructive/15 text-destructive"
        )}
      >
        {arrow} {Math.abs(delta)}%
      </span>
    );
  };

  // Cash flow ratio (keep raw % to detect overspending)
  const rawSpentPercentage = useMemo(() => {
    if (!summary?.totalIncome || summary.totalIncome === 0) return 0;
    return (summary.totalExpense / summary.totalIncome) * 100;
  }, [summary]);
  const spentPercentage = Math.min(rawSpentPercentage, 100);
  const isOverIncome = rawSpentPercentage > 100;
  const remainingPct = isOverIncome
    ? 0
    : Math.max(0, Math.round(100 - spentPercentage));

  const animatedIncome = useAnimatedNumber(summary?.totalIncome || 0);
  const animatedExpense = useAnimatedNumber(summary?.totalExpense || 0);
  const animatedBalance = useAnimatedNumber(summary?.balance || 0);

  const monthKey = format(currentDate, "yyyy-MM");
  const monthAnimClass =
    monthDirection === "next"
      ? "animate-month-next"
      : monthDirection === "prev"
        ? "animate-month-prev"
        : "";

  const isViewingCurrentMonth = isSameMonth(currentDate, new Date());
  const daysLeftInMonth = isViewingCurrentMonth
    ? Math.max(0, getDaysInMonth(currentDate) - new Date().getDate())
    : null;

  const dailyPace =
    daysLeftInMonth !== null &&
    daysLeftInMonth > 0 &&
    (summary?.balance || 0) > 0
      ? (summary?.balance || 0) / daysLeftInMonth
      : null;

  const needsPct = summary?.budgetPercentages?.needs ?? 50;
  const wantsPct = summary?.budgetPercentages?.wants ?? 30;
  const savingsPct = summary?.budgetPercentages?.savings ?? 20;

  // Actionable alerts derived from synced month budget data
  const overdueBillsCount = budgetData?.summary?.payments?.overdue ?? 0;
  const dueTodayBillsCount = useMemo(() => {
    const payments = budgetData?.data?.payments || [];
    return payments.filter((item) => item.status === "due_today").length;
  }, [budgetData]);
  const overBudgetCount = useMemo(() => {
    const limits = budgetData?.data?.limits || [];
    return limits.filter(
      (item) => item.actualSpent > parseFloat(String(item.amount))
    ).length;
  }, [budgetData]);

  const hasAlerts =
    overdueBillsCount > 0 || dueTodayBillsCount > 0 || overBudgetCount > 0;

  const handleJumpToLimits = () => {
    setActiveInsightTab("limits");
    insightsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-h-screen bg-background">
      <Header variant="greeting" />

      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        {/* Top Row: Month Picker */}
        <div className="flex items-center justify-center lg:justify-between gap-3 animate-card-enter">
          <MonthPicker value={currentDate} onChange={handleMonthChange} />
          <div className="hidden lg:flex items-center gap-2">
            <Link href="/reports">
              <Button variant="outline" size="sm" className="h-9 gap-1.5">
                <FileText className="h-3.5 w-3.5" />
                Reports
              </Button>
            </Link>
            <Link href="/transactions/new">
              <Button size="sm" className="h-9 gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                Add Transaction
              </Button>
            </Link>
          </div>
        </div>

        {/* Command Balance Bento Grid
            Mobile order: Hero → Alerts → Tabbed Insights → Upcoming Bills → Recent Transactions
            Desktop grid: Left (Hero, Insights, Recent) | Right (Alerts, Upcoming Bills, Quick Actions) */}
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-12 lg:items-start">
          {/* LEFT COLUMN */}
          <div className="contents lg:flex lg:flex-col lg:gap-5 lg:col-span-7 xl:col-span-8">
            {/* 1. Command Balance Hero Card */}
            <section
              key={`hero-${monthKey}`}
              className={cn(
                "order-1 lg:order-none animate-card-enter",
                monthAnimClass
              )}
              style={{ animationDelay: "50ms" }}
            >
              {isLoading ? (
                <Skeleton className="h-52 rounded-2xl" />
              ) : (
                <div className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-5">
                  {/* Label + Status Chips */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Monthly Balance
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(summary?.totalIncome || 0) > 0 && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-secondary border border-border text-accent-foreground tabular-nums">
                          Save {summary?.savingsRate ?? 0}%
                        </span>
                      )}
                      {daysLeftInMonth !== null && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-secondary border border-border text-muted-foreground tabular-nums">
                          {daysLeftInMonth === 0
                            ? "Last day"
                            : `${daysLeftInMonth}d left`}
                        </span>
                      )}
                      {dailyPace !== null && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary/15 text-primary tabular-nums privacy-blur">
                          {formatCurrency(dailyPace, { alwaysDecimals: false })}/day
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Hero Balance Figure */}
                  <div className="flex items-baseline justify-between gap-3 flex-wrap">
                    <p
                      className={cn(
                        "font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums privacy-blur",
                        (summary?.balance || 0) >= 0
                          ? "text-primary"
                          : "text-destructive"
                      )}
                    >
                      {formatCurrency(animatedBalance)}
                    </p>
                    {(summary?.totalIncome || 0) > 0 && (
                      <span
                        className={cn(
                          "text-xs font-semibold tabular-nums",
                          isOverIncome ? "text-destructive" : "text-muted-foreground"
                        )}
                      >
                        {isOverIncome
                          ? `${Math.round(rawSpentPercentage)}% spent`
                          : `${remainingPct}% remaining`}
                      </span>
                    )}
                  </div>

                  {/* Slim Segmented Cash-Flow Bar */}
                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-secondary overflow-hidden flex">
                      {(summary?.totalIncome || 0) > 0 && (
                        <>
                          <div
                            className={cn(
                              "h-full animate-bar-grow",
                              isOverIncome ? "bg-destructive" : "bg-expense"
                            )}
                            style={{ width: `${spentPercentage}%` }}
                          />
                          {!isOverIncome && (
                            <div
                              className="h-full bg-income/70 animate-bar-grow"
                              style={{ width: `${100 - spentPercentage}%` }}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Compact Income / Spent Hairline Split */}
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <ArrowUpRight className="h-3.5 w-3.5 text-income shrink-0" />
                        <span className="text-xs text-muted-foreground font-medium">
                          Income
                        </span>
                        {renderMomBadge(summary?.momChanges?.income, true)}
                      </div>
                      <p className="font-display text-lg sm:text-xl font-bold text-foreground tabular-nums truncate privacy-blur">
                        {formatCurrency(animatedIncome)}
                      </p>
                    </div>

                    <div className="space-y-1 min-w-0 pl-4 border-l border-border">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <ArrowDownRight className="h-3.5 w-3.5 text-destructive shrink-0" />
                        <span className="text-xs text-muted-foreground font-medium">
                          Spent
                        </span>
                        {renderMomBadge(summary?.momChanges?.expense, false)}
                      </div>
                      <p className="font-display text-lg sm:text-xl font-bold text-foreground tabular-nums truncate privacy-blur">
                        {formatCurrency(animatedExpense)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 2. Unified Tabbed Insight Card (50/30/20 | Limits | Spending) */}
            <section
              ref={insightsRef}
              className="order-3 lg:order-none scroll-mt-24 animate-card-enter"
              style={{ animationDelay: "120ms" }}
            >
              <Tabs
                value={activeInsightTab}
                onValueChange={(v) => setActiveInsightTab(v as InsightTab)}
                className="rounded-2xl bg-card border border-border overflow-hidden gap-0"
              >
                <div className="p-3 sm:p-4 border-b border-border flex items-center justify-between gap-2 flex-wrap">
                  <TabsList className="w-full sm:w-auto h-9 bg-secondary border border-border p-0.5 rounded-full">
                    <TabsTrigger
                      value="allocation"
                      className="rounded-full px-3.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground dark:data-[state=active]:border-transparent"
                    >
                      50/30/20
                    </TabsTrigger>
                    <TabsTrigger
                      value="limits"
                      className="rounded-full px-3.5 text-xs font-semibold gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground dark:data-[state=active]:border-transparent"
                    >
                      Limits
                      {overBudgetCount > 0 && (
                        <span
                          className={cn(
                            "inline-flex items-center justify-center rounded-full px-1.5 h-4 text-[10px] font-bold tabular-nums",
                            activeInsightTab === "limits"
                              ? "bg-white/20 text-white"
                              : "bg-destructive/15 text-destructive"
                          )}
                        >
                          {overBudgetCount}
                        </span>
                      )}
                    </TabsTrigger>
                    <TabsTrigger
                      value="spending"
                      className="rounded-full px-3.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground dark:data-[state=active]:border-transparent"
                    >
                      Spending
                    </TabsTrigger>
                  </TabsList>

                  {activeInsightTab === "allocation" && (
                    <Link
                      href="/settings/budget-goals"
                      className="hidden sm:inline-flex"
                    >
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-foreground h-7 px-2 text-xs"
                      >
                        <Settings2 className="h-3.5 w-3.5 mr-1" />
                        Customize
                      </Button>
                    </Link>
                  )}
                </div>

                <TabsContent value="allocation" className="p-4 sm:p-5 space-y-4">
                  {isLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-14 rounded-xl" />
                      ))}
                    </div>
                  ) : (
                    <>
                      <BudgetProgress
                        type="needs"
                        label={`Needs (${needsPct}%)`}
                        current={summary?.needs.current || 0}
                        goal={summary?.needs.goal || 0}
                      />
                      <BudgetProgress
                        type="wants"
                        label={`Wants (${wantsPct}%)`}
                        current={summary?.wants.current || 0}
                        goal={summary?.wants.goal || 0}
                      />
                      <BudgetProgress
                        type="savings"
                        label={`Savings (${savingsPct}%)`}
                        current={
                          (summary?.savings.current || 0) +
                          (summary?.investments?.current || 0)
                        }
                        goal={
                          (summary?.savings.goal || 0) +
                          (summary?.investments?.goal || 0)
                        }
                      />
                      <div className="sm:hidden pt-1 flex justify-end">
                        <Link href="/settings/budget-goals">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-muted-foreground hover:text-foreground h-7 px-2 text-xs"
                          >
                            <Settings2 className="h-3.5 w-3.5 mr-1" />
                            Customize goals
                          </Button>
                        </Link>
                      </div>
                    </>
                  )}
                </TabsContent>

                <TabsContent value="limits" className="p-4 sm:p-5">
                  <CategoryLimitsWidget
                    month={selectedMonth}
                    year={selectedYear}
                    embedded
                  />
                </TabsContent>

                <TabsContent value="spending" className="p-4 sm:p-5">
                  <SpendingBreakdown
                    categories={spendingBreakdown?.categories || []}
                    totalSpending={spendingBreakdown?.totalSpending || 0}
                    isLoading={isLoadingBreakdown}
                    detailHref={`/spending?month=${selectedMonth}&year=${selectedYear}`}
                    embedded
                  />
                </TabsContent>
              </Tabs>
            </section>

            {/* 3. Recent Transactions */}
            <section
              className="order-5 lg:order-none space-y-3 animate-card-enter"
              style={{ animationDelay: "200ms" }}
            >
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Recent Transactions
                </h3>
                <Link href="/transactions">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-foreground h-7 text-xs"
                  >
                    See All
                    <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                  </Button>
                </Link>
              </div>

              {isLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-16 rounded-xl" />
                  ))}
                </div>
              ) : !summary?.recentTransactions.length ? (
                <div className="rounded-2xl border border-dashed border-border bg-card">
                  <div className="py-8 text-center">
                    <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center mx-auto mb-3">
                      <Plus className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <p className="text-sm text-muted-foreground mb-3">
                      No transactions this month
                    </p>
                    <Link href="/transactions/new">
                      <Button size="sm" className="h-8 px-4 text-xs font-medium">
                        <Plus className="h-3.5 w-3.5 mr-1.5" />
                        Add Transaction
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {summary.recentTransactions.map((transaction, index) => {
                    const mapped = mapToTransactionWithRelations(transaction);
                    return (
                      <TransactionCard
                        key={transaction.id}
                        className="animate-card-enter"
                        style={{ animationDelay: `${220 + index * 40}ms` }}
                        transaction={mapped}
                        onClick={() => setEditingTransaction(mapped)}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN */}
          <div className="contents lg:flex lg:flex-col lg:gap-5 lg:col-span-5 xl:col-span-4">
            {/* Conditional Needs Attention Alert Card (hidden when everything is healthy) */}
            {hasAlerts && (
              <section
                className="order-2 lg:order-none animate-card-enter"
                style={{ animationDelay: "80ms" }}
              >
                <div className="rounded-2xl border border-destructive/30 bg-card p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-destructive">
                      Needs Attention
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {overdueBillsCount > 0 && (
                      <Link
                        href="/budgets"
                        className="flex items-center justify-between text-sm rounded-lg px-2.5 py-2 bg-destructive/10 hover:bg-destructive/15 transition-colors"
                      >
                        <span className="text-foreground font-medium">
                          {overdueBillsCount} bill
                          {overdueBillsCount !== 1 ? "s" : ""} overdue
                        </span>
                        <ChevronRight className="h-4 w-4 text-destructive shrink-0" />
                      </Link>
                    )}
                    {dueTodayBillsCount > 0 && (
                      <Link
                        href="/budgets"
                        className="flex items-center justify-between text-sm rounded-lg px-2.5 py-2 bg-warning/10 hover:bg-warning/15 transition-colors"
                      >
                        <span className="text-foreground font-medium">
                          {dueTodayBillsCount} bill
                          {dueTodayBillsCount !== 1 ? "s" : ""} due today
                        </span>
                        <ChevronRight className="h-4 w-4 text-warning shrink-0" />
                      </Link>
                    )}
                    {overBudgetCount > 0 && (
                      <button
                        type="button"
                        onClick={handleJumpToLimits}
                        className="w-full flex items-center justify-between text-sm rounded-lg px-2.5 py-2 bg-destructive/10 hover:bg-destructive/15 transition-colors text-left"
                      >
                        <span className="flex items-center gap-1.5 text-foreground font-medium">
                          <AlertTriangle className="h-3.5 w-3.5 text-destructive shrink-0" />
                          {overBudgetCount} limit
                          {overBudgetCount !== 1 ? "s" : ""} over budget
                        </span>
                        <ChevronRight className="h-4 w-4 text-destructive shrink-0" />
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Upcoming Bills Card (synced to selected month) */}
            <section
              className="order-4 lg:order-none animate-card-enter"
              style={{ animationDelay: "160ms" }}
            >
              <div className="rounded-2xl bg-card border border-border overflow-hidden">
                <div className="p-4 pb-3 border-b border-border flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ReceiptIndianRupee className="h-4 w-4 text-primary shrink-0" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground truncate">
                      Upcoming Bills
                    </h3>
                    {overdueBillsCount > 0 && (
                      <Badge variant="destructive" className="text-[10px] py-0 h-4 px-1.5">
                        {overdueBillsCount} overdue
                      </Badge>
                    )}
                  </div>
                  <Link href="/budgets">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-foreground h-7 px-2 text-xs -mr-1"
                    >
                      View all
                      <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                    </Button>
                  </Link>
                </div>
                <div className="p-4">
                  <BudgetWidget
                    month={selectedMonth}
                    year={selectedYear}
                    embedded
                  />
                </div>
              </div>
            </section>

            {/* Desktop Quick Actions */}
            <section
              className="hidden lg:block animate-card-enter"
              style={{ animationDelay: "220ms" }}
            >
              <div className="rounded-2xl bg-card border border-border p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1 pb-1">
                  Quick Actions
                </h3>
                <Link href="/transactions/new" className="block">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Plus className="h-4 w-4 text-primary" />
                      Log Expense or Income
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </Link>
                <Link href="/budgets" className="block">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <ReceiptIndianRupee className="h-4 w-4 text-primary" />
                      Manage Monthly Bills
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </Link>
                <Link href="/settings/budget-goals" className="block">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Settings2 className="h-4 w-4 text-muted-foreground" />
                      Customize 50/30/20 Goals
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </Link>
              </div>
            </section>
          </div>
        </div>

        {/* Bottom spacing for mobile navigation */}
        <div className="h-4" />
      </div>

      <EditTransactionDialog
        transaction={editingTransaction}
        open={!!editingTransaction}
        onOpenChange={(open) => !open && setEditingTransaction(null)}
      />
    </div>
  );
}
