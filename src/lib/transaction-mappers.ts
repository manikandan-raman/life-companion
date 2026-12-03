import type { GroupedTransaction, SummaryData } from "@/hooks/use-transactions";
import type { TransactionWithRelations, TransactionType } from "@/types";

type MappableTransaction =
  | GroupedTransaction
  | SummaryData["recentTransactions"][number];

/**
 * Convert a lightweight transaction returned by the grouped or summary
 * endpoints into the full `TransactionWithRelations` shape expected by
 * `TransactionCard` and `EditTransactionDialog`.
 */
export function mapToTransactionWithRelations(
  t: MappableTransaction,
): TransactionWithRelations {
  const tags = "tags" in t && Array.isArray(t.tags) ? t.tags : [];

  return {
    id: t.id,
    userId: "",
    type: t.type as TransactionType,
    amount: t.amount,
    description: t.description,
    notes: t.notes,
    transactionDate: t.transactionDate,
    categoryId: t.category?.id || null,
    subCategoryId: t.subCategory?.id || null,
    accountId: t.account?.id || null,
    createdAt: new Date(),
    updatedAt: new Date(),
    category: t.category
      ? {
          id: t.category.id,
          userId: "",
          name: t.category.name,
          icon: t.category.icon,
          sortOrder: null,
          isSystem: null,
          isArchived: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
      : null,
    subCategory: t.subCategory
      ? {
          id: t.subCategory.id,
          categoryId: t.category?.id || "",
          userId: "",
          name: t.subCategory.name,
          icon: t.subCategory.icon,
          sortOrder: null,
          isSystem: null,
          isArchived: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
      : null,
    account: t.account
      ? {
          id: t.account.id,
          userId: "",
          name: t.account.name,
          type: t.account.type as "bank" | "cash" | "credit_card",
          balance: "0",
          color: t.account.color,
          icon: null,
          isDefault: null,
          isArchived: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
      : null,
    tags: tags.map((tag) => ({
      id: tag.id,
      userId: "",
      name: tag.name,
      color: tag.color,
      createdAt: new Date(),
    })),
  };
}
