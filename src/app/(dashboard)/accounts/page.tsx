"use client";

import { useState } from "react";
import { Plus, Loader2, Wallet, Landmark, CreditCard, Banknote } from "lucide-react";
import { useForm, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ACCOUNT_COLOR_OPTIONS, DEFAULT_COLORS } from "@/lib/colors";
import { Header } from "@/components/layout/header";
import { AccountCard } from "@/components/finance/account-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useAccounts,
  useCreateAccount,
  useDeleteAccount,
  useUpdateAccount,
} from "@/hooks/use-accounts";
import { accountSchema } from "@/schemas/account";
import { cn, formatCurrency } from "@/lib/utils";

interface FormValues {
  name: string;
  type: "bank" | "cash" | "credit_card";
  balance: number;
  color: string;
  icon: string;
  isDefault: boolean;
}

const colorOptions = ACCOUNT_COLOR_OPTIONS;

export default function AccountsPage() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const { data: accounts, isLoading } = useAccounts();
  const createAccount = useCreateAccount();
  const deleteAccount = useDeleteAccount();
  const updateAccount = useUpdateAccount();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(accountSchema) as never,
    defaultValues: {
      name: "",
      type: "bank",
      balance: undefined,
      color: DEFAULT_COLORS.account,
      icon: "wallet",
      isDefault: false,
    },
  });

  const selectedColor = watch("color");
  const selectedType = watch("type");

  const onSubmit: SubmitHandler<FormValues> = async (data) => {
    try {
      await createAccount.mutateAsync(data);
      toast.success("Account created successfully");
      reset();
      setIsDialogOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create account"
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingAccount) return;
    try {
      await deleteAccount.mutateAsync(deletingAccount.id);
      toast.success("Account deleted successfully");
      setDeletingAccount(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete account"
      );
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      await updateAccount.mutateAsync({ id, data: { isDefault: true } });
      toast.success("Default account updated");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to set default account"
      );
    }
  };

  const list = accounts || [];
  const totalBalance = list.reduce(
    (sum, acc) => sum + parseFloat(String(acc.currentBalance)),
    0
  );
  const bankTotal = list
    .filter((a) => a.type === "bank")
    .reduce((sum, acc) => sum + parseFloat(String(acc.currentBalance)), 0);
  const cashTotal = list
    .filter((a) => a.type === "cash")
    .reduce((sum, acc) => sum + parseFloat(String(acc.currentBalance)), 0);
  const cardTotal = list
    .filter((a) => a.type === "credit_card")
    .reduce((sum, acc) => sum + parseFloat(String(acc.currentBalance)), 0);

  return (
    <div className="min-h-screen bg-background">
      <Header
        title="Accounts"
        action={
          <div className="hidden md:flex items-center">
            <Button size="sm" onClick={() => setIsDialogOpen(true)}>
              <Plus aria-hidden="true" className="h-4 w-4 mr-1.5" />
              Add Account
            </Button>
          </div>
        }
      />

      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        {/* Flat D08 Balance Hero with Type Breakdown */}
        <section className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total Balance
              </p>
              <p
                className={cn(
                  "font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums privacy-blur",
                  totalBalance >= 0 ? "text-primary" : "text-destructive"
                )}
              >
                {formatCurrency(totalBalance)}
              </p>
            </div>
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-secondary border border-border text-muted-foreground tabular-nums">
              {list.length} account{list.length !== 1 ? "s" : ""}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-border">
            <div className="space-y-0.5 min-w-0">
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Landmark className="h-3 w-3 shrink-0" />
                Bank
              </span>
              <p className="font-mono text-xs sm:text-sm font-bold text-foreground tabular-nums truncate privacy-blur">
                {formatCurrency(bankTotal, { alwaysDecimals: false })}
              </p>
            </div>
            <div className="space-y-0.5 min-w-0 pl-3 border-l border-border">
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Banknote className="h-3 w-3 shrink-0" />
                Cash
              </span>
              <p className="font-mono text-xs sm:text-sm font-bold text-foreground tabular-nums truncate privacy-blur">
                {formatCurrency(cashTotal, { alwaysDecimals: false })}
              </p>
            </div>
            <div className="space-y-0.5 min-w-0 pl-3 border-l border-border">
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <CreditCard className="h-3 w-3 shrink-0" />
                Cards
              </span>
              <p className="font-mono text-xs sm:text-sm font-bold text-foreground tabular-nums truncate privacy-blur">
                {formatCurrency(cardTotal, { alwaysDecimals: false })}
              </p>
            </div>
          </div>
        </section>

        {/* Accounts Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Your Accounts
            </h2>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-20 rounded-2xl" />
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card py-12 px-4 text-center">
              <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4">
                <Wallet className="h-7 w-7 text-muted-foreground/60" />
              </div>
              <h3 className="font-semibold mb-1">No accounts yet</h3>
              <p className="text-sm text-muted-foreground mb-5 max-w-xs mx-auto">
                Add your first bank, cash, or credit card account to track
                balances accurately.
              </p>
              <Button onClick={() => setIsDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-1.5" />
                Add Account
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-list-stagger">
              {list.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  onDelete={() =>
                    setDeletingAccount({ id: account.id, name: account.name })
                  }
                  onSetDefault={() => handleSetDefault(account.id)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Mobile Floating Action Button (D08 Signal Blue) */}
        <Button
          size="lg"
          aria-label="Add account"
          onClick={() => setIsDialogOpen(true)}
          className="md:hidden fixed right-4 bottom-24 h-14 w-14 rounded-full fab-modern z-30"
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>

      {/* Add Account Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">Add New Account</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label htmlFor="account-name">Account Name</Label>
              <Input
                id="account-name"
                placeholder="e.g., HDFC Bank"
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "account-name-error" : undefined}
                {...register("name")}
                className={cn(errors.name && "border-destructive")}
              />
              {errors.name && (
                <p id="account-name-error" role="alert" className="text-sm text-destructive">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="account-type">Account Type</Label>
              <Select
                value={selectedType}
                onValueChange={(v) => setValue("type", v as FormValues["type"])}
              >
                <SelectTrigger id="account-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank">Bank Account</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="credit_card">Credit Card</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="account-balance">Initial Balance</Label>
              <div className="relative">
                <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  ₹
                </span>
                <Input
                  id="account-balance"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="0.00"
                  className="pl-8 font-mono tabular-nums"
                  {...register("balance", { valueAsNumber: true })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label id="account-color-label">Color</Label>
              <div role="group" aria-labelledby="account-color-label" className="flex flex-wrap gap-2">
                {colorOptions.map((color) => (
                  <button
                    key={color.value}
                    type="button"
                    aria-label={color.label}
                    aria-pressed={selectedColor === color.value}
                    onClick={() => setValue("color", color.value)}
                    className={cn(
                      "w-8 h-8 rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      selectedColor === color.value && "ring-2 ring-offset-2 ring-primary scale-110"
                    )}
                    style={{ backgroundColor: color.value }}
                    title={color.label}
                  />
                ))}
              </div>
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={createAccount.isPending}
            >
              {createAccount.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Account"
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* In-App Delete Confirmation Dialog */}
      <Dialog
        open={!!deletingAccount}
        onOpenChange={(open) => !open && setDeletingAccount(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete account?</DialogTitle>
            <DialogDescription>
              This will delete{" "}
              <span className="font-medium text-foreground">
                {deletingAccount?.name}
              </span>
              . Existing transactions linked to it may be affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingAccount(null)}
              disabled={deleteAccount.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleteAccount.isPending}
            >
              {deleteAccount.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
