"use client";

import { createElement, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { startOfMonth, endOfMonth } from "date-fns";
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Layers,
  TrendingDown,
} from "lucide-react";
import { DonutChart } from "@tremor/react";
import { Header } from "@/components/layout/header";
import { MonthPicker } from "@/components/finance/month-picker";
import { TransactionCard } from "@/components/finance/transaction-card";
import { EditTransactionDialog } from "@/components/finance/edit-transaction-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  useSpendingBreakdown,
  type CategorySpending,
  type SubCategorySpending,
} from "@/hooks/use-spending-breakdown";
import {
  useGroupedTransactions,
  useSummary,
  type GroupedTransaction,
} from "@/hooks/use-transactions";
import { mapToTransactionWithRelations } from "@/lib/transaction-mappers";
import { CHART_COLORS, CHART_COLORS_HEX, ENTITY_COLORS } from "@/lib/colors";
import { getIcon } from "@/lib/icons";
import { cn, formatCurrency } from "@/lib/utils";
import type { TransactionWithRelations } from "@/types";

interface CustomTooltipProps {
  payload?: Array<{
    name: string;
    value: number;
    payload: { name: string; amount: number; fill?: string };
  }>;
  active?: boolean;
  colorMap: Record<string, string>;
}

function CustomTooltip({ payload, active, colorMap }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const data = payload[0];
  const name = data.payload.name;
  const value = data.value;
  const color = colorMap[name] || data.payload.fill || ENTITY_COLORS.gray.hex;

  return (
    <div className="bg-popover border border-border rounded-lg px-3 py-2">
      <div className="flex items-center gap-2">
        <div
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: color }}
        />
        <span className="text-sm font-medium text-popover-foreground">
          {name}
        </span>
      </div>
      <p className="font-mono text-xs text-muted-foreground mt-1 pl-4 tabular-nums">
        {formatCurrency(value)}
      </p>
    </div>
  );
}

