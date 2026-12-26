"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { startOfMonth, endOfMonth, parseISO, format, isValid, isToday, isYesterday } from "date-fns";
import {
  Plus,
  Search,
  X,
  TrendingUp,
  TrendingDown,
  Wallet,
  CalendarDays,
  Download,
  SlidersHorizontal,
} from "lucide-react";
import { Header } from "@/components/layout/header";
import { TransactionCard } from "@/components/finance/transaction-card";
import { EditTransactionDialog } from "@/components/finance/edit-transaction-dialog";
import { MonthPicker } from "@/components/finance/month-picker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useGroupedTransactions } from "@/hooks/use-transactions";
import { useAccounts, useCategories } from "@/hooks/use-accounts";
import { mapToTransactionWithRelations } from "@/lib/transaction-mappers";
import { buildCsv, downloadCsv } from "@/lib/csv";
import { cn, formatCurrency, formatDateToString } from "@/lib/utils";
import type { TransactionType, TransactionWithRelations } from "@/types";

const ALLOWED_TYPES: TransactionType[] = [
  "income",
  "needs",
  "wants",
  "savings",
  "investments",
];

function parseDateParam(value: string | null): Date | null {
  if (!value) return null;
  const parsed = parseISO(value);
  return isValid(parsed) ? parsed : null;
}

function formatGroupDateHeading(dateStr: string): string {
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  if (isToday(parsed)) return "Today";
  if (isYesterday(parsed)) return "Yesterday";
  return format(parsed, "EEE, d MMM");
}

