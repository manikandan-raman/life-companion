"use client";

import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { TransactionForm } from "@/components/finance/transaction-form";
import {
  useCreateTransaction,
  type TransactionFormValues,
} from "@/hooks/use-transactions";

interface QuickAddSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickAddSheet({ open, onOpenChange }: QuickAddSheetProps) {
  const createTransaction = useCreateTransaction();

  const handleSubmit = async (data: TransactionFormValues) => {
    try {
      await createTransaction.mutateAsync(data);
      toast.success("Transaction added");
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to add transaction"
      );
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl max-h-[90dvh] overflow-y-auto px-4 pb-6 pt-2 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-full md:max-w-lg md:rounded-2xl md:bottom-6 md:border"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1.5rem)" }}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-1 mb-1 h-1.5 w-10 rounded-full bg-muted md:hidden"
        />
        <SheetHeader className="px-0 pt-2 pb-3 text-left">
          <SheetTitle>Quick Add Transaction</SheetTitle>
          <SheetDescription>
            Log a new income, expense, savings, or investment entry.
          </SheetDescription>
        </SheetHeader>
        <TransactionForm
          key={open ? "quick-add-open" : "quick-add-closed"}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          isSubmitting={createTransaction.isPending}
          submitLabel="Add Transaction"
        />
      </SheetContent>
    </Sheet>
  );
}
