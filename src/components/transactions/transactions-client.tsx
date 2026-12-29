"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  startOfMonth,
  endOfMonth,
  parseISO,
  format,
  isValid,
  isToday,
  isYesterday,
} from "date-fns";
import {
  Plus,
  Search,
  X,
  CalendarDays,
  Download,
  SlidersHorizontal,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { Header } from "@/components/layout/header";
import { TransactionCard } from "@/components/finance/transaction-card";
import { EditTransactionDialog } from "@/components/finance/edit-transaction-dialog";
import { MonthPicker } from "@/components/finance/month-picker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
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

const TYPE_PILLS: Array<{ value: TransactionType | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "income", label: "Income" },
  { value: "needs", label: "Needs" },
  { value: "wants", label: "Wants" },
  { value: "savings", label: "Savings" },
  { value: "investments", label: "Invest" },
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

function toPaise(raw: string | number): number {
  const num = typeof raw === "string" ? parseFloat(raw) : raw;
  return Number.isFinite(num) ? Math.round(num * 100) : 0;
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
  const [customFrom, setCustomFrom] = useState<string>(() =>
    parseDateParam(searchParams.get("from")) ? searchParams.get("from")! : ""
  );
  const [customTo, setCustomTo] = useState<string>(() =>
    parseDateParam(searchParams.get("to")) ? searchParams.get("to")! : ""
  );
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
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

  // Debounce search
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

  const groups = useMemo(() => data?.groups ?? [], [data?.groups]);
  const totalTransactions = data?.total || 0;

  // Compute summary stats + daily stats (in integer paise) & peak spend day for mini bars
  const { summary, groupMeta, maxDayExpensePaise } = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    let peakExpense = 0;
    const meta = new Map<string, { net: number; expensePaise: number }>();

    for (const group of groups) {
      let dayIncome = 0;
      let dayExpense = 0;
      for (const t of group.transactions) {
        const paise = toPaise(t.amount);
        if (t.type === "income") {
          dayIncome += paise;
        } else {
          dayExpense += paise;
        }
      }
      totalIncome += dayIncome;
      totalExpense += dayExpense;
      if (dayExpense > peakExpense) peakExpense = dayExpense;
      meta.set(group.date, {
        net: (dayIncome - dayExpense) / 100,
        expensePaise: dayExpense,
      });
    }

    return {
      summary: {
        income: totalIncome / 100,
        expense: totalExpense / 100,
        balance: (totalIncome - totalExpense) / 100,
      },
      groupMeta: meta,
      maxDayExpensePaise: peakExpense,
    };
  }, [groups]);

  const spentRatio =
    summary.income > 0 ? Math.min((summary.expense / summary.income) * 100, 100) : 0;
  const isOverIncome = summary.income > 0 && summary.expense > summary.income;

  const secondaryFilterCount =
    (selectedAccountId !== "all" ? 1 : 0) +
    (selectedCategoryId !== "all" ? 1 : 0) +
    (selectedSubCategoryId !== "all" ? 1 : 0) +
    (isCustomRange ? 1 : 0) +
    (sortOrder !== "desc" ? 1 : 0);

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
    setSortOrder("desc");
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

  // Shared filter form controls (rendered inside mobile Sheet and desktop side rail)
  const renderFilterControls = (idPrefix: string) => (
    <div className="space-y-3.5">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-sort`} className="text-xs text-muted-foreground">
          Sort Order
        </Label>
        <Select
          value={sortOrder}
          onValueChange={(value) => setSortOrder(value as "asc" | "desc")}
        >
          <SelectTrigger id={`${idPrefix}-sort`} className="w-full">
            <SelectValue placeholder="Sort Order" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="desc">Newest First</SelectItem>
            <SelectItem value="asc">Oldest First</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-account`} className="text-xs text-muted-foreground">
          Account
        </Label>
        <Select value={selectedAccountId} onValueChange={setSelectedAccountId}>
          <SelectTrigger id={`${idPrefix}-account`} className="w-full">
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
        <Label htmlFor={`${idPrefix}-category`} className="text-xs text-muted-foreground">
          Category
        </Label>
        <Select
          value={selectedCategoryId}
          onValueChange={handleCategoryFilterChange}
        >
          <SelectTrigger id={`${idPrefix}-category`} className="w-full">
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
        <Label htmlFor={`${idPrefix}-sub-category`} className="text-xs text-muted-foreground">
          Sub-category
        </Label>
        <Select
          value={selectedSubCategoryId}
          onValueChange={setSelectedSubCategoryId}
          disabled={
            selectedCategoryId === "all" || subCategoriesForCategory.length === 0
          }
        >
          <SelectTrigger id={`${idPrefix}-sub-category`} className="w-full">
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

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-date-from`} className="text-xs text-muted-foreground">
            From
          </Label>
          <Input
            id={`${idPrefix}-date-from`}
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            className="appearance-none text-xs"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-date-to`} className="text-xs text-muted-foreground">
            To
          </Label>
          <Input
            id={`${idPrefix}-date-to`}
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            className="appearance-none text-xs"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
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
              <Download aria-hidden="true" className="h-4 w-4 mr-1.5" />
              Export CSV
            </Button>
            <Link href="/transactions/new">
              <Button size="sm">
                <Plus aria-hidden="true" className="h-4 w-4 mr-1.5" />
                Add Transaction
              </Button>
            </Link>
          </div>
        }
      />

      <div className="px-4 py-5 md:px-6 max-w-6xl mx-auto">
        <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
          {/* MAIN LEDGER COLUMN */}
          <div className="lg:col-span-8 space-y-4">
            {/* Mobile Month Picker */}
            <div className="flex justify-center lg:hidden">
              <MonthPicker
                value={currentDate}
                onChange={(d) => {
                  setCurrentDate(d);
                  setCustomFrom("");
                  setCustomTo("");
                }}
                ariaLabel="Filter by month"
              />
            </div>

            {/* Compact Search + Mobile Filter Trigger Row */}
            <div className="flex items-center gap-2">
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
                  className="pl-9 pr-8 bg-card border-border"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery("");
                      setDebouncedSearch("");
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <Button
                type="button"
                variant={secondaryFilterCount > 0 ? "secondary" : "outline"}
                onClick={() => setFilterSheetOpen(true)}
                aria-label="Open filters"
                className={cn(
                  "lg:hidden shrink-0 h-9 px-3 gap-1.5 border-border bg-card",
                  secondaryFilterCount > 0 && "border-primary/40 text-foreground"
                )}
              >
                <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
                {secondaryFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold tabular-nums">
                    {secondaryFilterCount}
                  </span>
                )}
              </Button>
            </div>

            {/* 1-Tap Horizontal Type Pill Strip */}
            <div
              role="group"
              aria-label="Filter by transaction type"
              className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5"
            >
              {TYPE_PILLS.map((pill) => {
                const isActive = transactionType === pill.value;
                return (
                  <button
                    key={pill.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setTransactionType(pill.value)}
                    className={cn(
                      "shrink-0 h-8 px-3.5 rounded-full text-xs font-semibold transition-colors border whitespace-nowrap",
                      isActive
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-secondary"
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Active Filter Chips (secondary filters + search) */}
            {(isCustomRange ||
              selectedAccountId !== "all" ||
              selectedCategoryId !== "all" ||
              selectedSubCategoryId !== "all" ||
              debouncedSearch) && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {isCustomRange && (
                  <Badge variant="secondary" className="gap-1 pl-2 pr-1 h-6 animate-chip-in">
                    <span className="font-mono text-[11px]">
                      {customFrom} → {customTo}
                    </span>
                    <button
                      type="button"
                      aria-label="Remove date range filter"
                      onClick={() => {
                        setCustomFrom("");
                        setCustomTo("");
                      }}
                      className="ml-0.5 hover:bg-muted rounded p-0.5"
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
                      className="ml-0.5 hover:bg-muted rounded p-0.5"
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
                      className="ml-0.5 hover:bg-muted rounded p-0.5"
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
                      className="ml-0.5 hover:bg-muted rounded p-0.5"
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
                      className="ml-0.5 hover:bg-muted rounded p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline ml-1"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Mobile Single-Line D08 Net Summary Bar */}
            {!isLoading && totalTransactions > 0 && (
              <div className="lg:hidden rounded-xl bg-card border border-border px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <span className="text-income font-semibold truncate privacy-blur">
                  +{formatCurrency(summary.income, { alwaysDecimals: false })}
                </span>
                <span className="text-border">|</span>
                <span className="text-destructive font-semibold truncate privacy-blur">
                  -{formatCurrency(summary.expense, { alwaysDecimals: false })}
                </span>
                <span className="text-border">|</span>
                <span
                  className={cn(
                    "font-bold truncate privacy-blur",
                    summary.balance >= 0 ? "text-primary" : "text-destructive"
                  )}
                >
                  {summary.balance >= 0 ? "" : "-"}
                  {formatCurrency(Math.abs(summary.balance), {
                    alwaysDecimals: false,
                  })}
                </span>
              </div>
            )}

            {/* Count + Mobile Export CSV */}
            {!isLoading && (
              <div className="flex items-center justify-between px-0.5">
                <p className="text-xs font-medium text-muted-foreground tabular-nums">
                  {totalTransactions} transaction
                  {totalTransactions !== 1 ? "s" : ""}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="md:hidden h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  onClick={handleExportCsv}
                  disabled={totalTransactions === 0}
                >
                  <Download aria-hidden="true" className="h-3.5 w-3.5 mr-1" />
                  Export CSV
                </Button>
              </div>
            )}

            {/* Grouped Ledger List */}
            {isLoading ? (
              <div className="space-y-5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-32 rounded-2xl" />
                  </div>
                ))}
              </div>
            ) : groups.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card py-12 px-4 text-center">
                <div className="flex justify-center mb-4">
                  <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center">
                    <CalendarDays className="h-7 w-7 text-muted-foreground/60" />
                  </div>
                </div>
                <h3 className="font-semibold mb-1">
                  {hasActiveFilters
                    ? "No matching transactions"
                    : "No transactions yet"}
                </h3>
                <p className="text-sm text-muted-foreground mb-5 max-w-xs mx-auto">
                  {hasActiveFilters
                    ? "Try adjusting or clearing your active filters"
                    : "Start tracking your finances by adding your first transaction"}
                </p>
                <div className="flex items-center justify-center gap-2.5 flex-wrap">
                  {hasActiveFilters && (
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  )}
                  <Link href="/transactions/new">
                    <Button size="sm">
                      <Plus className="h-4 w-4 mr-1.5" />
                      Add Transaction
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {groups.map(({ date, transactions }, groupIndex) => {
                  const meta = groupMeta.get(date) ?? { net: 0, expensePaise: 0 };
                  const spendBarPct =
                    maxDayExpensePaise > 0 && meta.expensePaise > 0
                      ? Math.max(8, Math.round((meta.expensePaise / maxDayExpensePaise) * 100))
                      : 0;

                  return (
                    <section
                      key={date}
                      style={{
                        animation: `slideUp 0.28s ease-out ${Math.min(groupIndex * 0.04, 0.2)}s both`,
                      }}
                    >
                      {/* Sticky Date Header with Proportional Mini Spend Bar */}
                      <div
                        className="sticky z-10 py-1.5 px-1 bg-background/95 backdrop-blur-md flex items-center justify-between gap-3"
                        style={{
                          top: "calc(env(safe-area-inset-top, 0px) + 60px)",
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                            {formatGroupDateHeading(date)}
                          </span>
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-secondary text-muted-foreground tabular-nums">
                            {transactions.length}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {spendBarPct > 0 && (
                            <div
                              aria-hidden="true"
                              className="w-12 sm:w-16 h-1.5 rounded-full bg-secondary overflow-hidden"
                            >
                              <div
                                className="h-full rounded-full bg-expense/80 animate-bar-grow"
                                style={{ width: `${spendBarPct}%` }}
                              />
                            </div>
                          )}
                          <span
                            className={cn(
                              "font-mono text-xs font-semibold tabular-nums privacy-blur",
                              meta.net >= 0
                                ? "text-income"
                                : "text-muted-foreground"
                            )}
                          >
                            {meta.net >= 0 ? "+" : "-"}
                            {formatCurrency(Math.abs(meta.net), {
                              alwaysDecimals: false,
                            })}
                          </span>
                        </div>
                      </div>

                      {/* Grouped Hairline Ledger Card */}
                      <div className="mt-1 rounded-2xl bg-card border border-border overflow-hidden divide-y divide-border">
                        {transactions.map((transaction) => {
                          const mapped = mapToTransactionWithRelations(transaction);
                          return (
                            <TransactionCard
                              key={transaction.id}
                              variant="compact"
                              transaction={mapped}
                              onClick={() => setEditingTransaction(mapped)}
                            />
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>

          {/* DESKTOP STICKY RIGHT RAIL (Summary + Always-On Filters) */}
          <aside className="hidden lg:flex lg:flex-col lg:gap-4 lg:col-span-4 lg:sticky lg:top-[76px]">
            {/* Month Picker & Summary Card */}
            <div className="rounded-2xl bg-card border border-border p-4 space-y-4">
              <div className="flex justify-center">
                <MonthPicker
                  value={currentDate}
                  onChange={(d) => {
                    setCurrentDate(d);
                    setCustomFrom("");
                    setCustomTo("");
                  }}
                  ariaLabel="Filter by month"
                />
              </div>

              <div className="space-y-1 pt-2 border-t border-border">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Net Flow
                </span>
                <p
                  className={cn(
                    "font-display text-2xl font-bold tracking-tight tabular-nums privacy-blur",
                    summary.balance >= 0 ? "text-primary" : "text-destructive"
                  )}
                >
                  {summary.balance >= 0 ? "" : "-"}
                  {formatCurrency(Math.abs(summary.balance))}
                </p>
              </div>

              {/* Slim Income/Expense Ratio Bar */}
              <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden flex">
                {summary.income > 0 && (
                  <>
                    <div
                      className={cn(
                        "h-full transition-all duration-500",
                        isOverIncome ? "bg-destructive" : "bg-expense"
                      )}
                      style={{ width: `${spentRatio}%` }}
                    />
                    {!isOverIncome && (
                      <div
                        className="h-full bg-income/70 transition-all duration-500"
                        style={{ width: `${100 - spentRatio}%` }}
                      />
                    )}
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                <div className="space-y-0.5 min-w-0">
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <ArrowUpRight className="h-3 w-3 text-income" />
                    Income
                  </span>
                  <p className="font-mono text-sm font-bold text-foreground tabular-nums truncate privacy-blur">
                    {formatCurrency(summary.income)}
                  </p>
                </div>
                <div className="space-y-0.5 min-w-0 pl-3 border-l border-border">
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <ArrowDownRight className="h-3 w-3 text-destructive" />
                    Expenses
                  </span>
                  <p className="font-mono text-sm font-bold text-foreground tabular-nums truncate privacy-blur">
                    {formatCurrency(summary.expense)}
                  </p>
                </div>
              </div>
            </div>

            {/* Always-On Filter Panel */}
            <div className="rounded-2xl bg-card border border-border p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-primary" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Filters
                  </h3>
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-xs text-primary hover:underline underline-offset-4"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {renderFilterControls("desktop-filter")}
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile Bottom Filter Sheet */}
      <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl max-h-[85vh] overflow-y-auto bg-card border-t border-border"
        >
          <SheetHeader className="pb-2">
            <SheetTitle>Filter &amp; Sort</SheetTitle>
            <SheetDescription>
              Narrow transactions by account, category, or custom date range.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-2">{renderFilterControls("mobile-filter")}</div>
          <SheetFooter className="flex-row gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={clearFilters}
              disabled={!hasActiveFilters && sortOrder === "desc"}
            >
              Clear all
            </Button>
            <Button
              type="button"
              className="flex-1"
              onClick={() => setFilterSheetOpen(false)}
            >
              Show {totalTransactions}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <EditTransactionDialog
        transaction={editingTransaction}
        open={!!editingTransaction}
        onOpenChange={(open) => !open && setEditingTransaction(null)}
      />
    </div>
  );
}
