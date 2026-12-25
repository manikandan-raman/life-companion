"use client";

import { useEffect, useId } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { recurringBillSchema } from "@/schemas/bill";
import type { z } from "zod";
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
import { cn } from "@/lib/utils";
import { useAccounts, useCategories } from "@/hooks/use-accounts";
import { Loader2 } from "lucide-react";

type FormValues = z.infer<typeof recurringBillSchema>;

interface BillFormProps {
  defaultValues?: Partial<FormValues>;
  onSubmit: (data: FormValues) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  submitLabel?: string;
}

export function BillForm({
  defaultValues,
  onSubmit,
  onCancel,
  isLoading = false,
  submitLabel = "Save",
}: BillFormProps) {
  const formId = useId();
  const nameId = `${formId}-name`;
  const nameErrorId = `${formId}-name-error`;
  const amountId = `${formId}-amount`;
  const amountErrorId = `${formId}-amount-error`;
  const dueDayId = `${formId}-due-day`;
  const dueDayErrorId = `${formId}-due-day-error`;
  const categoryId = `${formId}-category`;
  const subCategoryId = `${formId}-sub-category`;
  const accountId = `${formId}-account`;
  const notesId = `${formId}-notes`;

  const { data: accounts, isLoading: accountsLoading } = useAccounts();
  const { data: categories, isLoading: categoriesLoading } = useCategories();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(recurringBillSchema),
    defaultValues: {
      name: "",
      amount: undefined,
      dueDay: 1,
      isActive: true,
      ...defaultValues,
    },
  });

  const selectedCategoryId = watch("categoryId");
  const selectedSubCategoryId = watch("subCategoryId");
  const selectedAccountId = watch("accountId");

  // Set default account when accounts are loaded and no account is selected
  useEffect(() => {
    if (accounts && !defaultValues?.accountId && !selectedAccountId) {
      const defaultAccount = accounts.find((acc) => acc.isDefault);
      if (defaultAccount) {
        setValue("accountId", defaultAccount.id);
      }
    }
  }, [accounts, defaultValues?.accountId, selectedAccountId, setValue]);

  // Get sub-categories for the selected category
  const selectedCategory = categories?.find((c) => c.id === selectedCategoryId);
  const subCategoriesForCategory = selectedCategory?.subCategories || [];

  // Reset sub-category when category changes
  const handleCategoryChange = (categoryId: string) => {
    setValue("categoryId", categoryId === "none" ? null : categoryId);
    setValue("subCategoryId", null);
  };

  const handleFormSubmit = async (data: FormValues) => {
    await onSubmit(data);
  };

  const isLoadingData = accountsLoading || categoriesLoading;

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} noValidate className="space-y-4">
      {/* Name */}
      <div className="space-y-2">
        <Label htmlFor={nameId}>Bill Name *</Label>
        <Input
          id={nameId}
          placeholder="e.g., Electricity Bill"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? nameErrorId : undefined}
          {...register("name")}
          className={cn(errors.name && "border-destructive")}
        />
        {errors.name && (
          <p id={nameErrorId} role="alert" className="text-sm text-destructive">
            {errors.name.message}
          </p>
        )}
      </div>

      {/* Amount */}
      <div className="space-y-2">
        <Label htmlFor={amountId}>Amount (₹) *</Label>
        <Input
          id={amountId}
          type="number"
          inputMode="decimal"
          step="0.01"
          placeholder="₹0.00"
          aria-invalid={!!errors.amount}
          aria-describedby={errors.amount ? amountErrorId : undefined}
          {...register("amount", { valueAsNumber: true })}
          className={cn(errors.amount && "border-destructive")}
        />
        {errors.amount && (
          <p id={amountErrorId} role="alert" className="text-sm text-destructive">
            {errors.amount.message}
          </p>
        )}
      </div>

      {/* Due Day */}
      <div className="space-y-2">
        <Label htmlFor={dueDayId}>Due Day of Month *</Label>
        <Input
          id={dueDayId}
          type="number"
          inputMode="numeric"
          min="1"
          max="31"
          placeholder="1-31"
          aria-invalid={!!errors.dueDay}
          aria-describedby={errors.dueDay ? dueDayErrorId : undefined}
          {...register("dueDay", { valueAsNumber: true })}
          className={cn(errors.dueDay && "border-destructive")}
        />
        {errors.dueDay && (
          <p id={dueDayErrorId} role="alert" className="text-sm text-destructive">
            {errors.dueDay.message}
          </p>
        )}
      </div>

      {/* Category */}
      <div className="space-y-2">
        <Label htmlFor={categoryId}>Category</Label>
        <Select
          value={selectedCategoryId || "none"}
          onValueChange={handleCategoryChange}
          disabled={isLoadingData}
        >
          <SelectTrigger id={categoryId}>
            <SelectValue placeholder="Select category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No category</SelectItem>
            {categories?.map((cat) => (
              <SelectItem key={cat.id} value={cat.id}>
                {cat.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          This category will be used when creating transactions
        </p>
      </div>

      {/* Sub-category (only show if category is selected and has sub-categories) */}
      {selectedCategoryId && subCategoriesForCategory.length > 0 && (
        <div className="space-y-2">
          <Label htmlFor={subCategoryId}>Sub-category (Optional)</Label>
          <Select
            value={selectedSubCategoryId || "none"}
            onValueChange={(value) =>
              setValue("subCategoryId", value === "none" ? null : value)
            }
            disabled={isLoadingData}
          >
            <SelectTrigger id={subCategoryId}>
              <SelectValue placeholder="Select sub-category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No sub-category</SelectItem>
              {subCategoriesForCategory.map((subCat) => (
                <SelectItem key={subCat.id} value={subCat.id}>
                  {subCat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Default Account */}
      <div className="space-y-2">
        <Label htmlFor={accountId}>Default Account</Label>
        <Select
          value={selectedAccountId || "none"}
          onValueChange={(value) =>
            setValue("accountId", value === "none" ? null : value)
          }
          disabled={isLoadingData}
        >
          <SelectTrigger id={accountId}>
            <SelectValue placeholder="Select account" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No default account</SelectItem>
            {accounts?.map((acc) => (
              <SelectItem key={acc.id} value={acc.id}>
                {acc.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          Default account for paying this bill
        </p>
      </div>

      {/* Notes */}
      <div className="space-y-2">
        <Label htmlFor={notesId}>Notes</Label>
        <Input
          id={notesId}
          placeholder="Optional notes..."
          {...register("notes")}
        />
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isLoading || isLoadingData}>
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
