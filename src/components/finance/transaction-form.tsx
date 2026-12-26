"use client";

import { useEffect, useId, useState } from "react";
import { useForm, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, isSameDay, subDays } from "date-fns";
import { CalendarIcon, Loader2 } from "lucide-react";
import { transactionSchema } from "@/schemas/transaction";
import { useCategories, useAccounts } from "@/hooks/use-accounts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { TransactionType } from "@/types";
import { TRANSACTION_TYPE_LABELS } from "@/types";

// Define form values type explicitly
interface FormValues {
  type: TransactionType;
  amount: number;
  description?: string | null;
  notes?: string | null;
  categoryId: string;
  subCategoryId?: string | null;
  accountId?: string | null;
  transactionDate: Date;
  tagIds?: string[];
}

interface TransactionFormProps {
  defaultValues?: Partial<FormValues>;
  onSubmit: (data: FormValues) => Promise<void>;
  onCancel?: () => void;
  isSubmitting?: boolean;
  isEditMode?: boolean;
  submitLabel?: string;
}

const TRANSACTION_TYPES: TransactionType[] = ["needs", "wants", "income", "savings", "investments"];

const TYPE_PILL_ACTIVE_STYLES: Record<TransactionType, string> = {
  income: "bg-income/20 text-income border-income/40",
  needs: "bg-needs/20 text-needs border-needs/40",
  wants: "bg-wants/20 text-wants border-wants/40",
  savings: "bg-savings/20 text-savings border-savings/40",
  investments: "bg-savings/20 text-savings border-savings/40",
};

function inferTypeFromCategoryName(categoryName: string): TransactionType | null {
  const lower = categoryName.toLowerCase();
  if (lower.includes("salary") || lower.includes("income")) return "income";
  if (lower.includes("investment")) return "investments";
  if (lower.includes("saving")) return "savings";
  if (
    lower.includes("dining") ||
    lower.includes("entertainment") ||
    lower.includes("shopping") ||
    lower.includes("personal care") ||
    lower.includes("travel") ||
    lower.includes("hobbies") ||
    lower.includes("festival")
  ) {
    return "wants";
  }
  return "needs";
}

