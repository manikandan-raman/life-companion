"use client";

import { useState } from "react";
import { Plus, Loader2, TrendingUp, TrendingDown } from "lucide-react";
import { useForm, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ASSET_COLOR_OPTIONS, DEFAULT_COLORS } from "@/lib/colors";
import { Header } from "@/components/layout/header";
import { AssetCard } from "@/components/finance/asset-card";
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
  useAssets,
  useCreateAsset,
  useDeleteAsset,
  useAddAssetValuation,
} from "@/hooks/use-assets";
import { assetSchema } from "@/schemas/asset";
import { cn, formatCurrency } from "@/lib/utils";
import type { AssetType, AssetSubtype } from "@/types";

interface FormValues {
  name: string;
  type: AssetType;
  subtype: AssetSubtype;
  currentValue: number;
  purchaseValue: number;
  purchaseDate?: Date | null;
  maturityDate?: Date | null;
  interestRate?: number | null;
  notes?: string | null;
  color: string;
}

const colorOptions = ASSET_COLOR_OPTIONS;

const typeOptions: { value: AssetType; label: string }[] = [
  { value: "investment", label: "Investment" },
  { value: "fixed_deposit", label: "Fixed Deposit" },
  { value: "retirement", label: "Retirement" },
];

const subtypeOptions: Record<AssetType, { value: AssetSubtype; label: string }[]> = {
  investment: [
    { value: "mutual_fund", label: "Mutual Fund" },
    { value: "stock", label: "Stock" },
    { value: "etf", label: "ETF" },
    { value: "other", label: "Other" },
  ],
  fixed_deposit: [
    { value: "fd", label: "Fixed Deposit" },
    { value: "rd", label: "Recurring Deposit" },
    { value: "other", label: "Other" },
  ],
  retirement: [
    { value: "epf", label: "EPF" },
    { value: "ppf", label: "PPF" },
    { value: "nps", label: "NPS" },
    { value: "other", label: "Other" },
  ],
};

