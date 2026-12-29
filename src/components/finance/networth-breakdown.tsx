"use client";

import { DonutChart } from "@tremor/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ENTITY_COLORS } from "@/lib/colors";
import { cn } from "@/lib/utils";
import type { NetWorthSummary } from "@/types";

interface NetWorthBreakdownProps {
  data: NetWorthSummary | null;
  isLoading?: boolean;
}

const ASSET_COLORS = ["emerald", "teal", "cyan", "blue", "indigo"];
const LIABILITY_COLORS = ["rose", "orange", "amber"];

const ASSET_COLORS_HEX: Record<string, string> = {
  "Bank Accounts": ENTITY_COLORS.emerald.hex,
  Cash: "#14b8a6",
  Investments: ENTITY_COLORS.cyan.hex,
  "Fixed Deposits": ENTITY_COLORS.blue.hex,
  Retirement: ENTITY_COLORS.indigo.hex,
};

const LIABILITY_COLORS_HEX: Record<string, string> = {
  "Credit Cards": ENTITY_COLORS.red.hex,
  "Home Loan": ENTITY_COLORS.orange.hex,
  "Personal Loan": ENTITY_COLORS.amber.hex,
  "Other Loans": "#eab308",
};

function formatCompactINR(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}K`;
  return `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
}

export function NetWorthBreakdown({
  data,
  isLoading = false,
}: NetWorthBreakdownProps) {
  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-64 rounded-lg" />
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-center text-muted-foreground py-8 text-sm">
            No data available
          </p>
        </CardContent>
      </Card>
    );
  }

  const hasAssets = data.assetsByType.length > 0;
  const hasLiabilities = data.liabilitiesByType.length > 0;
  const maxComparison = Math.max(data.totalAssets, data.totalLiabilities, 1);
  const assetsBarPct = Math.max(
    data.totalAssets > 0 ? 4 : 0,
    (data.totalAssets / maxComparison) * 100
  );
  const liabilitiesBarPct = Math.max(
    data.totalLiabilities > 0 ? 4 : 0,
    (data.totalLiabilities / maxComparison) * 100
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-medium">
          Net Worth Breakdown
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="assets">Assets</TabsTrigger>
            <TabsTrigger value="liabilities">Liabilities</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-4 space-y-5">
            {/* Semantic side-by-side comparison bars (no clipping, green vs soft coral) */}
            <div className="space-y-3.5 py-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">Assets</span>
                  <span className="font-mono font-bold text-income tabular-nums privacy-blur">
                    {formatCompactINR(data.totalAssets)}
                  </span>
                </div>
                <div className="h-7 w-full rounded-lg bg-secondary overflow-hidden">
                  <div
                    className="h-full rounded-lg bg-income/80 animate-bar-grow"
                    style={{ width: `${assetsBarPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    Liabilities
                  </span>
                  <span className="font-mono font-bold text-destructive tabular-nums privacy-blur">
                    {formatCompactINR(data.totalLiabilities)}
                  </span>
                </div>
                <div className="h-7 w-full rounded-lg bg-secondary overflow-hidden">
                  <div
                    className="h-full rounded-lg bg-destructive/80 animate-bar-grow"
                    style={{ width: `${liabilitiesBarPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Compact Hairline KPI Row — zero overflow, signed compact INR */}
            <div className="grid grid-cols-3 rounded-xl border border-border bg-background/40 divide-x divide-border text-center">
              <div className="p-2.5 sm:p-3 min-w-0">
                <p className="text-[11px] text-muted-foreground truncate">
                  Assets
                </p>
                <p className="font-mono text-sm sm:text-base font-bold text-income mt-0.5 privacy-blur tabular-nums truncate">
                  {formatCompactINR(data.totalAssets)}
                </p>
              </div>
              <div className="p-2.5 sm:p-3 min-w-0">
                <p className="text-[11px] text-muted-foreground truncate">
                  Liabilities
                </p>
                <p className="font-mono text-sm sm:text-base font-bold text-destructive mt-0.5 privacy-blur tabular-nums truncate">
                  {formatCompactINR(data.totalLiabilities)}
                </p>
              </div>
              <div className="p-2.5 sm:p-3 min-w-0">
                <p className="text-[11px] text-muted-foreground truncate">
                  Net Worth
                </p>
                <p
                  className={cn(
                    "font-mono text-sm sm:text-base font-bold mt-0.5 privacy-blur tabular-nums truncate",
                    data.netWorth >= 0 ? "text-primary" : "text-destructive"
                  )}
                >
                  {formatCompactINR(data.netWorth)}
                </p>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="assets" className="mt-4">
            {hasAssets ? (
              <div>
                <div className="flex justify-center">
                  <DonutChart
                    className="h-44 w-44 [&_text]:fill-foreground privacy-blur-chart"
                    data={data.assetsByType}
                    category="value"
                    index="type"
                    colors={ASSET_COLORS.slice(0, data.assetsByType.length)}
                    valueFormatter={formatCompactINR}
                    showLabel={true}
                    label={formatCompactINR(data.totalAssets)}
                    showAnimation={true}
                  />
                </div>
                <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 mt-4">
                  {data.assetsByType.map((item) => {
                    const percentage =
                      data.totalAssets > 0
                        ? ((item.value / data.totalAssets) * 100).toFixed(0)
                        : "0";
                    return (
                      <div key={item.type} className="flex items-center gap-1.5">
                        <div
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              ASSET_COLORS_HEX[item.type] ||
                              ENTITY_COLORS.gray.hex,
                          }}
                        />
                        <span className="text-xs text-muted-foreground">
                          {item.type} ({percentage}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8 text-sm">
                No assets recorded
              </p>
            )}
          </TabsContent>

          <TabsContent value="liabilities" className="mt-4">
            {hasLiabilities ? (
              <div>
                <div className="flex justify-center">
                  <DonutChart
                    className="h-44 w-44 [&_text]:fill-foreground privacy-blur-chart"
                    data={data.liabilitiesByType}
                    category="value"
                    index="type"
                    colors={LIABILITY_COLORS.slice(
                      0,
                      data.liabilitiesByType.length
                    )}
                    valueFormatter={formatCompactINR}
                    showLabel={true}
                    label={formatCompactINR(data.totalLiabilities)}
                    showAnimation={true}
                  />
                </div>
                <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 mt-4">
                  {data.liabilitiesByType.map((item) => {
                    const percentage =
                      data.totalLiabilities > 0
                        ? ((item.value / data.totalLiabilities) * 100).toFixed(
                            0
                          )
                        : "0";
                    return (
                      <div key={item.type} className="flex items-center gap-1.5">
                        <div
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              LIABILITY_COLORS_HEX[item.type] ||
                              ENTITY_COLORS.gray.hex,
                          }}
                        />
                        <span className="text-xs text-muted-foreground">
                          {item.type} ({percentage}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8 text-sm">
                No liabilities recorded
              </p>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
