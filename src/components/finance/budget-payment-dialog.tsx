"use client";

import { createElement, useEffect, useId, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, isSameDay, subDays } from "date-fns";
import { CalendarIcon, Loader2, RotateCcw, X } from "lucide-react";
import { budgetItemPaymentSchema } from "@/schemas/budget";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn, formatCurrency } from "@/lib/utils";
import { DEFAULT_COLORS } from "@/lib/colors";
import { getIcon } from "@/lib/icons";
import { useAccounts } from "@/hooks/use-accounts";
import type { BudgetItemWithRelations } from "@/hooks/use-budgets";

type PaymentTransactionType = "needs" | "wants" | "savings" | "investments";

const PAYMENT_TYPE_OPTIONS: ReadonlyArray<{
  value: PaymentTransactionType;
  label: string;
  shortLabel: string;
  activeClass: string;
}> = [
  {
    value: "needs",
    label: "Needs",
    shortLabel: "Needs",
    activeClass: "bg-needs/20 text-needs border-needs/40",
  },
  {
    value: "wants",
    label: "Wants",
    shortLabel: "Wants",
    activeClass: "bg-wants/20 text-wants border-wants/40",
  },
  {
    value: "savings",
    label: "Savings",
    shortLabel: "Savings",
    activeClass: "bg-savings/20 text-foreground border-savings/60",
  },
  {
    value: "investments",
    label: "Investments",
    shortLabel: "Inv.",
    activeClass: "bg-savings/20 text-foreground border-savings/60",
  },
];

interface FormValues {
  type: PaymentTransactionType;
  paidDate: Date;
  paidAmount: number;
  accountId: string;
}

interface BudgetPaymentDialogProps {
  item: BudgetItemWithRelations | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: FormValues) => Promise<void>;
  isLoading?: boolean;
  month?: number;
  year?: number;
}

function formatOrdinalDay(day: number): string {
  const suffix =
    day === 1 || day === 21 || day === 31
      ? "st"
      : day === 2 || day === 22
        ? "nd"
        : day === 3 || day === 23
          ? "rd"
          : "th";
  return `${day}${suffix}`;
}

function getDueDateForMonth(
  dueDay: number | null | undefined,
  month?: number,
  year?: number
): Date | null {
  if (!dueDay || dueDay < 1 || dueDay > 31) return null;
  const now = new Date();
  const targetYear = year ?? now.getFullYear();
  const targetMonth = (month ?? now.getMonth() + 1) - 1;
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(dueDay, lastDay));
}

function inferDefaultPaymentType(
  itemName: string,
  categoryName?: string | null
): PaymentTransactionType {
  const nameLower = itemName.toLowerCase();
  const catLower = (categoryName || "").toLowerCase();

  if (
    catLower.includes("investment") ||
    /\b(sip|mutual fund|stock|equity|etf|gold|nps|crypto)\b/.test(nameLower)
  ) {
    return "investments";
  }
  if (
    catLower.includes("saving") ||
    /\b(emergency fund|fd|fixed deposit|rd|ppf)\b/.test(nameLower)
  ) {
    return "savings";
  }
  if (
    catLower.includes("dining") ||
    catLower.includes("entertainment") ||
    catLower.includes("shopping") ||
    catLower.includes("personal care") ||
    catLower.includes("travel") ||
    catLower.includes("hobbies") ||
    catLower.includes("festival")
  ) {
    return "wants";
  }
  return "needs";
}

