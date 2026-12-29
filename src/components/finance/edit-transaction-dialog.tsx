"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { parseISO } from "date-fns";
import { Copy, Loader2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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

interface ViewportBox {
  maxHeight: number;
  bottomOffset: number;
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
  const [viewportBox, setViewportBox] = useState<ViewportBox | null>(null);
  const createTransaction = useCreateTransaction();
  const updateTransaction = useUpdateTransaction();
  const deleteTransaction = useDeleteTransaction();

  const isBusy = updateTransaction.isPending || deleteTransaction.isPending;

  // Keep sheet positioned above the OS keyboard on iOS Safari
  useEffect(() => {
    if (!open || typeof window === "undefined" || !window.visualViewport) {
      return;
    }

    const vv = window.visualViewport;
    const update = () => {
      const keyboardOffset = Math.max(
        0,
        window.innerHeight - vv.height - vv.offsetTop
      );
      setViewportBox({
        maxHeight: Math.round(vv.height * 0.92),
        bottomOffset: Math.round(keyboardOffset),
      });
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      setViewportBox(null);
    };
  }, [open]);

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
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="flex flex-col gap-0 overflow-hidden rounded-t-3xl border-border bg-card p-0 max-h-[92dvh] md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-full md:max-w-lg md:rounded-2xl md:bottom-6 md:border"
        style={
          viewportBox
            ? {
                maxHeight: `${viewportBox.maxHeight}px`,
                bottom:
                  viewportBox.bottomOffset > 0
                    ? `${viewportBox.bottomOffset}px`
                    : undefined,
              }
            : undefined
        }
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 mb-1 h-1 w-10 shrink-0 rounded-full bg-border md:hidden"
        />

        <SheetHeader className="shrink-0 flex flex-row items-center justify-between gap-2 px-4 pt-2 pb-3 border-b border-border space-y-0 text-left">
          <SheetTitle className="font-display text-base sm:text-lg truncate">
            Edit Transaction
          </SheetTitle>
          <SheetDescription className="sr-only">
            Update transaction details, duplicate, or delete this transaction.
          </SheetDescription>
          <div className="flex items-center gap-0.5 shrink-0">
            {transaction && !confirmingDelete && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Duplicate transaction"
                  title="Duplicate"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  onClick={handleDuplicate}
                  disabled={isBusy}
                >
                  <Copy aria-hidden="true" className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Delete transaction"
                  title="Delete"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  onClick={() => setConfirmingDelete(true)}
                  disabled={isBusy}
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </Button>
              </>
            )}
            <SheetClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </Button>
            </SheetClose>
          </div>
        </SheetHeader>

        {/* Inline delete confirmation */}
        <div
          className="accordion-grid shrink-0"
          data-open={confirmingDelete}
          aria-hidden={!confirmingDelete}
          inert={!confirmingDelete}
        >
          <div className="accordion-inner px-4 pt-3">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm">
              <span className="text-destructive font-medium text-xs sm:text-sm">
                Delete this transaction?
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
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
                  className="h-7 px-2.5 text-xs"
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
            compact
            showAllFields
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
      </SheetContent>
    </Sheet>
  );
}
