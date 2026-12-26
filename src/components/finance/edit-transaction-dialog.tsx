"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { parseISO } from "date-fns";
import { Copy, Loader2, Trash2 } from "lucide-react";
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
  useCreateTransaction,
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
  const router = useRouter();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const createTransaction = useCreateTransaction();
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

    const categoryId = transaction.categoryId ?? transaction.category?.id ?? "";
    const snapshot: TransactionFormValues | null = categoryId
      ? {
          type: transaction.type as TransactionType,
          amount: parseFloat(String(transaction.amount)),
          description: transaction.description ?? null,
          notes: transaction.notes ?? null,
          categoryId,
          subCategoryId:
            transaction.subCategoryId ?? transaction.subCategory?.id ?? null,
          accountId: transaction.accountId ?? transaction.account?.id ?? null,
          transactionDate: parseTransactionDate(transaction.transactionDate),
          tagIds: transaction.tags?.map((t) => t.id) ?? [],
        }
      : null;

    try {
      await deleteTransaction.mutateAsync(transaction.id);
      handleOpenChange(false);
      toast.success("Transaction deleted", {
        duration: 6000,
        action: snapshot
          ? {
              label: "Undo",
              onClick: () => {
                void createTransaction
                  .mutateAsync(snapshot)
                  .then(() => toast.success("Transaction restored"))
                  .catch(() => toast.error("Failed to restore transaction"));
              },
            }
          : undefined,
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete transaction"
      );
    }
  };

  const handleDuplicate = () => {
    if (!transaction) return;
    const params = new URLSearchParams();
    params.set("type", transaction.type);
    params.set("amount", String(parseFloat(String(transaction.amount))));
    if (transaction.categoryId || transaction.category?.id) {
      params.set("categoryId", transaction.categoryId ?? transaction.category!.id);
    }
    if (transaction.subCategoryId || transaction.subCategory?.id) {
      params.set(
        "subCategoryId",
        transaction.subCategoryId ?? transaction.subCategory!.id
      );
    }
    if (transaction.accountId || transaction.account?.id) {
      params.set("accountId", transaction.accountId ?? transaction.account!.id);
    }
    if (transaction.description) {
      params.set("description", transaction.description);
    }
    if (transaction.notes) {
      params.set("notes", transaction.notes);
    }
    handleOpenChange(false);
    router.push(`/transactions/new?${params.toString()}`);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
          <DialogTitle>Edit Transaction</DialogTitle>
          <DialogDescription className="sr-only">
            Update transaction details, duplicate, or delete this transaction.
          </DialogDescription>
          {transaction && !confirmingDelete && (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-muted-foreground hover:text-foreground"
                onClick={handleDuplicate}
                disabled={isBusy}
              >
                <Copy aria-hidden="true" className="h-4 w-4 mr-1" />
                Duplicate
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-muted-foreground hover:text-destructive"
                onClick={() => setConfirmingDelete(true)}
                disabled={isBusy}
              >
                <Trash2 aria-hidden="true" className="h-4 w-4 mr-1" />
                Delete
              </Button>
            </div>
          )}
        </DialogHeader>

        <div
          className="accordion-grid"
          data-open={confirmingDelete}
          aria-hidden={!confirmingDelete}
          inert={!confirmingDelete}
        >
          <div className="accordion-inner">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm">
              <span className="text-destructive font-medium">
                Delete this transaction?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2.5 transition-transform active:scale-95"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={isBusy}
                  tabIndex={confirmingDelete ? 0 : -1}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-7 px-2.5 transition-transform active:scale-95"
                  onClick={handleDelete}
                  disabled={isBusy}
                  tabIndex={confirmingDelete ? 0 : -1}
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
          </div>
        </div>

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
