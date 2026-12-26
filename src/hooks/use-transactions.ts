"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { serializeDateFields, formatDateToString } from "@/lib/utils";
import type {
  TransactionWithRelations,
  PaginatedResponse,
  TransactionFilters,
  TransactionType,
} from "@/types";

// Form values type for creating/updating transactions
export interface TransactionFormValues {
  type: TransactionType;
  amount: number;
  description?: string | null;
  notes?: string | null;
  categoryId: string;
  subCategoryId?: string | null;
  accountId?: string | null;
  transactionDate: Date;
  tagIds?: string[];
}

interface UseTransactionsOptions extends TransactionFilters {
  page?: number;
  pageSize?: number;
  sortBy?: "transactionDate" | "amount" | "createdAt";
  sortOrder?: "asc" | "desc";
}

export function useTransactions(options: UseTransactionsOptions = {}) {
  const {
    startDate,
    endDate,
    categoryId,
    subCategoryId,
    type,
    accountId,
    search,
    sortBy = "transactionDate",
    sortOrder = "desc",
    page = 1,
    pageSize = 20,
  } = options;

  return useQuery({
    queryKey: [
      "transactions",
      { startDate, endDate, categoryId, subCategoryId, type, accountId, search, sortBy, sortOrder, page, pageSize },
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = { page, pageSize, sortBy, sortOrder };
      if (startDate) params.startDate = formatDateToString(startDate);
      if (endDate) params.endDate = formatDateToString(endDate);
      if (categoryId) params.categoryId = categoryId;
      if (subCategoryId) params.subCategoryId = subCategoryId;
      if (type) params.type = type;
      if (accountId) params.accountId = accountId;
      if (search) params.search = search;

      return api.get<PaginatedResponse<TransactionWithRelations>>(
        "/api/transactions",
        { params }
      );
    },
  });
}

// Summary API types
export interface SpendingByType {
  name: string;
  amount: number;
}

export interface SpendingByCategory {
  name: string;
  amount: number;
  type: string;
}

export interface SummaryData {
  totalIncome: number;
  totalExpense: number;
  balance: number;
  needs: { current: number; goal: number };
  wants: { current: number; goal: number };
  savings: { current: number; goal: number };
  investments: { current: number; goal: number };
  budgetPercentages?: {
    needs: number;
    wants: number;
    savings: number;
  };
  spendingByType: SpendingByType[];
  spendingByCategory: SpendingByCategory[];
  savingsRate?: number;
  previousPeriod?: {
    totalIncome: number;
    totalExpense: number;
    balance: number;
  };
  momChanges?: {
    income: number | null;
    expense: number | null;
    balance: number | null;
  };
  recentTransactions: Array<{
    id: string;
    type: string;
    amount: string;
    description: string | null;
    notes: string | null;
    transactionDate: string;
    category: {
      id: string;
      name: string;
      icon: string | null;
    } | null;
    subCategory: {
      id: string;
      name: string;
      icon: string | null;
    } | null;
    account: {
      id: string;
      name: string;
      type: string;
      color: string | null;
    } | null;
  }>;
}

interface UseSummaryOptions {
  startDate: Date;
  endDate: Date;
}

export function useSummary(options: UseSummaryOptions) {
  const { startDate, endDate } = options;

  return useQuery({
    queryKey: ["summary", { startDate: formatDateToString(startDate), endDate: formatDateToString(endDate) }],
    queryFn: async () => {
      return api.get<SummaryData>("/api/summary", {
        params: {
          startDate: formatDateToString(startDate),
          endDate: formatDateToString(endDate),
        },
      });
    },
  });
}

// Grouped transactions types
export interface GroupedTransaction {
  id: string;
  type: string;
  amount: string;
  description: string | null;
  notes: string | null;
  transactionDate: string;
  category: {
    id: string;
    name: string;
    icon: string | null;
  } | null;
  subCategory: {
    id: string;
    name: string;
    icon: string | null;
  } | null;
  account: {
    id: string;
    name: string;
    type: string;
    color: string | null;
  } | null;
  tags: Array<{
    id: string;
    name: string;
    color: string | null;
  }>;
}

export interface GroupedTransactionsData {
  groups: Array<{
    date: string;
    transactions: GroupedTransaction[];
  }>;
  total: number;
}

interface UseGroupedTransactionsOptions {
  startDate: Date;
  endDate: Date;
  categoryId?: string;
  subCategoryId?: string;
  type?: TransactionType;
  accountId?: string;
  search?: string;
  sortOrder?: "asc" | "desc";
  enabled?: boolean;
}

export function useGroupedTransactions(options: UseGroupedTransactionsOptions) {
  const { startDate, endDate, categoryId, subCategoryId, type, accountId, search, sortOrder = "desc", enabled = true } = options;

  return useQuery({
    enabled,
    queryKey: [
      "transactions",
      "grouped",
      { startDate: formatDateToString(startDate), endDate: formatDateToString(endDate), categoryId, subCategoryId, type, accountId, search, sortOrder },
    ],
    queryFn: async () => {
      const params: Record<string, string> = {
        startDate: formatDateToString(startDate),
        endDate: formatDateToString(endDate),
        sortOrder,
      };
      if (categoryId) params.categoryId = categoryId;
      if (subCategoryId) params.subCategoryId = subCategoryId;
      if (type) params.type = type;
      if (accountId) params.accountId = accountId;
      if (search) params.search = search;

      return api.get<GroupedTransactionsData>("/api/transactions/grouped", { params });
    },
  });
}

function invalidateTransactionQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["transactions"] });
  queryClient.invalidateQueries({ queryKey: ["summary"] });
  queryClient.invalidateQueries({ queryKey: ["spending-breakdown"] });
  queryClient.invalidateQueries({ queryKey: ["budgets"] });
  queryClient.invalidateQueries({ queryKey: ["accounts"] });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: TransactionFormValues) => {
      const serialized = serializeDateFields(data, ["transactionDate"]);
      return api.post<{ data: TransactionWithRelations; message: string }>(
        "/api/transactions",
        serialized
      );
    },
    onSuccess: () => invalidateTransactionQueries(queryClient),
  });
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: Partial<TransactionFormValues>;
    }) => {
      const serialized = serializeDateFields(data, ["transactionDate"]);
      return api.patch<{ data: TransactionWithRelations; message: string }>(
        `/api/transactions/${id}`,
        serialized
      );
    },
    onSuccess: () => invalidateTransactionQueries(queryClient),
  });
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      return api.delete<{ message: string }>(`/api/transactions/${id}`);
    },
    onSuccess: () => invalidateTransactionQueries(queryClient),
  });
}