export default function AssetsPage() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isValueDialogOpen, setIsValueDialogOpen] = useState(false);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [deletingAsset, setDeletingAsset] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [newValue, setNewValue] = useState("");
  const [typeFilter, setTypeFilter] = useState<AssetType | "all">("all");

  const { data: assets, isLoading } = useAssets();
  const createAsset = useCreateAsset();
  const deleteAsset = useDeleteAsset();
  const addValuation = useAddAssetValuation();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(assetSchema) as never,
    defaultValues: {
      name: "",
      type: "investment",
      subtype: "mutual_fund",
      currentValue: undefined,
      purchaseValue: undefined,
      color: DEFAULT_COLORS.asset,
    },
  });

  const selectedColor = watch("color");
  const selectedType = watch("type");

  const onSubmit: SubmitHandler<FormValues> = async (data) => {
    try {
      await createAsset.mutateAsync(data);
      toast.success("Asset created successfully");
      reset();
      setIsDialogOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create asset"
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingAsset) return;
    try {
      await deleteAsset.mutateAsync(deletingAsset.id);
      toast.success("Asset deleted successfully");
      setDeletingAsset(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete asset"
      );
    }
  };

  const handleUpdateValue = async () => {
    if (!selectedAssetId || !newValue) return;
    try {
      await addValuation.mutateAsync({
        assetId: selectedAssetId,
        data: {
          value: parseFloat(newValue),
          valuationDate: new Date(),
        },
      });
      toast.success("Value updated successfully");
      setIsValueDialogOpen(false);
      setSelectedAssetId(null);
      setNewValue("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update value"
      );
    }
  };

  const list = assets || [];
  const filteredList =
    typeFilter === "all" ? list : list.filter((a) => a.type === typeFilter);

  const totalCurrentValue = list.reduce(
    (sum, asset) => sum + parseFloat(String(asset.currentValue)),
    0
  );
  const totalPurchaseValue = list.reduce(
    (sum, asset) => sum + parseFloat(String(asset.purchaseValue)),
    0
  );
  const totalReturns = totalCurrentValue - totalPurchaseValue;
  const totalReturnsPercentage =
    totalPurchaseValue > 0
      ? ((totalReturns / totalPurchaseValue) * 100).toFixed(1)
      : "0.0";

  return (
    <div className="min-h-screen bg-background">
      <Header
        title="Assets"
        action={
          <div className="hidden md:flex items-center">
            <Button size="sm" onClick={() => setIsDialogOpen(true)}>
              <Plus aria-hidden="true" className="h-4 w-4 mr-1.5" />
              Add Asset
            </Button>
          </div>
        }
      />

      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        {/* Flat D08 Portfolio Hero */}
        <section className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total Asset Value
              </p>
              <p className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-primary tabular-nums privacy-blur">
                {formatCurrency(totalCurrentValue)}
              </p>
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full font-mono tabular-nums privacy-blur",
                totalReturns >= 0
                  ? "bg-income/15 text-income"
                  : "bg-destructive/15 text-destructive"
              )}
            >
              {totalReturns >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
              {totalReturns >= 0 ? "+" : ""}
              {totalReturnsPercentage}%
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
            <div className="space-y-0.5 min-w-0">
              <span className="text-xs text-muted-foreground">Invested</span>
              <p className="font-mono text-sm sm:text-base font-bold text-foreground tabular-nums truncate privacy-blur">
                {formatCurrency(totalPurchaseValue)}
              </p>
            </div>
            <div className="space-y-0.5 min-w-0 pl-4 border-l border-border">
              <span className="text-xs text-muted-foreground">Total Return</span>
              <p
                className={cn(
                  "font-mono text-sm sm:text-base font-bold tabular-nums truncate privacy-blur",
                  totalReturns >= 0 ? "text-income" : "text-destructive"
                )}
              >
                {totalReturns >= 0 ? "+" : ""}
                {formatCurrency(totalReturns)}
              </p>
            </div>
          </div>
        </section>

        {/* Instant Type Filter Pills */}
        {list.length > 0 && (
          <div
            role="group"
            aria-label="Filter assets by type"
            className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar"
          >
            {(
              [
                { value: "all", label: `All (${list.length})` },
                ...typeOptions.map((o) => ({
                  value: o.value,
                  label: o.label,
                })),
              ] as Array<{ value: AssetType | "all"; label: string }>
            ).map((pill) => {
              const active = typeFilter === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTypeFilter(pill.value)}
                  className={cn(
                    "shrink-0 h-8 px-3.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap",
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-secondary"
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Assets Grid */}
        <section className="space-y-3">
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-24 rounded-2xl" />
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card py-12 px-4 text-center">
              <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4">
                <TrendingUp className="h-7 w-7 text-muted-foreground/60" />
              </div>
              <h3 className="font-semibold mb-1">No assets yet</h3>
              <p className="text-sm text-muted-foreground mb-5 max-w-xs mx-auto">
                Add your investments, FDs, or retirement funds to track net worth.
              </p>
              <Button onClick={() => setIsDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-1.5" />
                Add Asset
              </Button>
            </div>
          ) : filteredList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card py-10 text-center">
              <p className="text-sm text-muted-foreground">
                No assets in this category yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-list-stagger">
              {filteredList.map((asset) => (
                <AssetCard
                  key={asset.id}
                  asset={asset}
                  onDelete={() =>
                    setDeletingAsset({ id: asset.id, name: asset.name })
                  }
                  onUpdateValue={() => {
                    setSelectedAssetId(asset.id);
                    setNewValue(String(asset.currentValue));
                    setIsValueDialogOpen(true);
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* Mobile Floating Action Button (D08 Signal Blue) */}
        <Button
          size="lg"
          aria-label="Add asset"
          onClick={() => setIsDialogOpen(true)}
          className="md:hidden fixed right-4 bottom-24 h-14 w-14 rounded-full fab-modern z-30"
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>

      {/* Add Asset Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">Add New Asset</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="space-y-4 mt-2"
          >
            <div className="space-y-2">
              <Label htmlFor="asset-name">Asset Name</Label>
              <Input
                id="asset-name"
                placeholder="e.g., HDFC Flexi Cap Fund"
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "asset-name-error" : undefined}
                {...register("name")}
                className={cn(errors.name && "border-destructive")}
              />
              {errors.name && (
                <p id="asset-name-error" role="alert" className="text-sm text-destructive">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="asset-type">Asset Type</Label>
                <Select
                  value={selectedType}
                  onValueChange={(v) => {
                    setValue("type", v as AssetType);
                    const firstSubtype =
                      subtypeOptions[v as AssetType]?.[0]?.value;
                    if (firstSubtype) setValue("subtype", firstSubtype);
                  }}
                >
                  <SelectTrigger id="asset-type" className="w-full">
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

              <div className="space-y-2">
                <Label htmlFor="asset-subtype">Subtype</Label>
                <Select
                  value={watch("subtype")}
                  onValueChange={(v) => setValue("subtype", v as AssetSubtype)}
                >
                  <SelectTrigger id="asset-subtype" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {subtypeOptions[selectedType]?.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="asset-current-value">Current Value</Label>
                <div className="relative">
                  <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id="asset-current-value"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    placeholder="0.00"
                    className="pl-8 font-mono tabular-nums"
                    {...register("currentValue", { valueAsNumber: true })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="asset-purchase-value">Invested Amount</Label>
                <div className="relative">
                  <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id="asset-purchase-value"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    placeholder="0.00"
                    className="pl-8 font-mono tabular-nums"
                    {...register("purchaseValue", { valueAsNumber: true })}
                  />
                </div>
              </div>
            </div>

            {(selectedType === "fixed_deposit" ||
              selectedType === "retirement") && (
              <div className="space-y-2">
                <Label htmlFor="asset-interest-rate">Interest Rate (%)</Label>
                <Input
                  id="asset-interest-rate"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="7.5"
                  className="font-mono tabular-nums"
                  {...register("interestRate", { valueAsNumber: true })}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label id="asset-color-label">Color</Label>
              <div role="group" aria-labelledby="asset-color-label" className="flex flex-wrap gap-2">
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
              disabled={createAsset.isPending}
            >
              {createAsset.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Asset"
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Update Value Dialog */}
      <Dialog open={isValueDialogOpen} onOpenChange={setIsValueDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display">Update Asset Value</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label htmlFor="newValue">New Value</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  ₹
                </span>
                <Input
                  id="newValue"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  className="pl-8 font-mono tabular-nums"
                />
              </div>
            </div>
            <Button
              className="w-full"
              onClick={handleUpdateValue}
              disabled={addValuation.isPending}
            >
              {addValuation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                "Update Value"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* In-App Delete Confirmation Dialog */}
      <Dialog
        open={!!deletingAsset}
        onOpenChange={(open) => !open && setDeletingAsset(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete asset?</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <span className="font-medium text-foreground">
                {deletingAsset?.name}
              </span>
              .
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingAsset(null)}
              disabled={deleteAsset.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleteAsset.isPending}
            >
              {deleteAsset.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
