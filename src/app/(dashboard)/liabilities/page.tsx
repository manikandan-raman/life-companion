"use client";

import { useState } from "react";
import { Plus, Loader2, TrendingDown } from "lucide-react";
import { useForm, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { LIABILITY_COLOR_OPTIONS, DEFAULT_COLORS } from "@/lib/colors";
import { Header } from "@/components/layout/header";
import { LiabilityCard } from "@/components/finance/liability-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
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
  useLiabilities,
  useCreateLiability,
  useDeleteLiability,
  useAddLiabilityPayment,
} from "@/hooks/use-liabilities";
import { liabilitySchema } from "@/schemas/liability";
import { cn, formatCurrency } from "@/lib/utils";
import type { LiabilityType } from "@/types";

interface FormValues {
  name: string;
  type: LiabilityType;
  principalAmount: number;
  outstandingBalance: number;
  interestRate: number;
  emiAmount?: number | null;
  startDate: Date;
  endDate?: Date | null;
  notes?: string | null;
  color: string;
}

const colorOptions = LIABILITY_COLOR_OPTIONS;

const typeOptions: { value: LiabilityType; label: string }[] = [
  { value: "home_loan", label: "Home Loan" },
  { value: "personal_loan", label: "Personal Loan" },
  { value: "other", label: "Other Loan" },
];

