"use client";

import { useState } from "react";
import { parseISO } from "date-fns";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { TransactionForm } from "@/components/finance/transaction-form";
import {
  useUpdateTransaction,
  useDeleteTransaction,
  type TransactionFormValues,
} from "@/hooks/use-transactions";
import type { TransactionType, TransactionWithRelations } from "@/types";

interface EditTransactionDialogProps {
  transaction: TransactionWithRelations | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function parseTransactionDate(value: Date | string): Date {
  if (value instanceof Date) return value;
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function EditTransactionDialog({
  transaction,
  open,
  onOpenChange,
}: EditTransactionDialogProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const updateTransaction = useUpdateTransaction();
  const deleteTransaction = useDeleteTransaction();

  const isBusy = updateTransaction.isPending || deleteTransaction.isPending;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setConfirmingDelete(false);
    }
    onOpenChange(nextOpen);
  };

  const handleUpdate = async (data: TransactionFormValues) => {
    if (!transaction) return;

    try {
      await updateTransaction.mutateAsync({
        id: transaction.id,
        data,
      });
      toast.success("Transaction updated successfully");
      handleOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update transaction"
      );
    }
  };

  const handleDelete = async () => {
    if (!transaction) return;

    try {
      await deleteTransaction.mutateAsync(transaction.id);
      toast.success("Transaction deleted");
      handleOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete transaction"
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
          <DialogTitle>Edit Transaction</DialogTitle>
          <DialogDescription className="sr-only">
            Update transaction details or delete this transaction.
          </DialogDescription>
          {transaction && !confirmingDelete && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-muted-foreground hover:text-destructive"
              onClick={() => setConfirmingDelete(true)}
              disabled={isBusy}
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Delete
            </Button>
          )}
        </DialogHeader>

        {confirmingDelete && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm">
            <span className="text-destructive font-medium">
              Delete this transaction?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2.5"
                onClick={() => setConfirmingDelete(false)}
                disabled={isBusy}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-7 px-2.5"
                onClick={handleDelete}
                disabled={isBusy}
              >
                {deleteTransaction.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  "Confirm"
                )}
              </Button>
            </div>
          </div>
        )}

        {transaction && (
          <TransactionForm
            key={transaction.id}
            isEditMode
            defaultValues={{
              type: transaction.type as TransactionType,
              amount: parseFloat(String(transaction.amount)),
              description: transaction.description ?? "",
              notes: transaction.notes ?? "",
              categoryId: transaction.categoryId ?? transaction.category?.id ?? "",
              subCategoryId:
                transaction.subCategoryId ?? transaction.subCategory?.id ?? null,
              accountId: transaction.accountId ?? transaction.account?.id ?? null,
              transactionDate: parseTransactionDate(transaction.transactionDate),
              tagIds: transaction.tags?.map((t) => t.id) ?? [],
            }}
            onSubmit={handleUpdate}
            onCancel={() => handleOpenChange(false)}
            isSubmitting={updateTransaction.isPending}
            submitLabel="Save Changes"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
