"use client";

import { useState } from "react";
import { RotateCcw, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import {
  useBudgetGoal,
  useUpdateBudgetGoal,
  useResetBudgetGoal,
} from "@/hooks/use-budget-goals";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { MonthPicker } from "@/components/finance/month-picker";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export default function BudgetGoalsPage() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const selectedMonth = selectedDate.getMonth() + 1;
  const selectedYear = selectedDate.getFullYear();

  const { data: budgetGoal, isLoading: isLoadingGoal } = useBudgetGoal(
    selectedMonth,
    selectedYear
  );
  const updateBudgetGoal = useUpdateBudgetGoal();
  const resetBudgetGoal = useResetBudgetGoal();

  const [draft, setDraft] = useState<{
    key: string;
    needs: number;
    wants: number;
    savings: number;
  } | null>(null);

  const serverNeeds = budgetGoal?.needsPercentage ?? 50;
  const serverWants = budgetGoal?.wantsPercentage ?? 30;
  const serverSavings = budgetGoal?.savingsPercentage ?? 20;
  const goalKey = `${selectedYear}-${selectedMonth}-${serverNeeds}-${serverWants}-${serverSavings}`;

  const activeDraft = draft?.key === goalKey ? draft : null;
  const needsPercentage = activeDraft?.needs ?? serverNeeds;
  const wantsPercentage = activeDraft?.wants ?? serverWants;
  const savingsPercentage = activeDraft?.savings ?? serverSavings;

  const setNeedsPercentage = (value: number) =>
    setDraft({
      key: goalKey,
      needs: value,
      wants: wantsPercentage,
      savings: savingsPercentage,
    });
  const setWantsPercentage = (value: number) =>
    setDraft({
      key: goalKey,
      needs: needsPercentage,
      wants: value,
      savings: savingsPercentage,
    });
  const setSavingsPercentage = (value: number) =>
    setDraft({
      key: goalKey,
      needs: needsPercentage,
      wants: wantsPercentage,
      savings: value,
    });

  const hasChanges = Boolean(
    budgetGoal &&
      (needsPercentage !== serverNeeds ||
        wantsPercentage !== serverWants ||
        savingsPercentage !== serverSavings)
  );

  const total = needsPercentage + wantsPercentage + savingsPercentage;
  const isValidTotal = Math.abs(total - 100) < 0.01;
  const barDenom = Math.max(total, 100);

  const handleSaveBudgetGoal = async () => {
    if (!isValidTotal) {
      toast.error("Percentages must add up to 100%");
      return;
    }

    try {
      await updateBudgetGoal.mutateAsync({
        month: selectedMonth,
        year: selectedYear,
        needsPercentage,
        wantsPercentage,
        savingsPercentage,
      });
      toast.success("Budget goal saved successfully");
    } catch {
      toast.error("Failed to save budget goal");
    }
  };

  const handleResetToDefaults = async () => {
    try {
      await resetBudgetGoal.mutateAsync({
        month: selectedMonth,
        year: selectedYear,
      });
      setNeedsPercentage(50);
      setWantsPercentage(30);
      setSavingsPercentage(20);
      toast.success("Budget goal reset to defaults");
    } catch {
      toast.error("Failed to reset budget goal");
    }
  };

  const rows = [
    {
      id: "needs",
      label: "Needs",
      hint: "Rent, groceries, utilities, essentials",
      dotClass: "bg-needs",
      value: needsPercentage,
      onChange: setNeedsPercentage,
    },
    {
      id: "wants",
      label: "Wants",
      hint: "Dining out, entertainment, shopping",
      dotClass: "bg-wants",
      value: wantsPercentage,
      onChange: setWantsPercentage,
    },
    {
      id: "savings",
      label: "Savings & Investments",
      hint: "Emergency fund, retirement, wealth",
      dotClass: "bg-savings",
      value: savingsPercentage,
      onChange: setSavingsPercentage,
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header
        title="Budget Goals"
        leftAction={
          <Link href="/settings">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Back to settings"
              className="h-8 w-8 -ml-1 text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
        }
      />

      <div className="px-4 py-5 md:px-6 space-y-5 max-w-3xl mx-auto">
        {/* Month Picker + Status */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <MonthPicker
            value={selectedDate}
            onChange={setSelectedDate}
            monthsToShow={12}
            futureMonths={6}
          />
          <Badge variant={budgetGoal?.isCustom ? "default" : "secondary"}>
            {budgetGoal?.isCustom ? "Custom" : "Default 50/30/20"}
          </Badge>
        </div>

        {/* Allocation Card */}
        <section className="rounded-2xl bg-card border border-border overflow-hidden">
          <div className="p-5 border-b border-border space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">
                  Allocation Target
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Customize percentages for this month. Total must equal 100%.
                </p>
              </div>
              <span
                className={cn(
                  "font-mono text-2xl font-bold tabular-nums shrink-0",
                  isValidTotal ? "text-primary" : "text-destructive"
                )}
              >
                {total.toFixed(0)}%
              </span>
            </div>

            {/* Live Proportional Allocation Bar */}
            <div className="h-2.5 w-full rounded-full bg-secondary overflow-hidden flex">
              <div
                className="h-full bg-needs transition-all duration-300"
                style={{
                  width: `${Math.max(0, (needsPercentage / barDenom) * 100)}%`,
                }}
              />
              <div
                className="h-full bg-wants transition-all duration-300"
                style={{
                  width: `${Math.max(0, (wantsPercentage / barDenom) * 100)}%`,
                }}
              />
              <div
                className="h-full bg-savings transition-all duration-300"
                style={{
                  width: `${Math.max(0, (savingsPercentage / barDenom) * 100)}%`,
                }}
              />
            </div>
          </div>

          {isLoadingGoal ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          ) : (
            <>
              <div className="divide-y divide-border">
                {rows.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-4 p-4 sm:p-5"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={cn(
                          "w-2.5 h-2.5 rounded-full mt-1.5 shrink-0",
                          row.dotClass
                        )}
                      />
                      <div className="min-w-0">
                        <Label
                          htmlFor={row.id}
                          className="text-sm font-semibold cursor-pointer"
                        >
                          {row.label}
                        </Label>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {row.hint}
                        </p>
                      </div>
                    </div>

                    <div className="relative w-24 shrink-0">
                      <Input
                        id={row.id}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        step={1}
                        value={row.value}
                        onChange={(e) => row.onChange(Number(e.target.value))}
                        className="pr-8 text-right font-mono text-base font-bold h-11 bg-background tabular-nums"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-mono">
                        %
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 sm:p-5 border-t border-border flex flex-col sm:flex-row gap-2.5">
                <Button
                  onClick={handleSaveBudgetGoal}
                  disabled={
                    !hasChanges || !isValidTotal || updateBudgetGoal.isPending
                  }
                  className="w-full sm:flex-1"
                >
                  {updateBudgetGoal.isPending ? "Saving..." : "Save Changes"}
                </Button>

                {budgetGoal?.isCustom && (
                  <Button
                    variant="outline"
                    onClick={handleResetToDefaults}
                    disabled={resetBudgetGoal.isPending}
                    className="w-full sm:w-auto"
                  >
                    <RotateCcw className="h-4 w-4 mr-1.5" />
                    Reset to Defaults
                  </Button>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