export default function LiabilitiesPage() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [selectedLiabilityId, setSelectedLiabilityId] = useState<string | null>(
    null
  );
  const [deletingLiability, setDeletingLiability] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [principalPaid, setPrincipalPaid] = useState("");

  const { data: liabilities, isLoading } = useLiabilities();
  const createLiability = useCreateLiability();
  const deleteLiability = useDeleteLiability();
  const addPayment = useAddLiabilityPayment();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(liabilitySchema) as never,
    defaultValues: {
      name: "",
      type: "personal_loan",
      principalAmount: undefined,
      outstandingBalance: undefined,
      interestRate: 10,
      color: DEFAULT_COLORS.liability,
      startDate: new Date(),
    },
  });

  const selectedColor = watch("color");
  const selectedType = watch("type");

  const onSubmit: SubmitHandler<FormValues> = async (data) => {
    try {
      await createLiability.mutateAsync(data);
      toast.success("Liability created successfully");
      reset();
      setIsDialogOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create liability"
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingLiability) return;
    try {
      await deleteLiability.mutateAsync(deletingLiability.id);
      toast.success("Liability deleted successfully");
      setDeletingLiability(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete liability"
      );
    }
  };

  const handleAddPayment = async () => {
    if (!selectedLiabilityId || !paymentAmount) return;
    try {
      await addPayment.mutateAsync({
        liabilityId: selectedLiabilityId,
        data: {
          amount: parseFloat(paymentAmount),
          principalPaid: principalPaid ? parseFloat(principalPaid) : undefined,
          paymentDate: new Date(),
        },
      });
      toast.success("Payment recorded successfully");
      setIsPaymentDialogOpen(false);
      setSelectedLiabilityId(null);
      setPaymentAmount("");
      setPrincipalPaid("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to record payment"
      );
    }
  };

  const list = liabilities || [];
  const totalOutstanding = list.reduce(
    (sum, liability) => sum + parseFloat(String(liability.outstandingBalance)),
    0
  );
  const totalPrincipal = list.reduce(
    (sum, liability) => sum + parseFloat(String(liability.principalAmount)),
    0
  );
  const totalPaid = Math.max(0, totalPrincipal - totalOutstanding);
  const progressPct =
    totalPrincipal > 0 ? Math.min((totalPaid / totalPrincipal) * 100, 100) : 0;

  return (
    <div className="min-h-screen bg-background">
      <Header
        title="Liabilities"
        action={
          <div className="hidden md:flex items-center">
            <Button size="sm" onClick={() => setIsDialogOpen(true)}>
              <Plus aria-hidden="true" className="h-4 w-4 mr-1.5" />
              Add Loan
            </Button>
          </div>
        }
      />

      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        {/* Flat D08 Debt Hero with Payoff Progress */}
        <section className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total Outstanding
              </p>
              <p className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-destructive tabular-nums privacy-blur">
                {formatCurrency(totalOutstanding)}
              </p>
            </div>
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-secondary border border-border text-muted-foreground tabular-nums">
              {list.length} loan{list.length !== 1 ? "s" : ""}
            </span>
          </div>

          {totalPrincipal > 0 && (
            <div className="space-y-1.5">
              <Progress value={progressPct} className="h-2 [&>div]:bg-income" />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-mono tabular-nums privacy-blur">
                  {formatCurrency(totalPaid, { alwaysDecimals: false })} paid
                </span>
                <span className="font-mono tabular-nums">
                  {progressPct.toFixed(1)}% repaid
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
            <div className="space-y-0.5 min-w-0">
              <span className="text-xs text-muted-foreground">Principal</span>
              <p className="font-mono text-sm sm:text-base font-bold text-foreground tabular-nums truncate privacy-blur">
                {formatCurrency(totalPrincipal)}
              </p>
            </div>
            <div className="space-y-0.5 min-w-0 pl-4 border-l border-border">
              <span className="text-xs text-muted-foreground">Paid Off</span>
              <p className="font-mono text-sm sm:text-base font-bold text-income tabular-nums truncate privacy-blur">
                {formatCurrency(totalPaid)}
              </p>
            </div>
          </div>
        </section>

        {/* Liabilities Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Your Loans
            </h2>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[1, 2].map((i) => (
                <Skeleton key={i} className="h-32 rounded-2xl" />
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card py-12 px-4 text-center">
              <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4">
                <TrendingDown className="h-7 w-7 text-muted-foreground/60" />
              </div>
              <h3 className="font-semibold mb-1">No loans recorded</h3>
              <p className="text-sm text-muted-foreground mb-5 max-w-xs mx-auto">
                Add your home loan, personal loan, or other liabilities to track
                payoff progress.
              </p>
              <Button onClick={() => setIsDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-1.5" />
                Add Loan
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-list-stagger">
              {list.map((liability) => (
                <LiabilityCard
                  key={liability.id}
                  liability={liability}
                  onDelete={() =>
                    setDeletingLiability({
                      id: liability.id,
                      name: liability.name,
                    })
                  }
                  onAddPayment={() => {
                    setSelectedLiabilityId(liability.id);
                    setPaymentAmount(String(liability.emiAmount || ""));
                    setIsPaymentDialogOpen(true);
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* Mobile Floating Action Button (D08 Signal Blue) */}
        <Button
          size="lg"
          aria-label="Add loan"
          onClick={() => setIsDialogOpen(true)}
          className="md:hidden fixed right-4 bottom-24 h-14 w-14 rounded-full fab-modern z-30"
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>

      {/* Add Loan Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">Add New Loan</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="space-y-4 mt-2"
          >
            <div className="space-y-2">
              <Label htmlFor="loan-name">Loan Name</Label>
              <Input
                id="loan-name"
                placeholder="e.g., Home Loan - SBI"
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "loan-name-error" : undefined}
                {...register("name")}
                className={cn(errors.name && "border-destructive")}
              />
              {errors.name && (
                <p id="loan-name-error" role="alert" className="text-sm text-destructive">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="loan-type">Loan Type</Label>
              <Select
                value={selectedType}
                onValueChange={(v) => setValue("type", v as LiabilityType)}
              >
                <SelectTrigger id="loan-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {typeOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="loan-principal">Principal Amount</Label>
                <div className="relative">
                  <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id="loan-principal"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    placeholder="0.00"
                    className="pl-8 font-mono tabular-nums"
                    {...register("principalAmount", { valueAsNumber: true })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="loan-outstanding">Outstanding Balance</Label>
                <div className="relative">
                  <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id="loan-outstanding"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    placeholder="0.00"
                    className="pl-8 font-mono tabular-nums"
                    {...register("outstandingBalance", { valueAsNumber: true })}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="loan-interest-rate">Interest Rate (%)</Label>
                <Input
                  id="loan-interest-rate"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="10.5"
                  className="font-mono tabular-nums"
                  {...register("interestRate", { valueAsNumber: true })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="loan-emi-amount">EMI Amount</Label>
                <div className="relative">
                  <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id="loan-emi-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    placeholder="0.00"
                    className="pl-8 font-mono tabular-nums"
                    {...register("emiAmount", { valueAsNumber: true })}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="loan-start-date">Start Date</Label>
              <Input
                id="loan-start-date"
                type="date"
                className="appearance-none"
                {...register("startDate", { valueAsDate: true })}
              />
            </div>

            <div className="space-y-2">
              <Label id="loan-color-label">Color</Label>
              <div role="group" aria-labelledby="loan-color-label" className="flex flex-wrap gap-2">
                {colorOptions.map((color) => (
                  <button
                    key={color.value}
                    type="button"
                    aria-label={color.label}
                    aria-pressed={selectedColor === color.value}
                    onClick={() => setValue("color", color.value)}
                    className={cn(
                      "w-8 h-8 rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      selectedColor === color.value &&
                        "ring-2 ring-offset-2 ring-primary scale-110"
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
              disabled={createLiability.isPending}
            >
              {createLiability.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Loan"
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Record Payment Dialog */}
      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display">Record Payment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label htmlFor="paymentAmount">Payment Amount</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  ₹
                </span>
                <Input
                  id="paymentAmount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="pl-8 font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="principalPaid">Principal Paid (optional)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  ₹
                </span>
                <Input
                  id="principalPaid"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={principalPaid}
                  onChange={(e) => setPrincipalPaid(e.target.value)}
                  className="pl-8 font-mono tabular-nums"
                  placeholder="Leave blank if unknown"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                If provided, this reduces the outstanding balance.
              </p>
            </div>
            <Button
              className="w-full"
              onClick={handleAddPayment}
              disabled={addPayment.isPending}
            >
              {addPayment.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Recording...
                </>
              ) : (
                "Record Payment"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* In-App Delete Confirmation Dialog */}
      <Dialog
        open={!!deletingLiability}
        onOpenChange={(open) => !open && setDeletingLiability(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete loan?</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <span className="font-medium text-foreground">
                {deletingLiability?.name}
              </span>
              .
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingLiability(null)}
              disabled={deleteLiability.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleteLiability.isPending}
            >
              {deleteLiability.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
