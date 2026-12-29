"use client";

import Link from "next/link";
import { Camera, TrendingUp, TrendingDown, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cn, formatCurrency } from "@/lib/utils";
import { Header } from "@/components/layout/header";
import { NetWorthChart } from "@/components/finance/networth-chart";
import { NetWorthBreakdown } from "@/components/finance/networth-breakdown";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useNetWorth,
  useNetWorthHistory,
  useCreateSnapshot,
} from "@/hooks/use-networth";

export default function NetWorthPage() {
  const { data: netWorth, isLoading: isLoadingNetWorth } = useNetWorth();
  const { data: history, isLoading: isLoadingHistory } = useNetWorthHistory(12);
  const createSnapshot = useCreateSnapshot();

  const handleCreateSnapshot = async () => {
    try {
      await createSnapshot.mutateAsync();
      toast.success("Snapshot created successfully");
    } catch {
      toast.error("Failed to create snapshot");
    }
  };

  const isLoading = isLoadingNetWorth || isLoadingHistory;
  const totalAssets = netWorth?.totalAssets || 0;
  const totalLiabilities = netWorth?.totalLiabilities || 0;
  const denom = totalAssets + totalLiabilities;
  const assetsRatio = denom > 0 ? Math.min((totalAssets / denom) * 100, 100) : 0;

  return (
    <div className="min-h-screen bg-background">
      <Header
        title="Net Worth"
        action={
          <div className="hidden md:flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCreateSnapshot}
              disabled={createSnapshot.isPending}
            >
              {createSnapshot.isPending ? (
                <RefreshCw className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Camera className="h-4 w-4 mr-1.5" />
              )}
              Save Snapshot
            </Button>
          </div>
        }
      />

      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        {/* Flat D08 Net Worth Hero */}
        {isLoading ? (
          <Skeleton className="h-48 rounded-2xl" />
        ) : (
          <section className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Total Net Worth
                </p>
                <p
                  className={cn(
                    "font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums privacy-blur",
                    (netWorth?.netWorth || 0) >= 0
                      ? "text-primary"
                      : "text-destructive"
                  )}
                >
                  {formatCurrency(netWorth?.netWorth || 0)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/assets">
                  <Button variant="secondary" size="sm" className="h-8 gap-1.5 text-xs">
                    <TrendingUp className="h-3.5 w-3.5 text-income" />
                    Assets
                  </Button>
                </Link>
                <Link href="/liabilities">
                  <Button variant="secondary" size="sm" className="h-8 gap-1.5 text-xs">
                    <TrendingDown className="h-3.5 w-3.5 text-destructive" />
                    Liabilities
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  className="md:hidden h-8 gap-1.5 text-xs"
                  onClick={handleCreateSnapshot}
                  disabled={createSnapshot.isPending}
                >
                  {createSnapshot.isPending ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  Snapshot
                </Button>
              </div>
            </div>

            {/* Assets vs Liabilities Proportion Bar */}
            {denom > 0 && (
              <div className="h-2 w-full rounded-full bg-secondary overflow-hidden flex">
                <div
                  className="h-full bg-income/75 animate-bar-grow"
                  style={{ width: `${assetsRatio}%` }}
                />
                <div
                  className="h-full bg-expense/80 animate-bar-grow"
                  style={{ width: `${100 - assetsRatio}%` }}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
              <div className="space-y-0.5 min-w-0">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <TrendingUp className="h-3.5 w-3.5 text-income shrink-0" />
                  Assets
                </span>
                <p className="font-mono text-base sm:text-lg font-bold text-foreground tabular-nums truncate privacy-blur">
                  {formatCurrency(totalAssets)}
                </p>
              </div>
              <div className="space-y-0.5 min-w-0 pl-4 border-l border-border">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <TrendingDown className="h-3.5 w-3.5 text-destructive shrink-0" />
                  Liabilities
                </span>
                <p className="font-mono text-base sm:text-lg font-bold text-foreground tabular-nums truncate privacy-blur">
                  {formatCurrency(totalLiabilities)}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Quick Stats Hairline Strip */}
        {!isLoading && netWorth && (
          <section className="rounded-2xl bg-card border border-border overflow-hidden">
            <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 divide-border">
              <div className="p-4">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Bank &amp; Cash
                </p>
                <p className="font-mono text-base font-bold text-foreground mt-1 privacy-blur tabular-nums truncate">
                  {formatCurrency(
                    (netWorth.breakdown?.bankAccounts || 0) +
                      (netWorth.breakdown?.cash || 0),
                    { alwaysDecimals: false }
                  )}
                </p>
              </div>
              <div className="p-4 border-l border-border">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Investments
                </p>
                <p className="font-mono text-base font-bold text-primary mt-1 privacy-blur tabular-nums truncate">
                  {formatCurrency(netWorth.breakdown?.investments || 0, {
                    alwaysDecimals: false,
                  })}
                </p>
              </div>
              <div className="p-4 md:border-l border-border">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Fixed Deposits
                </p>
                <p className="font-mono text-base font-bold text-foreground mt-1 privacy-blur tabular-nums truncate">
                  {formatCurrency(netWorth.breakdown?.fixedDeposits || 0, {
                    alwaysDecimals: false,
                  })}
                </p>
              </div>
              <div className="p-4 border-l border-border">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Retirement
                </p>
                <p className="font-mono text-base font-bold text-foreground mt-1 privacy-blur tabular-nums truncate">
                  {formatCurrency(netWorth.breakdown?.retirement || 0, {
                    alwaysDecimals: false,
                  })}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* 2-Column Desktop Trend + Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <NetWorthChart data={history || []} isLoading={isLoadingHistory} />
          </div>
          <div className="lg:col-span-5">
            <NetWorthBreakdown
              data={netWorth || null}
              isLoading={isLoadingNetWorth}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
