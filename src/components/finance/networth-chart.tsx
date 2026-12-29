"use client";

import { AreaChart } from "@tremor/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { NetWorthHistory } from "@/types";

interface NetWorthChartProps {
  data: NetWorthHistory[];
  isLoading?: boolean;
}

function formatCompactINR(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(0)}K`;
  return `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
}

export function NetWorthChart({ data, isLoading = false }: NetWorthChartProps) {
  const chartData = data.map((item) => ({
    date: new Date(item.date).toLocaleDateString("en-IN", {
      month: "short",
      year: "2-digit",
    }),
    "Net Worth": item.netWorth,
    Assets: item.totalAssets,
    Liabilities: item.totalLiabilities,
  }));

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">
            Net Worth Trend
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-64 rounded-lg" />
        </CardContent>
      </Card>
    );
  }

  if (data.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">
            Net Worth Trend
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-center text-muted-foreground py-8 text-sm">
            No historical data available. Create snapshots to track your net
            worth over time.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-medium">Net Worth Trend</CardTitle>
      </CardHeader>
      <CardContent className="px-3 sm:px-6">
        <AreaChart
          className="h-64 [&_text]:fill-foreground"
          data={chartData}
          index="date"
          categories={["Assets", "Net Worth", "Liabilities"]}
          colors={["emerald", "blue", "rose"]}
          valueFormatter={formatCompactINR}
          yAxisWidth={72}
          showLegend={false}
          showGridLines={true}
          showAnimation={true}
          curveType="monotone"
        />
        <div className="flex justify-center gap-5 mt-4 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-income" />
            <span className="text-xs text-muted-foreground">Assets</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-primary" />
            <span className="text-xs text-muted-foreground">Net Worth</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-destructive" />
            <span className="text-xs text-muted-foreground">Liabilities</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
