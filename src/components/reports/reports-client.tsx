"use client";

import { useState } from "react";
import { format, startOfMonth } from "date-fns";
import {
  Download,
  FileText,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { Header } from "@/components/layout/header";
import { MonthPicker } from "@/components/finance/month-picker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { cn, formatCurrency } from "@/lib/utils";
import { useReportData, useDownloadReport } from "@/hooks/use-reports";

function calculatePercentage(current: number, goal: number): number {
  if (goal === 0) return 0;
  return Math.min(100, Math.round((current / goal) * 100));
}

export function ReportsClient() {
  const [selectedDate, setSelectedDate] = useState<Date>(
    startOfMonth(new Date())
  );

  const month = selectedDate.getMonth() + 1;
  const year = selectedDate.getFullYear();

  const { summary, isLoading, isError } = useReportData({ month, year });
  const { downloadReport, isDownloading } = useDownloadReport();

  const hasData = summary && summary.totalIncome > 0;

  return (
    <div className="min-h-screen bg-background">
      <Header
        title="Reports"
        action={
          <div className="hidden md:flex items-center">
            <Button
              size="sm"
              onClick={() => downloadReport(month, year)}
              disabled={isDownloading || isLoading}
              className="gap-1.5"
            >
              {isDownloading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Download PDF
                </>
              )}
            </Button>
          </div>
        }
      />

      <main className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto pb-24">
        {/* Top Row: Month Picker + Mobile Download */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <MonthPicker
            value={selectedDate}
            onChange={setSelectedDate}
            monthsToShow={24}
            futureMonths={0}
          />
          <Button
            onClick={() => downloadReport(month, year)}
            disabled={isDownloading || isLoading}
            className="md:hidden w-full sm:w-auto gap-2"
          >
            {isDownloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Download PDF
              </>
            )}
          </Button>
        </div>

        {/* Report Preview */}
        {isLoading ? (
          <ReportSkeleton />
        ) : isError ? (
          <div className="rounded-2xl bg-card border border-destructive/30 p-8 text-center">
            <p className="text-destructive font-medium">
              Failed to load report data
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              Please try again later.
            </p>
          </div>
        ) : !hasData ? (
          <div className="rounded-2xl bg-card border border-dashed border-border p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-3">
              <FileText className="h-7 w-7 text-muted-foreground/60" />
            </div>
            <p className="text-sm font-medium">
              No financial data for {format(selectedDate, "MMMM yyyy")}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Add transactions to generate a monthly PDF report.
            </p>
          </div>
        ) : (
          <ReportPreview
            summary={summary}
            monthLabel={format(selectedDate, "MMMM yyyy")}
          />
        )}

        {/* Compact About Strip */}
        <div className="rounded-2xl bg-card border border-border p-4 flex items-start gap-3">
          <div className="p-2 bg-primary/15 rounded-lg shrink-0">
            <FileText className="h-4 w-4 text-primary" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-medium">About the Report</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Includes your monthly financial overview, 50/30/20 budget analysis,
              category spending breakdown, full transaction ledger, and key
              insights formatted for print or sharing.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function ReportPreview({
  summary,
  monthLabel,
}: {
  summary: NonNullable<ReturnType<typeof useReportData>["summary"]>;
  monthLabel: string;
}) {
  const budgetItems = [
    {
      label: "Needs",
      current: summary.needs.current,
      goal: summary.needs.goal,
      target: "50%",
      expense: true,
    },
    {
      label: "Wants",
      current: summary.wants.current,
      goal: summary.wants.goal,
      target: "30%",
      expense: true,
    },
    {
      label: "Savings",
      current: summary.savings.current,
      goal: summary.savings.goal,
      target: "10%",
      expense: false,
    },
    {
      label: "Investments",
      current: summary.investments.current,
      goal: summary.investments.goal,
      target: "10%",
      expense: false,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Flat D08 Hero Summary */}
      <section className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {monthLabel} Net Balance
            </p>
            <p
              className={cn(
                "font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums privacy-blur",
                summary.balance >= 0 ? "text-primary" : "text-destructive"
              )}
            >
              {formatCurrency(summary.balance)}
            </p>
          </div>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-secondary border border-border text-muted-foreground">
            Monthly Summary
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
          <div className="space-y-0.5 min-w-0">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ArrowUpRight className="h-3.5 w-3.5 text-income shrink-0" />
              Income
            </span>
            <p className="font-mono text-base sm:text-lg font-bold text-foreground tabular-nums truncate privacy-blur">
              {formatCurrency(summary.totalIncome)}
            </p>
          </div>
          <div className="space-y-0.5 min-w-0 pl-4 border-l border-border">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ArrowDownRight className="h-3.5 w-3.5 text-destructive shrink-0" />
              Expenses
            </span>
            <p className="font-mono text-base sm:text-lg font-bold text-foreground tabular-nums truncate privacy-blur">
              {formatCurrency(summary.totalExpense)}
            </p>
          </div>
        </div>
      </section>

      {/* 2-Column Desktop Analysis + Top Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-2xl bg-card border border-border p-5 space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Budget Analysis (50/30/20)
          </h2>
          <div className="space-y-4">
            {budgetItems.map((item) => {
              const percentage = calculatePercentage(item.current, item.goal);
              const showWarning =
                item.expense && item.current > item.goal && item.goal > 0;
              return (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{item.label}</span>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      Target {item.target} · {percentage}%
                    </span>
                  </div>
                  <Progress
                    value={percentage}
                    className={cn(
                      "h-2",
                      showWarning && "[&>div]:bg-destructive"
                    )}
                  />
                  <div className="flex justify-between text-xs text-muted-foreground font-mono tabular-nums privacy-blur">
                    <span className={cn(showWarning && "text-destructive")}>
                      {formatCurrency(item.current, { alwaysDecimals: false })}
                    </span>
                    <span>
                      / {formatCurrency(item.goal, { alwaysDecimals: false })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-card border border-border overflow-hidden">
          <div className="p-4 border-b border-border">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Top Spending Categories
            </h2>
          </div>
          {summary.spendingByCategory && summary.spendingByCategory.length > 0 ? (
            <div className="divide-y divide-border">
              {summary.spendingByCategory.slice(0, 6).map((category, index) => {
                const percentage =
                  summary.totalExpense > 0
                    ? ((category.amount / summary.totalExpense) * 100).toFixed(1)
                    : "0";
                return (
                  <div
                    key={index}
                    className="flex items-center justify-between px-4 py-3 text-sm gap-3"
                  >
                    <span className="truncate">{category.name}</span>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <span className="font-semibold privacy-blur">
                        {formatCurrency(category.amount, {
                          alwaysDecimals: false,
                        })}
                      </span>
                      <span className="text-xs text-muted-foreground ml-2">
                        {percentage}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="p-6 text-sm text-muted-foreground text-center">
              No spending categories recorded.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function ReportSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-44 rounded-2xl" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Skeleton className="h-64 rounded-2xl lg:col-span-7" />
        <Skeleton className="h-64 rounded-2xl lg:col-span-5" />
      </div>
    </div>
  );
}