export function SpendingClient() {
  const searchParams = useSearchParams();
  const [editingTransaction, setEditingTransaction] =
    useState<TransactionWithRelations | null>(null);

  const initialDate = useMemo(() => {
    const monthParam = Number(searchParams.get("month"));
    const yearParam = Number(searchParams.get("year"));
    if (
      monthParam >= 1 &&
      monthParam <= 12 &&
      yearParam >= 1970 &&
      yearParam <= 9999
    ) {
      return new Date(yearParam, monthParam - 1, 1);
    }
    return new Date();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [currentDate, setCurrentDate] = useState(initialDate);
  const startDate = startOfMonth(currentDate);
  const endDate = endOfMonth(currentDate);

  const { data: breakdown, isLoading: isLoadingBreakdown } =
    useSpendingBreakdown({ startDate, endDate });
  const { data: summary } = useSummary({ startDate, endDate });

  const categories = useMemo(
    () => breakdown?.categories ?? [],
    [breakdown]
  );
  const totalSpending = breakdown?.totalSpending || 0;

  const { chartData, colorMap, colors } = useMemo(() => {
    const data = categories.map((cat) => ({
      name: cat.name,
      amount: cat.amount,
    }));
    const colorMapObj: Record<string, string> = {};
    const colorList: string[] = [];
    data.forEach((item, index) => {
      colorMapObj[item.name] = CHART_COLORS_HEX[index % CHART_COLORS_HEX.length];
      colorList.push(CHART_COLORS[index % CHART_COLORS.length]);
    });
    return { chartData: data, colorMap: colorMapObj, colors: colorList };
  }, [categories]);

  const split = useMemo(() => {
    const needs = summary?.needs.current || 0;
    const wants = summary?.wants.current || 0;
    const savings =
      (summary?.savings.current || 0) + (summary?.investments?.current || 0);
    const denom = needs + wants + savings;
    const pct = (v: number) => (denom > 0 ? Math.round((v / denom) * 100) : 0);
    return [
      { key: "needs", label: "Needs", amount: needs, percentage: pct(needs) },
      { key: "wants", label: "Wants", amount: wants, percentage: pct(wants) },
      {
        key: "savings",
        label: "Savings",
        amount: savings,
        percentage: pct(savings),
      },
    ];
  }, [summary]);

  return (
    <div className="min-h-screen bg-background">
      <Header
        title="Spending"
        leftAction={
          <Link href="/">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Back to dashboard"
              className="h-8 w-8 -ml-1 text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
        }
      />

      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        <div className="flex justify-center lg:justify-start">
          <MonthPicker value={currentDate} onChange={setCurrentDate} />
        </div>

        {isLoadingBreakdown ? (
          <div className="lg:grid lg:grid-cols-12 lg:gap-6 space-y-5 lg:space-y-0">
            <Skeleton className="h-80 rounded-2xl lg:col-span-5" />
            <div className="space-y-2.5 lg:col-span-7">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-16 rounded-2xl" />
              ))}
            </div>
          </div>
        ) : !categories.length || totalSpending === 0 ? (
          <div className="rounded-2xl bg-card border border-dashed border-border p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-3">
              <Layers className="h-7 w-7 text-muted-foreground/60" />
            </div>
            <p className="text-sm font-medium text-foreground">
              No spending data for this month
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Add transactions to see your category breakdown.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* LEFT: Sticky Total + Donut + 50/30/20 Hairline Strip */}
            <section className="lg:col-span-5 lg:sticky lg:top-[76px] rounded-2xl bg-card border border-border overflow-hidden">
              <div className="p-5 pb-2 text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Total Spent
                </p>
                <p className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-foreground mt-1 privacy-blur tabular-nums">
                  {formatCurrency(totalSpending)}
                </p>
              </div>

              <div className="relative px-4 py-3 flex items-center justify-center">
                <DonutChart
                  data={chartData}
                  category="amount"
                  index="name"
                  valueFormatter={(value) => formatCurrency(value)}
                  colors={colors}
                  showLabel={false}
                  className="h-40 w-40 [&_text]:fill-foreground"
                  customTooltip={(props) => (
                    <CustomTooltip {...props} colorMap={colorMap} />
                  )}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
                >
                  <span className="font-display text-xl font-bold tabular-nums text-foreground leading-none">
                    {categories.length}
                  </span>
                  <span className="text-[11px] text-muted-foreground mt-1">
                    {categories.length === 1 ? "category" : "categories"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-border border-t border-border">
                {split.map((s) => (
                  <div key={s.key} className="p-3.5 text-center min-w-0">
                    <p className="text-[11px] text-muted-foreground font-medium">
                      {s.label}
                    </p>
                    <p
                      className={cn(
                        "font-mono text-xs sm:text-sm font-bold mt-0.5 privacy-blur tabular-nums truncate",
                        s.key === "needs" && "text-needs",
                        s.key === "wants" && "text-wants",
                        s.key === "savings" && "text-savings"
                      )}
                    >
                      {formatCurrency(s.amount, { alwaysDecimals: false })}
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                      {s.percentage}%
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* RIGHT: Category Accordion */}
            <section className="lg:col-span-7 space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <TrendingDown className="h-4 w-4 text-primary" />
                  <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    By Category
                  </h2>
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {categories.length} categories
                </span>
              </div>

              <div className="space-y-2.5 animate-list-stagger">
                {categories.map((category, index) => (
                  <CategorySection
                    key={category.id}
                    category={category}
                    color={CHART_COLORS_HEX[index % CHART_COLORS_HEX.length]}
                    startDate={startDate}
                    endDate={endDate}
                    onEditTransaction={setEditingTransaction}
                  />
                ))}
              </div>
            </section>
          </div>
        )}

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

interface CategorySectionProps {
  category: CategorySpending;
  color: string;
  startDate: Date;
  endDate: Date;
  onEditTransaction: (transaction: TransactionWithRelations) => void;
}

function CategorySection({
  category,
  color,
  startDate,
  endDate,
  onEditTransaction,
}: CategorySectionProps) {
  const [open, setOpen] = useState(false);
  const isUncategorized = category.id === "uncategorized";

  const { data, isLoading } = useGroupedTransactions({
    startDate,
    endDate,
    categoryId: isUncategorized ? undefined : category.id,
    enabled: open,
  });

  const transactions = useMemo(() => {
    const all = (data?.groups || []).flatMap((g) => g.transactions);
    return isUncategorized ? all.filter((t) => !t.category) : all;
  }, [data, isUncategorized]);

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="rounded-2xl overflow-hidden bg-card border border-border"
    >
      <CollapsibleTrigger className="w-full p-3.5 flex items-center gap-3 hover:bg-secondary/40 transition-colors">
        <div
          className="flex items-center justify-center w-9 h-9 rounded-lg shrink-0"
          style={{ backgroundColor: `${color}20`, color }}
        >
          {createElement(getIcon(category.icon || "circle"), {
            className: "h-4 w-4",
            strokeWidth: 1.75,
          })}
        </div>
        <div className="flex-1 min-w-0 text-left">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-foreground truncate">
              {category.name}
            </p>
            <span className="font-mono text-sm font-bold text-foreground tabular-nums shrink-0 privacy-blur">
              {formatCurrency(category.amount, { alwaysDecimals: false })}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-1.5">
            <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
              <div
                className="h-full rounded-full animate-bar-grow"
                style={{
                  width: `${Math.min(category.percentage, 100)}%`,
                  backgroundColor: color,
                }}
              />
            </div>
            <span className="font-mono text-[11px] text-muted-foreground shrink-0 tabular-nums">
              {category.percentage.toFixed(1)}%
            </span>
          </div>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-muted-foreground shrink-0 transition-transform duration-200",
            open && "rotate-180"
          )}
        />
      </CollapsibleTrigger>

      <CollapsibleContent>
        <div className="px-3 pb-3 pt-1.5 space-y-1.5 border-t border-border bg-background/40">
          {category.subCategories.map((sub) => (
            <SubCategoryRow
              key={sub.id}
              sub={sub}
              categoryAmount={category.amount}
              transactions={transactions}
              isLoading={isLoading}
              onEditTransaction={onEditTransaction}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

interface SubCategoryRowProps {
  sub: SubCategorySpending;
  categoryAmount: number;
  transactions: GroupedTransaction[];
  isLoading: boolean;
  onEditTransaction: (transaction: TransactionWithRelations) => void;
}

function SubCategoryRow({
  sub,
  categoryAmount,
  transactions,
  isLoading,
  onEditTransaction,
}: SubCategoryRowProps) {
  const [open, setOpen] = useState(false);
  const isOther = sub.id.endsWith("-other");

  const subTransactions = useMemo(() => {
    if (isOther) return transactions.filter((t) => !t.subCategory);
    return transactions.filter((t) => t.subCategory?.id === sub.id);
  }, [transactions, sub.id, isOther]);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="w-full flex items-center justify-between gap-2 py-2 px-2 rounded-lg hover:bg-secondary/50 transition-colors">
        <div className="flex items-center gap-2 min-w-0">
          <ChevronRight
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform duration-200",
              open && "rotate-90"
            )}
          />
          <span className="text-sm text-foreground truncate">{sub.name}</span>
          <span className="font-mono text-[11px] text-muted-foreground shrink-0 tabular-nums">
            {categoryAmount > 0
              ? `${Math.round((sub.amount / categoryAmount) * 100)}%`
              : "0%"}
          </span>
        </div>
        <span className="font-mono text-xs sm:text-sm font-semibold text-foreground tabular-nums shrink-0 privacy-blur">
          {formatCurrency(sub.amount, { alwaysDecimals: false })}
        </span>
      </CollapsibleTrigger>

      <CollapsibleContent>
        <div className="pl-5 pr-1 py-1.5">
          {isLoading ? (
            <Skeleton className="h-24 rounded-xl" />
          ) : subTransactions.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2 px-1">
              No transactions found
            </p>
          ) : (
            <div className="rounded-xl bg-card border border-border overflow-hidden divide-y divide-border">
              {subTransactions.map((t) => {
                const mapped = mapToTransactionWithRelations(t);
                return (
                  <TransactionCard
                    key={t.id}
                    variant="compact"
                    transaction={mapped}
                    onClick={() => onEditTransaction(mapped)}
                  />
                );
              })}
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