export function TransactionForm({
  defaultValues,
  onSubmit,
  onCancel,
  isSubmitting,
  isEditMode = false,
  submitLabel = "Save Transaction",
}: TransactionFormProps) {
  const formId = useId();
  const typeId = `${formId}-type`;
  const typeErrorId = `${formId}-type-error`;
  const accountId = `${formId}-account`;
  const amountId = `${formId}-amount`;
  const amountErrorId = `${formId}-amount-error`;
  const categoryId = `${formId}-category`;
  const categoryErrorId = `${formId}-category-error`;
  const subCategoryId = `${formId}-sub-category`;
  const dateId = `${formId}-date`;
  const dateErrorId = `${formId}-date-error`;
  const descriptionId = `${formId}-description`;
  const notesId = `${formId}-notes`;

  const { data: categories, isLoading: categoriesLoading } = useCategories();
  const { data: accounts, isLoading: accountsLoading } = useAccounts();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(transactionSchema) as never,
    defaultValues: {
      type: defaultValues?.type || "needs",
      amount: defaultValues?.amount ?? undefined,
      description: defaultValues?.description ?? "",
      notes: defaultValues?.notes ?? "",
      categoryId: defaultValues?.categoryId ?? "",
      subCategoryId: defaultValues?.subCategoryId ?? null,
      accountId: defaultValues?.accountId ?? null,
      transactionDate: defaultValues?.transactionDate || new Date(),
      tagIds: defaultValues?.tagIds || [],
    },
  });

  const selectedDate = watch("transactionDate");
  const selectedCategoryId = watch("categoryId");
  const selectedSubCategoryId = watch("subCategoryId");
  const selectedType = watch("type");
  const currentAccountId = watch("accountId");

  // Set default account when creating a transaction and no account is selected
  useEffect(() => {
    if (
      !isEditMode &&
      accounts &&
      defaultValues?.accountId === undefined &&
      !currentAccountId
    ) {
      const defaultAccount = accounts.find((acc) => acc.isDefault);
      if (defaultAccount) {
        setValue("accountId", defaultAccount.id);
      }
    }
  }, [isEditMode, accounts, defaultValues?.accountId, currentAccountId, setValue]);

  // Get sub-categories for the selected category
  const selectedCategory = categories?.find((c) => c.id === selectedCategoryId);
  const subCategoriesForCategory = selectedCategory?.subCategories || [];

  // Reset sub-category and auto-suggest transaction type (when creating) on category change
  const handleCategoryChange = (nextCategoryId: string) => {
    setValue("categoryId", nextCategoryId, { shouldValidate: true });
    setValue("subCategoryId", null);

    if (!isEditMode) {
      const cat = categories?.find((c) => c.id === nextCategoryId);
      if (cat) {
        const suggested = inferTypeFromCategoryName(cat.name);
        if (suggested) setValue("type", suggested);
      }
    }
  };

  const today = new Date();
  const quickDates = [
    { label: "Today", date: today },
    { label: "Yesterday", date: subDays(today, 1) },
    { label: "Day before", date: subDays(today, 2) },
  ];

  const [shakeKey, setShakeKey] = useState(0);

  const handleFormSubmit: SubmitHandler<FormValues> = async (data) => {
    await onSubmit(data);
  };

  const handleInvalid = () => {
    setShakeKey((k) => k + 1);
  };

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit, handleInvalid)}
      noValidate
      className="space-y-5"
    >
      {/* Amount (first & prominent for fast entry) */}
      <div
        key={errors.amount ? `amt-err-${shakeKey}` : "amt"}
        className={cn("space-y-2", errors.amount && shakeKey > 0 && "animate-shake")}
      >
        <Label htmlFor={amountId}>Amount</Label>
        <div className="relative">
          <span
            aria-hidden="true"
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xl font-semibold text-muted-foreground"
          >
            ₹
          </span>
          <Input
            id={amountId}
            type="number"
            inputMode="decimal"
            step="0.01"
            placeholder="0.00"
            autoFocus={!isEditMode}
            aria-invalid={!!errors.amount}
            aria-describedby={errors.amount ? amountErrorId : undefined}
            className={cn(
              "pl-9 h-12 text-2xl font-bold tabular-nums",
              errors.amount && "border-destructive"
            )}
            {...register("amount", { valueAsNumber: true })}
          />
        </div>
        {errors.amount && (
          <p id={amountErrorId} role="alert" className="text-sm text-destructive">
            {errors.amount.message}
          </p>
        )}
      </div>

      {/* Date with quick chips */}
      <div className="space-y-2">
        <Label htmlFor={dateId}>Date</Label>
        <div className="flex flex-wrap gap-1.5">
          {quickDates.map((qd) => {
            const active = selectedDate ? isSameDay(selectedDate, qd.date) : false;
            return (
              <Button
                key={qd.label}
                type="button"
                size="sm"
                variant={active ? "secondary" : "outline"}
                aria-pressed={active}
                onClick={() =>
                  setValue("transactionDate", qd.date, { shouldValidate: true })
                }
                className={cn(
                  "h-8 px-3 rounded-full text-xs transition-all duration-150 active:scale-95",
                  active && "border-primary/40 text-primary bg-primary/10"
                )}
              >
                {qd.label}
              </Button>
            );
          })}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                id={dateId}
                type="button"
                variant="outline"
                size="sm"
                aria-invalid={!!errors.transactionDate}
                aria-describedby={errors.transactionDate ? dateErrorId : undefined}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-normal flex-1 min-w-[140px] justify-start",
                  !selectedDate && "text-muted-foreground",
                  errors.transactionDate && "border-destructive"
                )}
              >
                <CalendarIcon aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                {selectedDate ? format(selectedDate, "d MMM yyyy") : "Pick a date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(date) =>
                  date && setValue("transactionDate", date, { shouldValidate: true })
                }
                initialFocus
              />
            </PopoverContent>
          </Popover>
        </div>
        {errors.transactionDate && (
          <p id={dateErrorId} role="alert" className="text-sm text-destructive">
            {errors.transactionDate.message}
          </p>
        )}
      </div>

      {/* Category & Sub-category - Side by Side */}
      <div className="grid grid-cols-2 gap-4">
        {/* Category */}
        <div
          key={errors.categoryId ? `cat-err-${shakeKey}` : "cat"}
          className={cn(
            "space-y-2 min-w-0",
            errors.categoryId && shakeKey > 0 && "animate-shake"
          )}
        >
          <Label htmlFor={categoryId}>Category</Label>
          <Select
            value={selectedCategoryId}
            onValueChange={handleCategoryChange}
            disabled={categoriesLoading}
          >
            <SelectTrigger
              id={categoryId}
              aria-invalid={!!errors.categoryId}
              aria-describedby={errors.categoryId ? categoryErrorId : undefined}
              className={cn("w-full", errors.categoryId && "border-destructive")}
            >
              <SelectValue placeholder="Select category" />
            </SelectTrigger>
            <SelectContent>
              {categories?.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.categoryId && (
            <p id={categoryErrorId} role="alert" className="text-sm text-destructive">
              {errors.categoryId.message}
            </p>
          )}
        </div>

        {/* Sub-category */}
        <div className="space-y-2 min-w-0">
          <Label htmlFor={subCategoryId}>Sub-category</Label>
          <Select
            value={selectedSubCategoryId || "none"}
            onValueChange={(value) =>
              setValue("subCategoryId", value === "none" ? null : value)
            }
            disabled={!selectedCategoryId || subCategoriesForCategory.length === 0}
          >
            <SelectTrigger id={subCategoryId} className="w-full">
              <SelectValue placeholder={selectedCategoryId ? "Select" : "Select category first"} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              {subCategoriesForCategory.map((subCategory) => (
                <SelectItem key={subCategory.id} value={subCategory.id}>
                  {subCategory.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Transaction Type - Segmented Pills */}
      <div className="space-y-2">
        <Label id={typeId}>Type</Label>
        <div
          role="group"
          aria-labelledby={typeId}
          aria-describedby={errors.type ? typeErrorId : undefined}
          className="flex flex-wrap gap-1.5"
        >
          {TRANSACTION_TYPES.map((type) => {
            const active = selectedType === type;
            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={() => setValue("type", type, { shouldValidate: true })}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? TYPE_PILL_ACTIVE_STYLES[type]
                    : "border-border bg-muted/30 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                {TRANSACTION_TYPE_LABELS[type]}
              </button>
            );
          })}
        </div>
        {errors.type && (
          <p id={typeErrorId} role="alert" className="text-sm text-destructive">
            {errors.type.message}
          </p>
        )}
      </div>

      {/* Account */}
      <div className="space-y-2 min-w-0">
        <Label htmlFor={accountId}>Account</Label>
        <Select
          value={watch("accountId") || "none"}
          onValueChange={(value) =>
            setValue("accountId", value === "none" ? null : value)
          }
          disabled={accountsLoading}
        >
          <SelectTrigger id={accountId} className="w-full">
            <SelectValue placeholder="Select account" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No account</SelectItem>
            {accounts?.map((account) => (
              <SelectItem key={account.id} value={account.id}>
                {account.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Description */}
      <div className="space-y-2">
        <Label htmlFor={descriptionId}>Description (Optional)</Label>
        <Input
          id={descriptionId}
          placeholder="What was this for?"
          {...register("description")}
        />
      </div>

      {/* Notes */}
      <div className="space-y-2">
        <Label htmlFor={notesId}>Notes (Optional)</Label>
        <Input
          id={notesId}
          placeholder="Any additional notes..."
          {...register("notes")}
        />
      </div>

      {/* Submit */}
      <div className={cn("flex gap-3", onCancel ? "flex-row" : "flex-col")}>
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
        )}
        <Button type="submit" className={onCancel ? "flex-1" : "w-full"} disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            submitLabel
          )}
        </Button>
      </div>
    </form>
  );
}