export function TransactionsClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { data: accounts } = useAccounts();
  const { data: categories } = useCategories();

  // Initialize filter state from URL query params so reload/Back preserves view
  const initialMonth = useMemo(() => {
    const raw = searchParams.get("month");
    if (raw && /^\d{4}-\d{2}$/.test(raw)) {
      const parsed = parseISO(`${raw}-01`);
      if (isValid(parsed)) return parsed;
    }
    return new Date();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [currentDate, setCurrentDate] = useState<Date>(initialMonth);
  const [customFrom, setCustomFrom] = useState<string>(
    () => (parseDateParam(searchParams.get("from")) ? searchParams.get("from")! : "")
  );
  const [customTo, setCustomTo] = useState<string>(
    () => (parseDateParam(searchParams.get("to")) ? searchParams.get("to")! : "")
  );
  const [showAdvanced, setShowAdvanced] = useState<boolean>(
    () =>
      Boolean(
        searchParams.get("account") ||
          searchParams.get("category") ||
          searchParams.get("subCategory") ||
          searchParams.get("from") ||
          searchParams.get("to")
      )
  );
  const [editingTransaction, setEditingTransaction] =
    useState<TransactionWithRelations | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>(
    () => searchParams.get("q") ?? ""
  );
  const [debouncedSearch, setDebouncedSearch] = useState<string>(
    () => searchParams.get("q") ?? ""
  );
  const [transactionType, setTransactionType] = useState<TransactionType | "all">(
    () => {
      const raw = searchParams.get("type");
      return raw && ALLOWED_TYPES.includes(raw as TransactionType)
        ? (raw as TransactionType)
        : "all";
    }
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    () => searchParams.get("account") ?? "all"
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => searchParams.get("category") ?? "all"
  );
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState<string>(
    () => searchParams.get("subCategory") ?? "all"
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">(() =>
    searchParams.get("sort") === "asc" ? "asc" : "desc"
  );
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const selectedCategory = categories?.find((c) => c.id === selectedCategoryId);
  const subCategoriesForCategory = selectedCategory?.subCategories || [];

  // Compute effective date range (custom overrides MonthPicker when both are valid)
  const parsedFrom = parseDateParam(customFrom);
  const parsedTo = parseDateParam(customTo);
  const isCustomRange = Boolean(parsedFrom && parsedTo && parsedFrom <= parsedTo);
  const startDate = isCustomRange ? parsedFrom! : startOfMonth(currentDate);
  const endDate = isCustomRange ? parsedTo! : endOfMonth(currentDate);

  // Debounce search using useEffect
  useEffect(() => {
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }
    debounceTimeoutRef.current = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);

    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [searchQuery]);

  // Sync active filters to URL query params
  useEffect(() => {
    const params = new URLSearchParams();
    const monthStr = format(currentDate, "yyyy-MM");
    if (isCustomRange) {
      params.set("from", customFrom);
      params.set("to", customTo);
    } else if (monthStr !== format(new Date(), "yyyy-MM")) {
      params.set("month", monthStr);
    }
    if (transactionType !== "all") params.set("type", transactionType);
    if (selectedAccountId !== "all") params.set("account", selectedAccountId);
    if (selectedCategoryId !== "all") params.set("category", selectedCategoryId);
    if (selectedSubCategoryId !== "all")
      params.set("subCategory", selectedSubCategoryId);
    if (debouncedSearch) params.set("q", debouncedSearch);
    if (sortOrder !== "desc") params.set("sort", sortOrder);

    const qs = params.toString();
    const nextUrl = qs ? `${pathname}?${qs}` : pathname;
    const currentQs = searchParams.toString();
    if (qs !== currentQs) {
      router.replace(nextUrl, { scroll: false });
    }
  }, [
    currentDate,
    isCustomRange,
    customFrom,
    customTo,
    transactionType,
    selectedAccountId,
    selectedCategoryId,
    selectedSubCategoryId,
    debouncedSearch,
    sortOrder,
    pathname,
    router,
    searchParams,
  ]);

  const handleCategoryFilterChange = (value: string) => {
    setSelectedCategoryId(value);
    setSelectedSubCategoryId("all");
  };

  // Fetch grouped transactions from server (all filtering/sorting done server-side)
  const { data, isLoading } = useGroupedTransactions({
    startDate,
    endDate,
    type: transactionType === "all" ? undefined : transactionType,
    accountId: selectedAccountId === "all" ? undefined : selectedAccountId,
    categoryId: selectedCategoryId === "all" ? undefined : selectedCategoryId,
    subCategoryId:
      selectedSubCategoryId === "all" ? undefined : selectedSubCategoryId,
    search: debouncedSearch || undefined,
    sortOrder,
  });

  const groups = data?.groups || [];
  const totalTransactions = data?.total || 0;

  // Calculate summary stats in integer paise to avoid floating-point drift
  const summaryPaise = groups.reduce(
    (acc, group) => {
      group.transactions.forEach((t) => {
        const amount =
          typeof t.amount === "string" ? parseFloat(t.amount) : t.amount;
        const paise = Number.isFinite(amount) ? Math.round(amount * 100) : 0;
        if (t.type === "income") {
          acc.income += paise;
        } else {
          acc.expense += paise;
        }
      });
      return acc;
    },
    { income: 0, expense: 0 }
  );
  const summary = {
    income: summaryPaise.income / 100,
    expense: summaryPaise.expense / 100,
    balance: (summaryPaise.income - summaryPaise.expense) / 100,
  };

  const hasActiveFilters =
    transactionType !== "all" ||
    selectedAccountId !== "all" ||
    selectedCategoryId !== "all" ||
    selectedSubCategoryId !== "all" ||
    isCustomRange ||
    Boolean(debouncedSearch);

  const clearFilters = () => {
    setTransactionType("all");
    setSelectedAccountId("all");
    setSelectedCategoryId("all");
    setSelectedSubCategoryId("all");
    setCustomFrom("");
    setCustomTo("");
    setSearchQuery("");
    setDebouncedSearch("");
  };

  const handleExportCsv = () => {
    const flatTransactions = groups.flatMap((g) => g.transactions);
    if (flatTransactions.length === 0) return;

    const headers = [
      "Date",
      "Type",
      "Category",
      "Sub-category",
      "Account",
      "Description",
      "Notes",
      "Amount (INR)",
    ];
    const rows = flatTransactions.map((t) => [
      t.transactionDate,
      t.type,
      t.category?.name ?? "",
      t.subCategory?.name ?? "",
      t.account?.name ?? "",
      t.description ?? "",
      t.notes ?? "",
      Number(t.amount).toFixed(2),
    ]);
    const label = `${formatDateToString(startDate)}_to_${formatDateToString(endDate)}`;
    downloadCsv(`mkdigi-transactions-${label}.csv`, buildCsv(headers, rows));
  };

  const activeAccountName = accounts?.find((a) => a.id === selectedAccountId)?.name;
  const activeSubCategoryName = subCategoriesForCategory.find(
    (s) => s.id === selectedSubCategoryId
  )?.name;

  return (
    <div className="min-h-screen">
      <Header
        title="Transactions"
        action={
          <div className="hidden md:flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={isLoading || totalTransactions === 0}
            >
              <Download aria-hidden="true" className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
            <Link href="/transactions/new">
              <Button size="sm">
                <Plus aria-hidden="true" className="h-4 w-4 mr-2" />
                Add Transaction
              </Button>
            </Link>
          </div>
        }
      />

      <div className="px-4 py-6 md:px-6 space-y-5 max-w-4xl mx-auto">
        {/* Primary Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <MonthPicker
            value={currentDate}
            onChange={(d) => {
              setCurrentDate(d);
              setCustomFrom("");
              setCustomTo("");
            }}
            ariaLabel="Filter by month"
          />

          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
            />
            <Input
              aria-label="Search transactions"
              placeholder="Search transactions..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select
            value={transactionType}
            onValueChange={(value) =>
              setTransactionType(value as TransactionType | "all")
            }
          >
            <SelectTrigger
              aria-label="Filter by transaction type"
              className="w-full sm:w-32.5"
            >
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="needs">Needs</SelectItem>
              <SelectItem value="wants">Wants</SelectItem>
              <SelectItem value="savings">Savings</SelectItem>
              <SelectItem value="investments">Investments</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={sortOrder}
            onValueChange={(value) => setSortOrder(value as "asc" | "desc")}
          >
            <SelectTrigger
              aria-label="Sort transactions"
              className="w-full sm:w-32.5"
            >
              <SelectValue placeholder="Sort Order" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="desc">Newest First</SelectItem>
              <SelectItem value="asc">Oldest First</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant={showAdvanced ? "secondary" : "outline"}
            size="icon"
            aria-label="Toggle more filters"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="shrink-0 w-full sm:w-9"
          >
            <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
            <span className="sm:hidden ml-2">More Filters</span>
          </Button>
        </div>

        {/* Advanced Filters (smooth CSS grid-rows accordion) */}
        <div
          className="accordion-grid"
          data-open={showAdvanced}
          aria-hidden={!showAdvanced}
          inert={!showAdvanced}
        >
          <div className="accordion-inner">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 p-3.5 rounded-xl bg-muted/30 border border-border/50">
            <div className="space-y-1.5">
              <Label htmlFor="filter-account" className="text-xs text-muted-foreground">
                Account
              </Label>
              <Select
                value={selectedAccountId}
                onValueChange={setSelectedAccountId}
              >
                <SelectTrigger id="filter-account" className="w-full">
                  <SelectValue placeholder="All Accounts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Accounts</SelectItem>
                  {accounts?.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-category" className="text-xs text-muted-foreground">
                Category
              </Label>
              <Select
                value={selectedCategoryId}
                onValueChange={handleCategoryFilterChange}
              >
                <SelectTrigger id="filter-category" className="w-full">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories?.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-sub-category" className="text-xs text-muted-foreground">
                Sub-category
              </Label>
              <Select
                value={selectedSubCategoryId}
                onValueChange={setSelectedSubCategoryId}
                disabled={
                  selectedCategoryId === "all" ||
                  subCategoriesForCategory.length === 0
                }
              >
                <SelectTrigger id="filter-sub-category" className="w-full">
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {subCategoriesForCategory.map((sub) => (
                    <SelectItem key={sub.id} value={sub.id}>
                      {sub.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-date-from" className="text-xs text-muted-foreground">
                From
              </Label>
              <Input
                id="filter-date-from"
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="appearance-none"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-date-to" className="text-xs text-muted-foreground">
                To
              </Label>
              <Input
                id="filter-date-to"
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="appearance-none"
                tabIndex={showAdvanced ? 0 : -1}
              />
            </div>
            </div>
          </div>
        </div>

        {/* Active Filters */}
        {hasActiveFilters && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-muted-foreground">Filters:</span>
            {isCustomRange && (
              <Badge variant="secondary" className="gap-1 pl-2 pr-1 h-6 animate-chip-in">
                <span>
                  {customFrom} → {customTo}
                </span>
                <button
                  type="button"
                  aria-label="Remove date range filter"
                  onClick={() => {
                    setCustomFrom("");
                    setCustomTo("");
                  }}
                  className="ml-1 hover:bg-muted rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {transactionType !== "all" && (
              <Badge variant="secondary" className="gap-1 pl-2 pr-1 h-6 animate-chip-in">
                <span className="capitalize">{transactionType}</span>
                <button
                  type="button"
                  aria-label={`Remove ${transactionType} filter`}
                  onClick={() => setTransactionType("all")}
                  className="ml-1 hover:bg-muted rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {selectedAccountId !== "all" && (
              <Badge variant="secondary" className="gap-1 pl-2 pr-1 h-6 animate-chip-in">
                <span>{activeAccountName || "Account"}</span>
                <button
                  type="button"
                  aria-label="Remove account filter"
                  onClick={() => setSelectedAccountId("all")}
                  className="ml-1 hover:bg-muted rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {selectedCategoryId !== "all" && (
              <Badge variant="secondary" className="gap-1 pl-2 pr-1 h-6 animate-chip-in">
                <span>{selectedCategory?.name || "Category"}</span>
                <button
                  type="button"
                  aria-label="Remove category filter"
                  onClick={() => handleCategoryFilterChange("all")}
                  className="ml-1 hover:bg-muted rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {selectedSubCategoryId !== "all" && (
              <Badge variant="secondary" className="gap-1 pl-2 pr-1 h-6 animate-chip-in">
                <span>{activeSubCategoryName || "Sub-category"}</span>
                <button
                  type="button"
                  aria-label="Remove sub-category filter"
                  onClick={() => setSelectedSubCategoryId("all")}
                  className="ml-1 hover:bg-muted rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {debouncedSearch && (
              <Badge variant="secondary" className="gap-1 pl-2 pr-1 h-6 animate-chip-in">
                <span>&quot;{debouncedSearch}&quot;</span>
                <button
                  type="button"
                  aria-label="Remove search filter"
                  onClick={() => {
                    setSearchQuery("");
                    setDebouncedSearch("");
                  }}
                  className="ml-1 hover:bg-muted rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
            >
              Clear all
            </button>
          </div>
        )}

        {/* Summary Strip */}
        {!isLoading && totalTransactions > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-2.5 p-2.5 sm:p-3 rounded-xl bg-income/5 border border-income/10 min-w-0">
              <div className="hidden sm:flex items-center justify-center w-8 h-8 rounded-lg bg-income/15 shrink-0">
                <TrendingUp className="h-4 w-4 text-income" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground font-medium truncate">
                  Income
                </p>
                <p className="text-xs sm:text-sm font-semibold text-income tabular-nums truncate privacy-blur">
                  <span className="sm:hidden">
                    {formatCurrency(summary.income, { alwaysDecimals: false })}
                  </span>
                  <span className="hidden sm:inline">
                    {formatCurrency(summary.income)}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-2.5 p-2.5 sm:p-3 rounded-xl bg-destructive/5 border border-destructive/10 min-w-0">
              <div className="hidden sm:flex items-center justify-center w-8 h-8 rounded-lg bg-destructive/15 shrink-0">
                <TrendingDown className="h-4 w-4 text-destructive" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground font-medium truncate">
                  Expenses
                </p>
                <p className="text-xs sm:text-sm font-semibold text-destructive tabular-nums truncate privacy-blur">
                  <span className="sm:hidden">
                    {formatCurrency(summary.expense, { alwaysDecimals: false })}
                  </span>
                  <span className="hidden sm:inline">
                    {formatCurrency(summary.expense)}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-2.5 p-2.5 sm:p-3 rounded-xl bg-primary/5 border border-primary/10 min-w-0">
              <div className="hidden sm:flex items-center justify-center w-8 h-8 rounded-lg bg-primary/15 shrink-0">
                <Wallet className="h-4 w-4 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground font-medium truncate">
                  Balance
                </p>
                <p
                  className={cn(
                    "text-xs sm:text-sm font-semibold tabular-nums truncate privacy-blur",
                    summary.balance >= 0 ? "text-income" : "text-destructive"
                  )}
                >
                  {summary.balance >= 0 ? "" : "-"}
                  <span className="sm:hidden">
                    {formatCurrency(Math.abs(summary.balance), {
                      alwaysDecimals: false,
                    })}
                  </span>
                  <span className="hidden sm:inline">
                    {formatCurrency(Math.abs(summary.balance))}
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Transaction Count & Mobile CSV export */}
        {!isLoading && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {totalTransactions} transaction
              {totalTransactions !== 1 ? "s" : ""} found
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="md:hidden h-8 px-2 text-muted-foreground"
              onClick={handleExportCsv}
              disabled={totalTransactions === 0}
            >
              <Download aria-hidden="true" className="h-4 w-4 mr-1.5" />
              Export CSV
            </Button>
          </div>
        )}

        {/* Transaction Groups - data comes pre-grouped from server */}
        {isLoading ? (
          <div className="space-y-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-3">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
              </div>
            ))}
          </div>
        ) : groups.length === 0 ? (
          <Card className="border-dashed border-2">
            <CardContent className="py-12 text-center">
              <div className="flex justify-center mb-4">
                <div className="w-16 h-16 rounded-2xl bg-muted/50 flex items-center justify-center">
                  <CalendarDays className="h-8 w-8 text-muted-foreground/50" />
                </div>
              </div>
              <h3 className="font-medium mb-1">
                {hasActiveFilters
                  ? "No matching transactions"
                  : "No transactions yet"}
              </h3>
              <p className="text-sm text-muted-foreground mb-6 max-w-xs mx-auto">
                {hasActiveFilters
                  ? "Try adjusting or clearing your active filters"
                  : "Start tracking your finances by adding your first transaction"}
              </p>
              <div className="flex items-center justify-center gap-3">
                {hasActiveFilters && (
                  <Button variant="outline" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )}
                <Link href="/transactions/new">
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Transaction
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {groups.map(({ date, transactions }, groupIndex) => {
              const dayNetPaise = transactions.reduce((acc, t) => {
                const amt =
                  typeof t.amount === "string" ? parseFloat(t.amount) : t.amount;
                const paise = Number.isFinite(amt) ? Math.round(amt * 100) : 0;
                return t.type === "income" ? acc + paise : acc - paise;
              }, 0);
              const dayNet = dayNetPaise / 100;

              return (
                <div
                  key={date}
                  className="space-y-2"
                  style={{
                    animation: `slideUp 0.3s ease-out ${groupIndex * 0.05}s both`,
                  }}
                >
                  {/* Sticky Date Header with Daily Subtotal */}
                  <div className="sticky top-[61px] md:top-[57px] z-10 -mx-1 px-1 py-1.5 bg-background/90 backdrop-blur-md flex items-center justify-between border-b border-border/30">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {formatGroupDateHeading(date)}
                    </span>
                    <span
                      className={cn(
                        "text-xs font-semibold tabular-nums privacy-blur",
                        dayNet >= 0 ? "text-income" : "text-muted-foreground"
                      )}
                    >
                      {dayNet >= 0 ? "+" : "-"}
                      {formatCurrency(Math.abs(dayNet))}
                    </span>
                  </div>

                  {/* Transaction Cards */}
                  <div className="space-y-2">
                    {transactions.map((transaction, index) => {
                      const mapped = mapToTransactionWithRelations(transaction);
                      return (
                        <div
                          key={transaction.id}
                          style={{
                            animation: `slideUp 0.3s ease-out ${
                              groupIndex * 0.05 + index * 0.03
                            }s both`,
                          }}
                        >
                          <TransactionCard
                            transaction={mapped}
                            onClick={() => setEditingTransaction(mapped)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <EditTransactionDialog
        transaction={editingTransaction}
        open={!!editingTransaction}
        onOpenChange={(open) => !open && setEditingTransaction(null)}
      />
    </div>
  );
}