export function BudgetPaymentDialog({
  item,
  open,
  onOpenChange,
  onSubmit,
  isLoading = false,
  month,
  year,
}: BudgetPaymentDialogProps) {
  const formId = useId();
  const amountId = `${formId}-paid-amount`;
  const amountErrorId = `${formId}-paid-amount-error`;
  const typeErrorId = `${formId}-type-error`;
  const dateErrorId = `${formId}-paid-date-error`;
  const accountId = `${formId}-account`;
  const accountErrorId = `${formId}-account-error`;

  const { data: accounts, isLoading: accountsLoading } = useAccounts();

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(budgetItemPaymentSchema) as any,
    defaultValues: {
      type: "needs",
      paidDate: new Date(),
      paidAmount: 0,
      accountId: "",
    },
  });

  const selectedType = useWatch({ control, name: "type" });
  const selectedDate = useWatch({ control, name: "paidDate" });
  const watchedAmount = useWatch({ control, name: "paidAmount" });
  const selectedAccountId = useWatch({ control, name: "accountId" });

  const itemAmount = item ? parseFloat(String(item.amount)) : 0;
  const itemKey = item?.id ?? null;

  // Reset form cleanly whenever the sheet opens or switches to a different item
  useEffect(() => {
    if (!open || !item) return;

    const defaultAccountId =
      item.accountId ||
      accounts?.find((acc) => acc.isDefault)?.id ||
      accounts?.[0]?.id ||
      "";

    reset({
      type: inferDefaultPaymentType(item.name, item.category?.name),
      paidDate: new Date(),
      paidAmount: parseFloat(String(item.amount)),
      accountId: defaultAccountId,
    });
    // Only reset when the dialog opens or the target item changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, itemKey, reset]);

  // Fill account once accounts finish loading if no account was set on open
  useEffect(() => {
    if (!open || !item || selectedAccountId || !accounts?.length) return;
    const fallbackId =
      item.accountId ||
      accounts.find((acc) => acc.isDefault)?.id ||
      accounts[0]?.id ||
      "";
    if (fallbackId) {
      setValue("accountId", fallbackId, { shouldValidate: true });
    }
  }, [open, item, selectedAccountId, accounts, setValue]);

  const { today, yesterday, dueDate } = useMemo(() => {
    const now = new Date();
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return {
      today: todayDate,
      yesterday: subDays(todayDate, 1),
      dueDate: getDueDateForMonth(item?.dueDay, month, year),
    };
  }, [item?.dueDay, month, year]);

  if (!item) return null;

  const numericAmount =
    typeof watchedAmount === "number" && Number.isFinite(watchedAmount)
      ? watchedAmount
      : 0;
  const delta = Math.round((numericAmount - itemAmount) * 100) / 100;
  const hasValidAmount = numericAmount > 0;
  const isOverBudget = delta > 0.009;
  const isUnderBudget = delta < -0.009;
  const isExactMatch = hasValidAmount && !isOverBudget && !isUnderBudget;

  const selectedAccount = accounts?.find((acc) => acc.id === selectedAccountId);
  const selectedTypeLabel =
    PAYMENT_TYPE_OPTIONS.find((opt) => opt.value === selectedType)?.label ??
    "Needs";

  const showDuePreset =
    dueDate &&
    !isSameDay(dueDate, today) &&
    !isSameDay(dueDate, yesterday);
  const isPresetDateActive =
    selectedDate &&
    (isSameDay(selectedDate, today) ||
      isSameDay(selectedDate, yesterday) ||
      (showDuePreset && isSameDay(selectedDate, dueDate)));

  const useAccountPills = (accounts?.length ?? 0) > 0 && (accounts?.length ?? 0) <= 4;

  const iconToneClass =
    item.status === "overdue"
      ? "bg-destructive/15 text-destructive"
      : item.status === "due_today"
        ? "bg-warning/15 text-warning"
        : "bg-primary/15 text-primary";

  const subtitleParts = [
    item.category?.name,
    item.dueDay ? `Due ${formatOrdinalDay(item.dueDay)}` : null,
    `Budget ${formatCurrency(itemAmount, { alwaysDecimals: false })}`,
  ].filter(Boolean);

  const handleFormSubmit = async (data: FormValues) => {
    await onSubmit(data);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="flex flex-col gap-0 overflow-hidden rounded-t-3xl border-border bg-card p-0 max-h-[92dvh] md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-full md:max-w-[440px] md:rounded-2xl md:border"
      >
        {/* Drag handle on mobile */}
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 mb-1 h-1 w-10 shrink-0 rounded-full bg-border md:hidden"
        />

        {/* Header */}
        <SheetHeader className="shrink-0 flex flex-row items-start justify-between gap-3 px-4 pt-2 pb-3 border-b border-border space-y-0 text-left">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "flex items-center justify-center w-10 h-10 rounded-xl shrink-0",
                iconToneClass
              )}
            >
              {createElement(getIcon(item.category?.icon || "Receipt"), {
                className: "h-5 w-5",
              })}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <SheetTitle className="font-display text-base truncate">
                  {item.name}
                </SheetTitle>
                {item.status === "overdue" && (
                  <Badge
                    variant="destructive"
                    className="text-[10px] px-1.5 py-0 h-4 shrink-0"
                  >
                    Overdue
                  </Badge>
                )}
                {item.status === "due_today" && (
                  <Badge
                    variant="outline"
                    className="text-[10px] px-1.5 py-0 h-4 shrink-0 border-warning/40 text-warning"
                  >
                    Due Today
                  </Badge>
                )}
              </div>
              <SheetDescription className="text-xs truncate mt-0.5">
                {subtitleParts.join(" · ")}
              </SheetDescription>
            </div>
          </div>
          <SheetClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close"
              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </Button>
          </SheetClose>
        </SheetHeader>

        <form
          onSubmit={handleSubmit(handleFormSubmit)}
          noValidate
          className="flex flex-col flex-1 min-h-0"
        >
          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
            {/* Hero Editable Amount */}
            <div className="space-y-1.5 text-center">
              <Label
                htmlFor={amountId}
                className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
              >
                Amount Paid
              </Label>
              <div
                className={cn(
                  "flex items-center justify-center gap-1 rounded-2xl border bg-background/60 px-4 py-3 transition-colors focus-within:border-primary/60",
                  errors.paidAmount && "border-destructive"
                )}
              >
                <span className="font-mono text-2xl font-semibold text-muted-foreground select-none">
                  ₹
                </span>
                <Input
                  id={amountId}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  aria-invalid={!!errors.paidAmount}
                  aria-describedby={errors.paidAmount ? amountErrorId : undefined}
                  {...register("paidAmount", { valueAsNumber: true })}
                  className="h-auto w-full max-w-[200px] border-0 bg-transparent p-0 text-center font-mono text-3xl font-bold tabular-nums shadow-none focus-visible:ring-0"
                />
              </div>

              {errors.paidAmount ? (
                <p
                  id={amountErrorId}
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors.paidAmount.message}
                </p>
              ) : (
                <div className="flex items-center justify-center gap-2 text-xs min-h-5">
                  {isExactMatch && (
                    <span className="text-muted-foreground">
                      Matches budget
                    </span>
                  )}
                  {isOverBudget && (
                    <span className="text-destructive font-mono tabular-nums">
                      +{formatCurrency(delta, { alwaysDecimals: false })} over budget
                    </span>
                  )}
                  {isUnderBudget && (
                    <span className="text-income font-mono tabular-nums">
                      {formatCurrency(Math.abs(delta), { alwaysDecimals: false })} under budget
                    </span>
                  )}
                  {(isOverBudget || isUnderBudget) && (
                    <button
                      type="button"
                      onClick={() =>
                        setValue("paidAmount", itemAmount, {
                          shouldValidate: true,
                        })
                      }
                      className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Transaction Type Segmented Pills */}
            <div className="space-y-2">
              <Label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Type
              </Label>
              <div
                role="group"
                aria-label="Transaction type"
                className="grid grid-cols-4 gap-1.5"
              >
                {PAYMENT_TYPE_OPTIONS.map((option) => {
                  const active = selectedType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-label={option.label}
                      aria-pressed={active}
                      onClick={() =>
                        setValue("type", option.value, { shouldValidate: true })
                      }
                      className={cn(
                        "h-9 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap",
                        active
                          ? option.activeClass
                          : "border-border bg-background/40 text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                      )}
                    >
                      {option.shortLabel}
                    </button>
                  );
                })}
              </div>
              {errors.type && (
                <p id={typeErrorId} role="alert" className="text-xs text-destructive">
                  {errors.type.message}
                </p>
              )}
            </div>

            {/* Date Preset Chips + Calendar Picker */}
            <div className="space-y-2">
              <Label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Date
              </Label>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  aria-pressed={Boolean(selectedDate && isSameDay(selectedDate, today))}
                  onClick={() =>
                    setValue("paidDate", today, { shouldValidate: true })
                  }
                  className={cn(
                    "h-9 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap",
                    selectedDate && isSameDay(selectedDate, today)
                      ? "border-primary/40 bg-primary/15 text-primary"
                      : "border-border bg-background/40 text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  Today
                </button>
                <button
                  type="button"
                  aria-pressed={Boolean(
                    selectedDate && isSameDay(selectedDate, yesterday)
                  )}
                  onClick={() =>
                    setValue("paidDate", yesterday, { shouldValidate: true })
                  }
                  className={cn(
                    "h-9 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap",
                    selectedDate && isSameDay(selectedDate, yesterday)
                      ? "border-primary/40 bg-primary/15 text-primary"
                      : "border-border bg-background/40 text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  Yesterday
                </button>
                {showDuePreset && dueDate && (
                  <button
                    type="button"
                    aria-pressed={Boolean(
                      selectedDate && isSameDay(selectedDate, dueDate)
                    )}
                    onClick={() =>
                      setValue("paidDate", dueDate, { shouldValidate: true })
                    }
                    className={cn(
                      "h-9 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap",
                      selectedDate && isSameDay(selectedDate, dueDate)
                        ? "border-primary/40 bg-primary/15 text-primary"
                        : "border-border bg-background/40 text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                    )}
                  >
                    Due {format(dueDate, "d MMM")}
                  </button>
                )}

                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      aria-label="Pick custom payment date"
                      aria-invalid={!!errors.paidDate}
                      aria-describedby={errors.paidDate ? dateErrorId : undefined}
                      className={cn(
                        "h-9 rounded-xl px-3 text-xs font-medium",
                        !isPresetDateActive && selectedDate
                          ? "border-primary/40 bg-primary/15 text-primary hover:bg-primary/20 hover:text-primary"
                          : "text-muted-foreground",
                        errors.paidDate && "border-destructive"
                      )}
                    >
                      <CalendarIcon aria-hidden="true" className="h-3.5 w-3.5" />
                      {!isPresetDateActive && selectedDate && (
                        <span className="ml-1.5">
                          {format(selectedDate, "d MMM")}
                        </span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={selectedDate}
                      onSelect={(date) =>
                        date &&
                        setValue("paidDate", date, { shouldValidate: true })
                      }
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
              {errors.paidDate && (
                <p id={dateErrorId} role="alert" className="text-xs text-destructive">
                  {errors.paidDate.message}
                </p>
              )}
            </div>

            {/* Account Pills (<= 4) or Dropdown (> 4) */}
            <div className="space-y-2">
              <Label
                htmlFor={useAccountPills ? undefined : accountId}
                className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
              >
                Account
              </Label>

              {accountsLoading ? (
                <div className="h-9 rounded-xl border border-border bg-background/40 animate-pulse" />
              ) : useAccountPills ? (
                <div
                  role="group"
                  aria-label="Paid from account"
                  className="flex flex-wrap gap-1.5"
                >
                  {accounts?.map((acc) => {
                    const active = selectedAccountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setValue("accountId", acc.id, {
                            shouldValidate: true,
                          })
                        }
                        className={cn(
                          "h-9 px-3 rounded-xl border text-xs font-medium transition-colors inline-flex items-center gap-2 max-w-full",
                          active
                            ? "border-primary/40 bg-primary/15 text-foreground"
                            : "border-border bg-background/40 text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: acc.color || DEFAULT_COLORS.account,
                          }}
                        />
                        <span className="truncate">{acc.name}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <Select
                  value={selectedAccountId}
                  onValueChange={(value) =>
                    setValue("accountId", value, { shouldValidate: true })
                  }
                  disabled={accountsLoading}
                >
                  <SelectTrigger
                    id={accountId}
                    aria-invalid={!!errors.accountId}
                    aria-describedby={errors.accountId ? accountErrorId : undefined}
                    className={cn(
                      "rounded-xl",
                      errors.accountId && "border-destructive"
                    )}
                  >
                    <SelectValue placeholder="Select account" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts?.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id}>
                        <span className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{
                              backgroundColor: acc.color || DEFAULT_COLORS.account,
                            }}
                          />
                          {acc.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {errors.accountId && (
                <p id={accountErrorId} role="alert" className="text-xs text-destructive">
                  {errors.accountId.message}
                </p>
              )}
            </div>
          </div>

          {/* Sticky Footer with live 1-line summary */}
          <SheetFooter className="shrink-0 gap-2.5 border-t border-border bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <p className="text-[11px] text-muted-foreground text-center truncate">
              Creates {selectedTypeLabel} transaction
              {selectedAccount ? ` · ${selectedAccount.name}` : ""}
              {selectedDate ? ` · ${format(selectedDate, "d MMM yyyy")}` : ""}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 sm:flex-none sm:px-5 rounded-xl"
                onClick={() => onOpenChange(false)}
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-[2] rounded-xl font-mono tabular-nums"
                disabled={isLoading || accountsLoading || !hasValidAmount}
              >
                {isLoading && (
                  <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />
                )}
                Pay{" "}
                {hasValidAmount
                  ? formatCurrency(numericAmount, {
                      alwaysDecimals: numericAmount % 1 !== 0,
                    })
                  : ""}
              </Button>
            </div>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
