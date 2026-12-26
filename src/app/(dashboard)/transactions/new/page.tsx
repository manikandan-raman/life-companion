"use client";

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { TransactionForm } from "@/components/finance/transaction-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCreateTransaction,
  type TransactionFormValues,
} from "@/hooks/use-transactions";
import type { TransactionType } from "@/types";

const ALLOWED_TYPES: TransactionType[] = [
  "income",
  "needs",
  "wants",
  "savings",
  "investments",
];

function NewTransactionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const createTransaction = useCreateTransaction();

  const defaultValues = useMemo<Partial<TransactionFormValues>>(() => {
    const rawType = searchParams.get("type");
    const rawAmount = searchParams.get("amount");
    const parsedAmount = rawAmount ? parseFloat(rawAmount) : NaN;

    const values: Partial<TransactionFormValues> = {};
    if (rawType && ALLOWED_TYPES.includes(rawType as TransactionType)) {
      values.type = rawType as TransactionType;
    }
    if (Number.isFinite(parsedAmount) && parsedAmount > 0) {
      values.amount = parsedAmount;
    }
    const categoryId = searchParams.get("categoryId");
    if (categoryId) values.categoryId = categoryId;
    const subCategoryId = searchParams.get("subCategoryId");
    if (subCategoryId) values.subCategoryId = subCategoryId;
    const accountId = searchParams.get("accountId");
    if (accountId) values.accountId = accountId;
    const description = searchParams.get("description");
    if (description) values.description = description;
    const notes = searchParams.get("notes");
    if (notes) values.notes = notes;
    return values;
  }, [searchParams]);

  const isDuplicate = searchParams.has("amount") || searchParams.has("categoryId");

  const handleSubmit = async (data: TransactionFormValues) => {
    try {
      await createTransaction.mutateAsync(data);
      toast.success("Transaction created successfully");
      router.push("/transactions");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create transaction"
      );
    }
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40 flex items-center gap-4 px-4 py-3 md:px-6 bg-background/80 backdrop-blur-xl border-b border-border/50">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Go back"
          onClick={() => router.back()}
          className="h-9 w-9"
        >
          <ArrowLeft aria-hidden="true" className="h-5 w-5" />
        </Button>
        <h1 className="text-lg font-semibold">
          {isDuplicate ? "Duplicate Transaction" : "New Transaction"}
        </h1>
      </header>

      <div className="px-4 py-6 md:px-6 max-w-lg mx-auto">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Transaction Details</CardTitle>
          </CardHeader>
          <CardContent>
            <TransactionForm
              key={searchParams.toString()}
              defaultValues={defaultValues}
              onSubmit={handleSubmit}
              isSubmitting={createTransaction.isPending}
              submitLabel="Create Transaction"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function NewTransactionPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen px-4 py-6 md:px-6 max-w-lg mx-auto space-y-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <NewTransactionContent />
    </Suspense>
  );
}
