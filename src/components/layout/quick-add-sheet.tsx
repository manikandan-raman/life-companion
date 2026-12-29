"use client";

import { useEffect, useState } from "react";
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

interface ViewportBox {
  maxHeight: number;
  bottomOffset: number;
}

export function QuickAddSheet({ open, onOpenChange }: QuickAddSheetProps) {
  const createTransaction = useCreateTransaction();
  const [viewportBox, setViewportBox] = useState<ViewportBox | null>(null);

  // Track visualViewport so iOS Safari keeps the sheet cleanly above the OS keyboard
  // when users tap optional Description / Notes fields.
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
        <SheetHeader className="shrink-0 px-4 pt-2 pb-3 border-b border-border text-left">
          <SheetTitle className="font-display">Quick Add</SheetTitle>
          <SheetDescription className="text-xs">
            Tap amount, pick category, and save.
          </SheetDescription>
        </SheetHeader>
        <TransactionForm
          key={open ? "quick-add-open" : "quick-add-closed"}
          compact
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          isSubmitting={createTransaction.isPending}
          submitLabel="Add Transaction"
        />
      </SheetContent>
    </Sheet>
  );
}
