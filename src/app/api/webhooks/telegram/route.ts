import { NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { eq, and, asc, or, isNull } from "drizzle-orm";
import {
  db,
  users,
  accounts,
  categories,
  subCategories,
  transactions,
  monthlyBudgets,
  budgetItems,
  telegramSessions,
  type TelegramSession,
} from "@/db";
import {
  sendTelegramMessage,
  editTelegramMessage,
  editTelegramReplyMarkup,
  answerTelegramCallbackQuery,
  downloadTelegramFile,
  parseTransactionWithGemini,
  GeminiTransientError,
  getLocalTodayString,
  getLocalTodayParts,
  extractDateFromText,
  isValidIsoDate,
  formatUnixSecondsToLocalDate,
  inferBudgetPaymentType,
  inferTransactionType,
  parsePositiveAmount,
  resolveQuickDateChoice,
  parseDateSelectionInput,
  buildDatePickerKeyboard,
  buildTwoColumnKeyboard,
  matchAccountFromText,
  resolveCategoryAndSubCategory,
  escapeTelegramHtml,
  type CategoryContext,
  type AccountContext,
} from "@/lib/telegram";
import { formatCurrency } from "@/lib/utils";

export const maxDuration = 30;

const SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes
const CATEGORIES_PAGE_SIZE = 16;
const SUBCATEGORIES_PAGE_SIZE = 14;

function getSessionExpiry(): Date {
  return new Date(Date.now() + SESSION_TTL_MS);
}

async function getActiveSession(
  chatId: number | string,
  userId: string
): Promise<TelegramSession | null> {
  const key = String(chatId);
  const session = await db.query.telegramSessions.findFirst({
    where: and(
      eq(telegramSessions.chatId, key),
      eq(telegramSessions.userId, userId)
    ),
  });

  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await db
      .delete(telegramSessions)
      .where(eq(telegramSessions.chatId, key));
    return null;
  }

  return session;
}

async function upsertSession(params: {
  chatId: number | string;
  userId: string;
  flow: "log" | "pay";
  step:
    | "awaiting_amount"
    | "awaiting_date"
    | "awaiting_category"
    | "awaiting_subcategory"
    | "awaiting_custom_subcategory"
    | "awaiting_pay_date";
  amount?: string | null;
  transactionDate?: string | null;
  categoryId?: string | null;
  subCategoryId?: string | null;
  accountId?: string | null;
  budgetItemId?: string | null;
  promptMessageId?: number | null;
}): Promise<void> {
  const key = String(params.chatId);
  const now = new Date();
  const expiresAt = getSessionExpiry();
  const values = {
    chatId: key,
    userId: params.userId,
    flow: params.flow,
    step: params.step,
    amount: params.amount ?? null,
    transactionDate: params.transactionDate ?? null,
    categoryId: params.categoryId ?? null,
    subCategoryId: params.subCategoryId ?? null,
    accountId: params.accountId ?? null,
    budgetItemId: params.budgetItemId ?? null,
    promptMessageId: params.promptMessageId ?? null,
    expiresAt,
    updatedAt: now,
  };

  await db
    .insert(telegramSessions)
    .values(values)
    .onConflictDoUpdate({
      target: telegramSessions.chatId,
      set: {
        userId: values.userId,
        flow: values.flow,
        step: values.step,
        amount: values.amount,
        transactionDate: values.transactionDate,
        categoryId: values.categoryId,
        subCategoryId: values.subCategoryId,
        accountId: values.accountId,
        budgetItemId: values.budgetItemId,
        promptMessageId: values.promptMessageId,
        expiresAt: values.expiresAt,
        updatedAt: values.updatedAt,
      },
    });
}

async function clearSession(chatId: number | string): Promise<boolean> {
  const deleted = await db
    .delete(telegramSessions)
    .where(eq(telegramSessions.chatId, String(chatId)))
    .returning({ chatId: telegramSessions.chatId });
  return deleted.length > 0;
}

function buildCancelKeyboard() {
  return {
    inline_keyboard: [[{ text: "✖️ Cancel", callback_data: "ses_cancel" }]],
  };
}

function buildLogAmountPrompt(errorPrefix?: string) {
  return {
    text: [
      ...(errorPrefix ? [errorPrefix, ""] : []),
      "<b>Log Transaction</b>",
      "Enter the amount (e.g. <code>250</code> or <code>48.50</code>):",
    ].join("\n"),
    replyMarkup: buildCancelKeyboard(),
  };
}

function buildLogDatePrompt(amount: number, errorPrefix?: string) {
  return {
    text: [
      ...(errorPrefix ? [errorPrefix, ""] : []),
      "<b>Log Transaction</b>",
      `💰 Amount: <b>${formatCurrency(amount)}</b>`,
      "",
      "When did this happen?",
      "<i>Tap a date below or type one (e.g. <code>15 dec</code>, <code>15/12/2026</code>, <code>2 days ago</code>):</i>",
    ].join("\n"),
    replyMarkup: { inline_keyboard: buildDatePickerKeyboard("lg_dt") },
  };
}

function buildPayDatePrompt(
  itemName: string,
  amount: number,
  errorPrefix?: string
) {
  return {
    text: [
      ...(errorPrefix ? [errorPrefix, ""] : []),
      `<b>Mark Budget Paid:</b> ${escapeTelegramHtml(itemName)}`,
      `💰 Amount: <b>${formatCurrency(amount)}</b>`,
      "",
      "When did you pay this?",
      "<i>Tap a date below or type one (e.g. <code>15 dec</code>, <code>15/12/2026</code>, <code>2 days ago</code>):</i>",
    ].join("\n"),
    replyMarkup: { inline_keyboard: buildDatePickerKeyboard("py_dt") },
  };
}

function buildCategoryPrompt(
  allCategories: CategoryContext[],
  page: number,
  amount: number,
  dateStr: string
) {
  const totalPages = Math.max(
    1,
    Math.ceil(allCategories.length / CATEGORIES_PAGE_SIZE)
  );
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const slice = allCategories.slice(
    safePage * CATEGORIES_PAGE_SIZE,
    (safePage + 1) * CATEGORIES_PAGE_SIZE
  );

  const keyboard = buildTwoColumnKeyboard(
    slice.map((c) => ({
      text: c.name,
      callback_data: `lg_cat:${c.id}`,
    }))
  );

  if (totalPages > 1) {
    const navRow: Array<{ text: string; callback_data: string }> = [];
    if (safePage > 0) {
      navRow.push({ text: "⬅️ Prev", callback_data: `lg_pg:${safePage - 1}` });
    }
    if (safePage < totalPages - 1) {
      navRow.push({ text: "Next ➡️", callback_data: `lg_pg:${safePage + 1}` });
    }
    if (navRow.length > 0) keyboard.push(navRow);
  }

  keyboard.push([{ text: "✖️ Cancel", callback_data: "ses_cancel" }]);

  const pageSuffix = totalPages > 1 ? ` (Page ${safePage + 1}/${totalPages})` : "";
  return {
    text: [
      "<b>Log Transaction</b>",
      `💰 Amount: <b>${formatCurrency(amount)}</b>`,
      `📅 Date: <b>${dateStr}</b>`,
      "",
      `Choose a category${pageSuffix}:`,
    ].join("\n"),
    replyMarkup: { inline_keyboard: keyboard },
  };
}

function buildSubCategoryPrompt(
  category: CategoryContext,
  page: number,
  amount: number,
  dateStr: string
) {
  const totalPages = Math.max(
    1,
    Math.ceil(category.subCategories.length / SUBCATEGORIES_PAGE_SIZE)
  );
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const slice = category.subCategories.slice(
    safePage * SUBCATEGORIES_PAGE_SIZE,
    (safePage + 1) * SUBCATEGORIES_PAGE_SIZE
  );

  const keyboard = buildTwoColumnKeyboard(
    slice.map((s) => ({
      text: s.name,
      callback_data: `lg_sub:${s.id}`,
    }))
  );

  if (totalPages > 1) {
    const navRow: Array<{ text: string; callback_data: string }> = [];
    if (safePage > 0) {
      navRow.push({ text: "⬅️ Prev", callback_data: `lg_spg:${safePage - 1}` });
    }
    if (safePage < totalPages - 1) {
      navRow.push({ text: "Next ➡️", callback_data: `lg_spg:${safePage + 1}` });
    }
    if (navRow.length > 0) keyboard.push(navRow);
  }

  keyboard.push([{ text: "✍️ Other (type)", callback_data: "lg_sub:other" }]);
  keyboard.push([{ text: "✖️ Cancel", callback_data: "ses_cancel" }]);

  const pageSuffix = totalPages > 1 ? ` (Page ${safePage + 1}/${totalPages})` : "";
  return {
    text: [
      "<b>Log Transaction</b>",
      `💰 Amount: <b>${formatCurrency(amount)}</b>`,
      `📅 Date: <b>${dateStr}</b>`,
      `📁 Category: <b>${escapeTelegramHtml(category.name)}</b>`,
      "",
      `Choose a subcategory${pageSuffix} (or tap Other to type):`,
    ].join("\n"),
    replyMarkup: { inline_keyboard: keyboard },
  };
}

function buildCustomDescriptionPrompt(params: {
  amount: number;
  dateStr: string;
  categoryName: string;
  allowSkip: boolean;
  errorPrefix?: string;
}) {
  const keyboard: Array<Array<{ text: string; callback_data: string }>> = [];
  if (params.allowSkip) {
    keyboard.push([{ text: "Skip (no subcategory)", callback_data: "lg_sub:none" }]);
  }
  keyboard.push([{ text: "✖️ Cancel", callback_data: "ses_cancel" }]);

  return {
    text: [
      ...(params.errorPrefix ? [params.errorPrefix, ""] : []),
      "<b>Log Transaction</b>",
      `💰 Amount: <b>${formatCurrency(params.amount)}</b>`,
      `📅 Date: <b>${params.dateStr}</b>`,
      `📁 Category: <b>${escapeTelegramHtml(params.categoryName)}</b>`,
      "",
      "Type the description / subcategory name:",
    ].join("\n"),
    replyMarkup: { inline_keyboard: keyboard },
  };
}

async function saveGuidedLogTransaction(params: {
  userId: string;
  amount: number;
  transactionDate: string;
  category: CategoryContext;
  subCategory: { id: string; name: string } | null;
  customDescription?: string | null;
  accounts: AccountContext[];
}) {
  const defaultAccount =
    params.accounts.find((a) => a.isDefault) || params.accounts[0] || null;
  const roundedAmount = Math.round(params.amount * 100) / 100;
  const cleanDescription =
    params.customDescription?.trim().slice(0, 255) ||
    params.subCategory?.name ||
    params.category.name;
  const txType = inferTransactionType(
    params.subCategory?.name || cleanDescription,
    params.category.name
  );

  const [inserted] = await db
    .insert(transactions)
    .values({
      userId: params.userId,
      type: txType,
      amount: String(roundedAmount),
      description: cleanDescription,
      notes: "Logged via Telegram (/log)",
      categoryId: params.category.id,
      subCategoryId: params.subCategory?.id || null,
      accountId: defaultAccount?.id || null,
      transactionDate: params.transactionDate,
    })
    .returning();

  const catLabel = params.subCategory
    ? `${escapeTelegramHtml(params.category.name)} → ${escapeTelegramHtml(params.subCategory.name)}`
    : escapeTelegramHtml(params.category.name);
  const acctLabel = defaultAccount
    ? ` • ${escapeTelegramHtml(defaultAccount.name)}`
    : "";
  const descLabel =
    !params.subCategory && cleanDescription !== params.category.name
      ? `\n   <i>${escapeTelegramHtml(cleanDescription)}</i>`
      : "";

  return {
    text: `✅ <b>${formatCurrency(roundedAmount)}</b> (${inserted.type})\n   ${catLabel}${acctLabel} • ${inserted.transactionDate}${descLabel}`,
    replyMarkup: {
      inline_keyboard: [
        [{ text: "🗑️ Undo", callback_data: `undo:${inserted.id}` }],
      ],
    },
  };
}

interface TelegramChat {
  id: number;
}

interface TelegramVoice {
  file_id: string;
  duration?: number;
  mime_type?: string;
}

interface TelegramInlineKeyboardButton {
  text: string;
  callback_data: string;
}

interface TelegramMessage {
  message_id: number;
  chat: TelegramChat;
  date?: number;
  forward_date?: number;
  forward_origin?: {
    date?: number;
  };
  text?: string;
  voice?: TelegramVoice;
  audio?: TelegramVoice;
  reply_markup?: {
    inline_keyboard?: TelegramInlineKeyboardButton[][];
  };
}

interface TelegramCallbackQuery {
  id: string;
  data?: string;
  message?: TelegramMessage;
}

interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

function isValidSecretToken(received: string | null): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!expected || !received) return false;

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(received, "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

function isAllowedChat(chatId: number | string): boolean {
  const allowed = process.env.TELEGRAM_ALLOWED_CHAT_ID?.trim();
  if (!allowed) return false;
  return String(chatId) === allowed;
}

async function resolveConfiguredUser() {
  const email = process.env.TELEGRAM_USER_EMAIL?.trim().toLowerCase();
  if (!email) return null;

  return db.query.users.findFirst({
    where: eq(users.email, email),
  });
}

async function loadUserFinanceContext(userId: string): Promise<{
  categories: CategoryContext[];
  accounts: AccountContext[];
}> {
  const [userCategories, userAccounts] = await Promise.all([
    db.query.categories.findMany({
      where: and(
        eq(categories.userId, userId),
        or(eq(categories.isArchived, false), isNull(categories.isArchived))
      ),
      with: {
        subCategories: {
          where: or(
            eq(subCategories.isArchived, false),
            isNull(subCategories.isArchived)
          ),
          orderBy: [asc(subCategories.sortOrder), asc(subCategories.name)],
        },
      },
      orderBy: [asc(categories.sortOrder), asc(categories.name)],
    }),
    db.query.accounts.findMany({
      where: and(
        eq(accounts.userId, userId),
        or(eq(accounts.isArchived, false), isNull(accounts.isArchived))
      ),
      orderBy: [asc(accounts.name)],
    }),
  ]);

  return {
    categories: userCategories.map((c) => ({
      id: c.id,
      name: c.name,
      subCategories: c.subCategories.map((s) => ({
        id: s.id,
        name: s.name,
      })),
    })),
    accounts: userAccounts.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      isDefault: a.isDefault,
    })),
  };
}

async function getOrCreateCurrentMonthBudget(
  userId: string,
  month: number,
  year: number
) {
  let budget = await db.query.monthlyBudgets.findFirst({
    where: and(
      eq(monthlyBudgets.userId, userId),
      eq(monthlyBudgets.month, month),
      eq(monthlyBudgets.year, year)
    ),
  });

  if (!budget) {
    const [newBudget] = await db
      .insert(monthlyBudgets)
      .values({ userId, month, year })
      .returning();
    budget = newBudget;

    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    const prevBudget = await db.query.monthlyBudgets.findFirst({
      where: and(
        eq(monthlyBudgets.userId, userId),
        eq(monthlyBudgets.month, prevMonth),
        eq(monthlyBudgets.year, prevYear)
      ),
    });

    if (prevBudget) {
      const recurringItems = await db.query.budgetItems.findMany({
        where: and(
          eq(budgetItems.budgetId, prevBudget.id),
          eq(budgetItems.isRecurring, true)
        ),
      });

      if (recurringItems.length > 0) {
        await db.insert(budgetItems).values(
          recurringItems.map((item) => ({
            budgetId: budget!.id,
            userId,
            itemType: item.itemType,
            categoryId: item.categoryId,
            name: item.name,
            amount: item.amount,
            dueDay: item.dueDay,
            isRecurring: true,
            isPaid: false,
            accountId: item.accountId,
            notes: item.notes,
          }))
        );
      }
    }
  }

  return budget;
}

async function loadUnpaidBudgetPayments(userId: string) {
  const { month, year } = getLocalTodayParts();
  const budget = await getOrCreateCurrentMonthBudget(userId, month, year);

  const items = await db.query.budgetItems.findMany({
    where: and(
      eq(budgetItems.budgetId, budget.id),
      eq(budgetItems.userId, userId),
      eq(budgetItems.itemType, "payment"),
      eq(budgetItems.isPaid, false)
    ),
    with: {
      category: true,
      account: true,
    },
    orderBy: [asc(budgetItems.dueDay), asc(budgetItems.name)],
  });

  return { budget, items, month, year };
}

async function markBudgetItemPaid(params: {
  userId: string;
  itemId: string;
  paidAmountOverride?: number;
  accountIdOverride?: string | null;
  paidDateOverride?: string | null;
}) {
  const existingItem = await db.query.budgetItems.findFirst({
    where: and(
      eq(budgetItems.id, params.itemId),
      eq(budgetItems.userId, params.userId)
    ),
    with: {
      budget: true,
      category: true,
      account: true,
    },
  });

  if (!existingItem) {
    return { status: "not_found" as const };
  }
  if (existingItem.itemType !== "payment") {
    return { status: "not_payment" as const };
  }
  if (existingItem.isPaid) {
    return { status: "already_paid" as const, item: existingItem };
  }

  const userAccounts = await db.query.accounts.findMany({
    where: and(
      eq(accounts.userId, params.userId),
      eq(accounts.isArchived, false)
    ),
    orderBy: [asc(accounts.name)],
  });

  const resolvedAccount =
    (params.accountIdOverride
      ? userAccounts.find((a) => a.id === params.accountIdOverride)
      : undefined) ||
    (existingItem.accountId
      ? userAccounts.find((a) => a.id === existingItem.accountId)
      : undefined) ||
    userAccounts.find((a) => a.isDefault) ||
    userAccounts[0] ||
    null;

  const { dateStr: todayDateStr, month, year } = getLocalTodayParts();
  const dateStr = isValidIsoDate(params.paidDateOverride)
    ? params.paidDateOverride
    : todayDateStr;
  const budgetMeta = existingItem.budget as { month: number; year: number } | null;
  const budgetMonth = budgetMeta?.month ?? month;
  const budgetYear = budgetMeta?.year ?? year;

  const rawAmount =
    params.paidAmountOverride && params.paidAmountOverride > 0
      ? params.paidAmountOverride
      : parseFloat(String(existingItem.amount));
  const paidAmount = Math.round(rawAmount * 100) / 100;
  const txType = inferBudgetPaymentType(
    existingItem.name,
    existingItem.category?.name
  );

  let resolvedSubCategory: { id: string; name: string } | null = null;
  if (existingItem.categoryId) {
    const categorySubs = await db.query.subCategories.findMany({
      where: and(
        eq(subCategories.userId, params.userId),
        eq(subCategories.categoryId, existingItem.categoryId),
        or(eq(subCategories.isArchived, false), isNull(subCategories.isArchived))
      ),
      orderBy: [asc(subCategories.sortOrder), asc(subCategories.name)],
    });
    if (categorySubs.length > 0) {
      const resolved = resolveCategoryAndSubCategory({
        categoryId: existingItem.categoryId,
        textHint: [existingItem.name, existingItem.notes].filter(Boolean).join(" "),
        categories: [
          {
            id: existingItem.categoryId,
            name: existingItem.category?.name || "",
            subCategories: categorySubs.map((s) => ({ id: s.id, name: s.name })),
          },
        ],
      });
      resolvedSubCategory = resolved.subCategory;
    }
  }

  const [newTransaction] = await db
    .insert(transactions)
    .values({
      userId: params.userId,
      type: txType,
      accountId: resolvedAccount?.id || null,
      categoryId: existingItem.categoryId,
      subCategoryId: resolvedSubCategory?.id || null,
      amount: String(paidAmount),
      description: existingItem.name,
      notes: `Budget payment for ${budgetMonth}/${budgetYear} (via Telegram)`,
      transactionDate: dateStr,
    })
    .returning();

  await db
    .update(budgetItems)
    .set({
      isPaid: true,
      paidDate: dateStr,
      paidAmount: String(paidAmount),
      accountId: resolvedAccount?.id || null,
      transactionId: newTransaction.id,
      updatedAt: new Date(),
    })
    .where(eq(budgetItems.id, existingItem.id));

  return {
    status: "paid" as const,
    item: existingItem,
    paidAmount,
    paidDate: dateStr,
    txType,
    accountName: resolvedAccount?.name || null,
    categoryName: existingItem.category?.name || null,
    budgetMonth,
    budgetYear,
  };
}

function formatBudgetPaidMessage(result: {
  item: { id: string; name: string };
  paidAmount: number;
  paidDate: string;
  txType: string;
  accountName: string | null;
  categoryName: string | null;
}) {
  const details = [
    result.categoryName ? escapeTelegramHtml(result.categoryName) : null,
    result.accountName ? escapeTelegramHtml(result.accountName) : null,
    result.paidDate,
  ]
    .filter(Boolean)
    .join(" • ");

  return {
    text: [
      `✅ <b>Budget Paid:</b> ${escapeTelegramHtml(result.item.name)}`,
      `   <b>${formatCurrency(result.paidAmount)}</b> (${result.txType})${details ? ` • ${details}` : ""}`,
    ].join("\n"),
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text: "🗑️ Undo Payment",
            callback_data: `undo_pay:${result.item.id}`,
          },
        ],
      ],
    },
  };
}

async function handlePayItemCallback(
  callbackQuery: TelegramCallbackQuery,
  userId: string
): Promise<void> {
  const data = callbackQuery.data || "";
  const itemId = data.slice("pay_item:".length).trim();

  if (!z.uuid().safeParse(itemId).success) {
    await answerTelegramCallbackQuery(callbackQuery.id, "Invalid budget item");
    return;
  }

  const existingItem = await db.query.budgetItems.findFirst({
    where: and(eq(budgetItems.id, itemId), eq(budgetItems.userId, userId)),
  });

  if (!existingItem) {
    await answerTelegramCallbackQuery(callbackQuery.id, "Budget item not found");
    return;
  }
  if (existingItem.itemType !== "payment") {
    await answerTelegramCallbackQuery(
      callbackQuery.id,
      "Only payment items can be marked paid"
    );
    return;
  }
  if (existingItem.isPaid) {
    await answerTelegramCallbackQuery(callbackQuery.id, "Already marked as paid");
    return;
  }

  const message = callbackQuery.message;
  if (!message) {
    await answerTelegramCallbackQuery(callbackQuery.id, "Unable to prompt for date");
    return;
  }

  await upsertSession({
    chatId: message.chat.id,
    userId,
    flow: "pay",
    step: "awaiting_pay_date",
    budgetItemId: existingItem.id,
    promptMessageId: message.message_id,
  });

  await answerTelegramCallbackQuery(callbackQuery.id, "Select payment date");

  const prompt = buildPayDatePrompt(
    existingItem.name,
    parseFloat(String(existingItem.amount))
  );
  await editTelegramMessage(
    message.chat.id,
    message.message_id,
    prompt.text,
    prompt.replyMarkup
  );
}

async function completePendingPaySession(params: {
  session: TelegramSession;
  userId: string;
  paidDate: string;
  editMessage?: { chatId: number; messageId: number };
  sendChatId?: number;
}): Promise<{ ok: boolean; statusText: string }> {
  if (!params.session.budgetItemId) {
    await clearSession(params.session.chatId);
    return { ok: false, statusText: "Session expired — run /pay again" };
  }

  const overrideAmount = params.session.amount
    ? parseFloat(String(params.session.amount))
    : undefined;

  const result = await markBudgetItemPaid({
    userId: params.userId,
    itemId: params.session.budgetItemId,
    paidAmountOverride:
      overrideAmount && overrideAmount > 0 ? overrideAmount : undefined,
    accountIdOverride: params.session.accountId || undefined,
    paidDateOverride: params.paidDate,
  });

  await clearSession(params.session.chatId);

  if (result.status === "not_found") {
    const text = "⚠️ Budget item not found.";
    if (params.editMessage) {
      await editTelegramMessage(params.editMessage.chatId, params.editMessage.messageId, text);
    } else if (params.sendChatId) {
      await sendTelegramMessage(params.sendChatId, text);
    }
    return { ok: false, statusText: "Budget item not found" };
  }
  if (result.status === "not_payment") {
    const text = "⚠️ Only payment items can be marked paid.";
    if (params.editMessage) {
      await editTelegramMessage(params.editMessage.chatId, params.editMessage.messageId, text);
    } else if (params.sendChatId) {
      await sendTelegramMessage(params.sendChatId, text);
    }
    return { ok: false, statusText: "Not a payment item" };
  }
  if (result.status === "already_paid") {
    const text = "ℹ️ This budget item is already marked as paid.";
    if (params.editMessage) {
      await editTelegramMessage(params.editMessage.chatId, params.editMessage.messageId, text);
    } else if (params.sendChatId) {
      await sendTelegramMessage(params.sendChatId, text);
    }
    return { ok: false, statusText: "Already marked as paid" };
  }

  const formatted = formatBudgetPaidMessage(result);
  if (params.editMessage) {
    await editTelegramMessage(
      params.editMessage.chatId,
      params.editMessage.messageId,
      formatted.text,
      formatted.replyMarkup
    );
  } else if (params.sendChatId) {
    await sendTelegramMessage(
      params.sendChatId,
      formatted.text,
      formatted.replyMarkup
    );
  }
  return { ok: true, statusText: "Marked as paid!" };
}

async function handleUndoPayCallback(
  callbackQuery: TelegramCallbackQuery,
  userId: string
): Promise<void> {
  const data = callbackQuery.data || "";
  const itemId = data.slice("undo_pay:".length).trim();

  if (!z.uuid().safeParse(itemId).success) {
    await answerTelegramCallbackQuery(callbackQuery.id, "Invalid budget item");
    return;
  }

  const existingItem = await db.query.budgetItems.findFirst({
    where: and(eq(budgetItems.id, itemId), eq(budgetItems.userId, userId)),
  });

  if (!existingItem) {
    await answerTelegramCallbackQuery(callbackQuery.id, "Budget item not found");
    return;
  }

  const linkedTxId = existingItem.transactionId;

  await db
    .update(budgetItems)
    .set({
      isPaid: false,
      paidDate: null,
      paidAmount: null,
      transactionId: null,
      updatedAt: new Date(),
    })
    .where(and(eq(budgetItems.id, itemId), eq(budgetItems.userId, userId)));

  if (linkedTxId) {
    await db
      .delete(transactions)
      .where(and(eq(transactions.id, linkedTxId), eq(transactions.userId, userId)));
  }

  await answerTelegramCallbackQuery(callbackQuery.id, "Payment undone");

  const message = callbackQuery.message;
  if (message) {
    await editTelegramMessage(
      message.chat.id,
      message.message_id,
      `❌ <b>Undone</b> — Reverted <b>${escapeTelegramHtml(existingItem.name)}</b> to unpaid`
    );
  }
}

async function handleCallbackQuery(
  callbackQuery: TelegramCallbackQuery,
  userId: string
): Promise<void> {
  const data = callbackQuery.data || "";
  const message = callbackQuery.message;

  if (data === "ses_cancel") {
    if (message) {
      await clearSession(message.chat.id);
      await answerTelegramCallbackQuery(callbackQuery.id, "Cancelled");
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        "❌ Cancelled."
      );
    } else {
      await answerTelegramCallbackQuery(callbackQuery.id, "Cancelled");
    }
    return;
  }

  if (data.startsWith("pay_item:")) {
    await handlePayItemCallback(callbackQuery, userId);
    return;
  }

  if (data.startsWith("py_dt:")) {
    if (!message) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Invalid message");
      return;
    }
    const session = await getActiveSession(message.chat.id, userId);
    if (!session || session.flow !== "pay" || session.step !== "awaiting_pay_date") {
      await answerTelegramCallbackQuery(
        callbackQuery.id,
        "Session expired — run /pay again"
      );
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        "⌛ Session expired. Run <code>/pay</code> to start again."
      );
      return;
    }

    const choice = data.slice("py_dt:".length).trim();
    const dateStr = resolveQuickDateChoice(choice, getLocalTodayString());
    if (!dateStr) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Invalid date choice");
      return;
    }

    const outcome = await completePendingPaySession({
      session,
      userId,
      paidDate: dateStr,
      editMessage: { chatId: message.chat.id, messageId: message.message_id },
    });
    await answerTelegramCallbackQuery(callbackQuery.id, outcome.statusText);
    return;
  }

  if (data.startsWith("lg_dt:")) {
    if (!message) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Invalid message");
      return;
    }
    const session = await getActiveSession(message.chat.id, userId);
    if (
      !session ||
      session.flow !== "log" ||
      session.step !== "awaiting_date" ||
      !session.amount
    ) {
      await answerTelegramCallbackQuery(
        callbackQuery.id,
        "Session expired — run /log again"
      );
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        "⌛ Session expired. Run <code>/log</code> to start again."
      );
      return;
    }

    const choice = data.slice("lg_dt:".length).trim();
    const dateStr = resolveQuickDateChoice(choice, getLocalTodayString());
    if (!dateStr) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Invalid date choice");
      return;
    }

    const context = await loadUserFinanceContext(userId);
    if (context.categories.length === 0) {
      await clearSession(message.chat.id);
      await answerTelegramCallbackQuery(callbackQuery.id, "No active categories");
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        "⚠️ You don't have any active categories yet. Please add one in MK Digi first."
      );
      return;
    }

    await upsertSession({
      chatId: message.chat.id,
      userId,
      flow: "log",
      step: "awaiting_category",
      amount: String(session.amount),
      transactionDate: dateStr,
      promptMessageId: message.message_id,
    });

    await answerTelegramCallbackQuery(callbackQuery.id, `Date: ${dateStr}`);
    const prompt = buildCategoryPrompt(
      context.categories,
      0,
      parseFloat(String(session.amount)),
      dateStr
    );
    await editTelegramMessage(
      message.chat.id,
      message.message_id,
      prompt.text,
      prompt.replyMarkup
    );
    return;
  }

  if (data.startsWith("lg_pg:")) {
    if (!message) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Invalid message");
      return;
    }
    const session = await getActiveSession(message.chat.id, userId);
    if (
      !session ||
      session.flow !== "log" ||
      session.step !== "awaiting_category" ||
      !session.amount ||
      !session.transactionDate
    ) {
      await answerTelegramCallbackQuery(
        callbackQuery.id,
        "Session expired — run /log again"
      );
      return;
    }

    const page = Number(data.slice("lg_pg:".length));
    const context = await loadUserFinanceContext(userId);
    const prompt = buildCategoryPrompt(
      context.categories,
      Number.isInteger(page) ? page : 0,
      parseFloat(String(session.amount)),
      session.transactionDate
    );
    await answerTelegramCallbackQuery(callbackQuery.id);
    await editTelegramMessage(
      message.chat.id,
      message.message_id,
      prompt.text,
      prompt.replyMarkup
    );
    return;
  }

  if (data.startsWith("lg_cat:")) {
    if (!message) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Invalid message");
      return;
    }
    const session = await getActiveSession(message.chat.id, userId);
    if (
      !session ||
      session.flow !== "log" ||
      session.step !== "awaiting_category" ||
      !session.amount ||
      !session.transactionDate
    ) {
      await answerTelegramCallbackQuery(
        callbackQuery.id,
        "Session expired — run /log again"
      );
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        "⌛ Session expired. Run <code>/log</code> to start again."
      );
      return;
    }

    const categoryId = data.slice("lg_cat:".length).trim();
    if (!z.uuid().safeParse(categoryId).success) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Invalid category");
      return;
    }

    const context = await loadUserFinanceContext(userId);
    const category = context.categories.find((c) => c.id === categoryId);
    if (!category) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Category not found");
      return;
    }

    const amountNum = parseFloat(String(session.amount));
    if (category.subCategories.length === 0) {
      await upsertSession({
        chatId: message.chat.id,
        userId,
        flow: "log",
        step: "awaiting_custom_subcategory",
        amount: String(session.amount),
        transactionDate: session.transactionDate,
        categoryId: category.id,
        promptMessageId: message.message_id,
      });
      await answerTelegramCallbackQuery(callbackQuery.id, category.name);
      const prompt = buildCustomDescriptionPrompt({
        amount: amountNum,
        dateStr: session.transactionDate,
        categoryName: category.name,
        allowSkip: true,
      });
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        prompt.text,
        prompt.replyMarkup
      );
      return;
    }

    await upsertSession({
      chatId: message.chat.id,
      userId,
      flow: "log",
      step: "awaiting_subcategory",
      amount: String(session.amount),
      transactionDate: session.transactionDate,
      categoryId: category.id,
      promptMessageId: message.message_id,
    });
    await answerTelegramCallbackQuery(callbackQuery.id, category.name);
    const prompt = buildSubCategoryPrompt(
      category,
      0,
      amountNum,
      session.transactionDate
    );
    await editTelegramMessage(
      message.chat.id,
      message.message_id,
      prompt.text,
      prompt.replyMarkup
    );
    return;
  }

  if (data.startsWith("lg_spg:")) {
    if (!message) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Invalid message");
      return;
    }
    const session = await getActiveSession(message.chat.id, userId);
    if (
      !session ||
      session.flow !== "log" ||
      session.step !== "awaiting_subcategory" ||
      !session.amount ||
      !session.transactionDate ||
      !session.categoryId
    ) {
      await answerTelegramCallbackQuery(
        callbackQuery.id,
        "Session expired — run /log again"
      );
      return;
    }

    const page = Number(data.slice("lg_spg:".length));
    const context = await loadUserFinanceContext(userId);
    const category = context.categories.find((c) => c.id === session.categoryId);
    if (!category) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Category not found");
      return;
    }

    const prompt = buildSubCategoryPrompt(
      category,
      Number.isInteger(page) ? page : 0,
      parseFloat(String(session.amount)),
      session.transactionDate
    );
    await answerTelegramCallbackQuery(callbackQuery.id);
    await editTelegramMessage(
      message.chat.id,
      message.message_id,
      prompt.text,
      prompt.replyMarkup
    );
    return;
  }

  if (data.startsWith("lg_sub:")) {
    if (!message) {
      await answerTelegramCallbackQuery(callbackQuery.id, "Invalid message");
      return;
    }
    const session = await getActiveSession(message.chat.id, userId);
    if (
      !session ||
      session.flow !== "log" ||
      (session.step !== "awaiting_subcategory" &&
        session.step !== "awaiting_custom_subcategory") ||
      !session.amount ||
      !session.transactionDate ||
      !session.categoryId
    ) {
      await answerTelegramCallbackQuery(
        callbackQuery.id,
        "Session expired — run /log again"
      );
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        "⌛ Session expired. Run <code>/log</code> to start again."
      );
      return;
    }

    const value = data.slice("lg_sub:".length).trim();
    const context = await loadUserFinanceContext(userId);
    const category = context.categories.find((c) => c.id === session.categoryId);
    if (!category) {
      await clearSession(message.chat.id);
      await answerTelegramCallbackQuery(callbackQuery.id, "Category not found");
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        "⚠️ Selected category no longer exists. Run <code>/log</code> to start again."
      );
      return;
    }

    const amountNum = parseFloat(String(session.amount));
    if (value === "other") {
      await upsertSession({
        chatId: message.chat.id,
        userId,
        flow: "log",
        step: "awaiting_custom_subcategory",
        amount: String(session.amount),
        transactionDate: session.transactionDate,
        categoryId: category.id,
        promptMessageId: message.message_id,
      });
      await answerTelegramCallbackQuery(callbackQuery.id, "Type description");
      const prompt = buildCustomDescriptionPrompt({
        amount: amountNum,
        dateStr: session.transactionDate,
        categoryName: category.name,
        allowSkip: false,
      });
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        prompt.text,
        prompt.replyMarkup
      );
      return;
    }

    let selectedSub: { id: string; name: string } | null = null;
    if (value !== "none") {
      if (!z.uuid().safeParse(value).success) {
        await answerTelegramCallbackQuery(callbackQuery.id, "Invalid subcategory");
        return;
      }
      selectedSub = category.subCategories.find((s) => s.id === value) || null;
      if (!selectedSub) {
        await answerTelegramCallbackQuery(
          callbackQuery.id,
          "Subcategory not found"
        );
        return;
      }
    }

    const saved = await saveGuidedLogTransaction({
      userId,
      amount: amountNum,
      transactionDate: session.transactionDate,
      category,
      subCategory: selectedSub,
      accounts: context.accounts,
    });
    await clearSession(message.chat.id);
    await answerTelegramCallbackQuery(callbackQuery.id, "Saved!");
    await editTelegramMessage(
      message.chat.id,
      message.message_id,
      saved.text,
      saved.replyMarkup
    );
    return;
  }

  if (data.startsWith("undo_pay:")) {
    await handleUndoPayCallback(callbackQuery, userId);
    return;
  }

  if (!data.startsWith("undo:")) {
    await answerTelegramCallbackQuery(callbackQuery.id, "Unknown action");
    return;
  }

  const transactionId = data.slice("undo:".length).trim();
  if (!z.uuid().safeParse(transactionId).success) {
    await answerTelegramCallbackQuery(callbackQuery.id, "Invalid transaction ID");
    return;
  }

  const existing = await db.query.transactions.findFirst({
    where: and(
      eq(transactions.id, transactionId),
      eq(transactions.userId, userId)
    ),
  });

  if (!existing) {
    await answerTelegramCallbackQuery(
      callbackQuery.id,
      "Transaction already deleted"
    );
    return;
  }

  await db
    .delete(transactions)
    .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)));

  await answerTelegramCallbackQuery(callbackQuery.id, "Transaction deleted");

  if (message) {
    const amount = formatCurrency(Number(existing.amount));
    const desc = existing.description ? ` (${escapeTelegramHtml(existing.description)})` : "";
    const existingKeyboard = message.reply_markup?.inline_keyboard || [];
    const remainingKeyboard = existingKeyboard
      .map((row) => row.filter((btn) => btn.callback_data !== data))
      .filter((row) => row.length > 0);

    if (remainingKeyboard.length > 0) {
      await editTelegramReplyMarkup(
        message.chat.id,
        message.message_id,
        remainingKeyboard
      );
      await sendTelegramMessage(
        message.chat.id,
        `❌ <b>Undone</b> — Deleted ${amount}${desc}`
      );
    } else {
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        `❌ <b>Undone</b> — Deleted ${amount}${desc}`
      );
    }
  }
}

export async function POST(request: Request) {
  let verifiedChatId: number | null = null;

  try {
    // 1. Verify Telegram webhook secret header
    const secretHeader = request.headers.get("x-telegram-bot-api-secret-token");
    if (!isValidSecretToken(secretHeader)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const update = (await request.json()) as TelegramUpdate;

    // 2. Determine chat ID from either message or callback_query
    const chatId =
      update.message?.chat.id ?? update.callback_query?.message?.chat.id;

    if (!chatId || !isAllowedChat(chatId)) {
      // Return 200 so Telegram doesn't keep retrying unauthorized senders
      return NextResponse.json({ ok: true });
    }

    verifiedChatId = chatId;

    // 3. Resolve MK Digi user
    const user = await resolveConfiguredUser();
    if (!user) {
      await sendTelegramMessage(
        chatId,
        "⚠️ <b>Configuration error:</b> <code>TELEGRAM_USER_EMAIL</code> did not match any user in MK Digi."
      );
      return NextResponse.json({ ok: true });
    }

    // 4. Handle inline button callbacks (Undo)
    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query, user.id);
      return NextResponse.json({ ok: true });
    }

    const message = update.message;
    if (!message) {
      return NextResponse.json({ ok: true });
    }

    const text = message.text?.trim();
    const voice = message.voice || message.audio;
    const forwardedUnixDate = message.forward_origin?.date ?? message.forward_date;
    const referenceDate = forwardedUnixDate
      ? formatUnixSecondsToLocalDate(forwardedUnixDate)
      : getLocalTodayString();

    // 5. Handle slash commands
    if (text === "/start" || text === "/help") {
      await clearSession(chatId);
      await sendTelegramMessage(
        chatId,
        [
          "<b>MK Digi Tracker is ready!</b>",
          "",
          "Guided logging:",
          "• <code>/log</code> (amount → date → category → subcategory)",
          "• <code>/log 250</code> (skip straight to date)",
          "",
          "Or send any text or voice note to auto-log:",
          "• <code>120 apples cash</code>",
          "• <code>150 apples and 80 onions hdfc</code>",
          "• <code>450 petrol yesterday</code>",
          "• <code>299 coffee 15 dec</code> or <code>48.50 meds 15/12/2026</code>",
          "• <code>50000 salary 2 days ago hdfc</code>",
          "",
          "Mark a monthly budget payment as paid (date is always required):",
          "• <code>/pay</code> (pick item → choose date)",
          "• <code>/pay rent</code> (asks for date)",
          "• <code>/pay rent yesterday</code>",
          "• <code>/pay electricity 1850 15/12 hdfc</code>",
          "• <code>mark rent paid</code>",
          "",
          "Commands: /log, /pay, /cancel, /accounts, /categories, /help",
        ].join("\n")
      );
      return NextResponse.json({ ok: true });
    }

    if (text === "/cancel") {
      const hadSession = await clearSession(chatId);
      await sendTelegramMessage(
        chatId,
        hadSession ? "❌ Cancelled." : "No active flow to cancel."
      );
      return NextResponse.json({ ok: true });
    }

    const context = await loadUserFinanceContext(user.id);

    const logCommandMatch = text ? text.match(/^\/log(?:\s+(.+))?$/i) : null;
    if (logCommandMatch) {
      await clearSession(chatId);
      if (context.categories.length === 0) {
        await sendTelegramMessage(
          chatId,
          "⚠️ You don't have any active categories yet. Please add one in MK Digi first."
        );
        return NextResponse.json({ ok: true });
      }

      const rawAmount = (logCommandMatch[1] || "").trim();
      if (rawAmount) {
        const parsedAmount = parsePositiveAmount(rawAmount);
        if (parsedAmount !== null) {
          const prompt = buildLogDatePrompt(parsedAmount);
          const msgId = await sendTelegramMessage(
            chatId,
            prompt.text,
            prompt.replyMarkup
          );
          await upsertSession({
            chatId,
            userId: user.id,
            flow: "log",
            step: "awaiting_date",
            amount: String(parsedAmount),
            promptMessageId: msgId,
          });
          return NextResponse.json({ ok: true });
        }

        const prompt = buildLogAmountPrompt(
          `⚠️ "<i>${escapeTelegramHtml(rawAmount)}</i>" isn't a valid positive amount.`
        );
        const msgId = await sendTelegramMessage(
          chatId,
          prompt.text,
          prompt.replyMarkup
        );
        await upsertSession({
          chatId,
          userId: user.id,
          flow: "log",
          step: "awaiting_amount",
          promptMessageId: msgId,
        });
        return NextResponse.json({ ok: true });
      }

      const prompt = buildLogAmountPrompt();
      const msgId = await sendTelegramMessage(
        chatId,
        prompt.text,
        prompt.replyMarkup
      );
      await upsertSession({
        chatId,
        userId: user.id,
        flow: "log",
        step: "awaiting_amount",
        promptMessageId: msgId,
      });
      return NextResponse.json({ ok: true });
    }

    // Explicit budget payment completion:
    // Matches "/pay", "/pay <query>", "mark <name> [as] paid", "complete budget <name>", "pay budget <name>"
    const explicitBudgetMatch = text
      ? text.match(/^\/pay(?:\s+(.+))?$/i) ||
        text.match(/^(?:mark|set)\s+(.+?)\s+(?:as\s+)?(?:paid|completed|done)$/i) ||
        text.match(/^(?:complete|pay)\s+budget\s+(.+)$/i)
      : null;

    if (explicitBudgetMatch) {
      await clearSession(chatId);
      const queryRaw = (explicitBudgetMatch[1] || "").trim();
      const { items: unpaidItems, month, year } = await loadUnpaidBudgetPayments(
        user.id
      );

      if (unpaidItems.length === 0) {
        await sendTelegramMessage(
          chatId,
          `🎉 All budget payments for <b>${month}/${year}</b> are already paid!`
        );
        return NextResponse.json({ ok: true });
      }

      if (!queryRaw) {
        const keyboard = unpaidItems.slice(0, 15).map((item) => [
          {
            text: `✅ ${item.name} • ₹${Number(item.amount).toLocaleString("en-IN")}${item.dueDay ? ` (Due ${item.dueDay})` : ""}`,
            callback_data: `pay_item:${item.id}`,
          },
        ]);
        await sendTelegramMessage(
          chatId,
          `<b>Unpaid Budget Payments (${month}/${year})</b>\nTap an item to choose its payment date:`,
          { inline_keyboard: keyboard }
        );
        return NextResponse.json({ ok: true });
      }

      // Extract optional date FIRST so "15 dec" doesn't get parsed as override amount 15
      const { dateStr: overrideDate, cleanedText: queryWithoutDate } =
        extractDateFromText(queryRaw, referenceDate);

      // Parse optional override amount and account from queryWithoutDate
      const amountMatch = queryWithoutDate.match(
        /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i
      );
      const overrideAmount = amountMatch
        ? parseFloat(amountMatch[1].replace(/,/g, ""))
        : undefined;
      const matchedAccount = matchAccountFromText(queryWithoutDate, context.accounts);
      const cleanNameQuery = queryWithoutDate
        .replace(amountMatch?.[0] || "", "")
        .replace(
          matchedAccount ? new RegExp(`\\b${matchedAccount.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i") : /$^/,
          ""
        )
        .replace(/\b(budget|bill|payment|paid|completed|done|via|from|upi|on)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();

      const matchingItems = unpaidItems.filter((item) => {
        const itemLower = item.name.toLowerCase();
        if (!cleanNameQuery) return false;
        if (itemLower.includes(cleanNameQuery) || cleanNameQuery.includes(itemLower)) {
          return true;
        }
        const queryTokens = cleanNameQuery.split(/\s+/).filter((t) => t.length >= 3);
        return queryTokens.some((t) => itemLower.includes(t));
      });

      if (matchingItems.length === 1) {
        if (!overrideDate) {
          const item = matchingItems[0];
          const displayAmount =
            overrideAmount && overrideAmount > 0
              ? overrideAmount
              : parseFloat(String(item.amount));
          const prompt = buildPayDatePrompt(item.name, displayAmount);
          const msgId = await sendTelegramMessage(
            chatId,
            prompt.text,
            prompt.replyMarkup
          );
          await upsertSession({
            chatId,
            userId: user.id,
            flow: "pay",
            step: "awaiting_pay_date",
            budgetItemId: item.id,
            amount:
              overrideAmount && overrideAmount > 0
                ? String(Math.round(overrideAmount * 100) / 100)
                : null,
            accountId: matchedAccount?.id || null,
            promptMessageId: msgId,
          });
          return NextResponse.json({ ok: true });
        }

        const result = await markBudgetItemPaid({
          userId: user.id,
          itemId: matchingItems[0].id,
          paidAmountOverride: overrideAmount,
          accountIdOverride: matchedAccount?.id,
          paidDateOverride: overrideDate,
        });

        if (result.status === "paid") {
          const formatted = formatBudgetPaidMessage(result);
          await sendTelegramMessage(chatId, formatted.text, formatted.replyMarkup);
          return NextResponse.json({ ok: true });
        }
      }

      const candidates = matchingItems.length > 0 ? matchingItems : unpaidItems;
      const header =
        matchingItems.length > 1
          ? `Found <b>${matchingItems.length}</b> matching unpaid items — tap the one you paid:`
          : `Couldn't uniquely match "<i>${escapeTelegramHtml(queryRaw)}</i>". Tap an unpaid item below:`;

      await sendTelegramMessage(chatId, header, {
        inline_keyboard: candidates.slice(0, 15).map((item) => [
          {
            text: `✅ ${item.name} • ₹${Number(item.amount).toLocaleString("en-IN")}`,
            callback_data: `pay_item:${item.id}`,
          },
        ]),
      });
      return NextResponse.json({ ok: true });
    }

    if (text === "/accounts") {
      await clearSession(chatId);
      const list = context.accounts.length
        ? context.accounts
            .map(
              (a) =>
                `• ${escapeTelegramHtml(a.name)} (${a.type})${a.isDefault ? " <i>[default]</i>" : ""}`
            )
            .join("\n")
        : "No active accounts found.";
      await sendTelegramMessage(chatId, `<b>Your Accounts</b>\n${list}`);
      return NextResponse.json({ ok: true });
    }

    if (text === "/categories") {
      await clearSession(chatId);
      const list = context.categories.length
        ? context.categories
            .map((c) => {
              const subs = c.subCategories.map((s) => escapeTelegramHtml(s.name)).join(", ");
              return `• <b>${escapeTelegramHtml(c.name)}</b>${subs ? `: ${subs}` : ""}`;
            })
            .join("\n")
        : "No active categories found.";
      await sendTelegramMessage(chatId, `<b>Your Categories</b>\n${list}`);
      return NextResponse.json({ ok: true });
    }

    // Check active multi-step /log or /pay session before falling through to Gemini
    const activeSession = await getActiveSession(chatId, user.id);
    if (activeSession) {
      if (!text) {
        await sendTelegramMessage(
          chatId,
          "Please reply with text or tap a button for the active flow, or send <code>/cancel</code>.",
          buildCancelKeyboard()
        );
        return NextResponse.json({ ok: true });
      }

      if (activeSession.step === "awaiting_amount") {
        const parsedAmount = parsePositiveAmount(text);
        if (parsedAmount === null) {
          const prompt = buildLogAmountPrompt(
            `⚠️ "<i>${escapeTelegramHtml(text)}</i>" isn't a valid positive amount.`
          );
          const msgId = await sendTelegramMessage(
            chatId,
            prompt.text,
            prompt.replyMarkup
          );
          await upsertSession({
            chatId,
            userId: user.id,
            flow: "log",
            step: "awaiting_amount",
            promptMessageId: msgId,
          });
          return NextResponse.json({ ok: true });
        }

        const prompt = buildLogDatePrompt(parsedAmount);
        const msgId = await sendTelegramMessage(
          chatId,
          prompt.text,
          prompt.replyMarkup
        );
        await upsertSession({
          chatId,
          userId: user.id,
          flow: "log",
          step: "awaiting_date",
          amount: String(parsedAmount),
          promptMessageId: msgId,
        });
        return NextResponse.json({ ok: true });
      }

      if (activeSession.step === "awaiting_date") {
        const amountNum = activeSession.amount
          ? parseFloat(String(activeSession.amount))
          : 0;
        const parsedDate = parseDateSelectionInput(text, referenceDate);
        if (!parsedDate) {
          const prompt = buildLogDatePrompt(
            amountNum,
            `⚠️ Couldn't understand "<i>${escapeTelegramHtml(text)}</i>" as a date.`
          );
          const msgId = await sendTelegramMessage(
            chatId,
            prompt.text,
            prompt.replyMarkup
          );
          await upsertSession({
            chatId,
            userId: user.id,
            flow: "log",
            step: "awaiting_date",
            amount: activeSession.amount,
            promptMessageId: msgId,
          });
          return NextResponse.json({ ok: true });
        }

        if (context.categories.length === 0) {
          await clearSession(chatId);
          await sendTelegramMessage(
            chatId,
            "⚠️ You don't have any active categories yet. Please add one in MK Digi first."
          );
          return NextResponse.json({ ok: true });
        }

        const prompt = buildCategoryPrompt(
          context.categories,
          0,
          amountNum,
          parsedDate
        );
        const msgId = await sendTelegramMessage(
          chatId,
          prompt.text,
          prompt.replyMarkup
        );
        await upsertSession({
          chatId,
          userId: user.id,
          flow: "log",
          step: "awaiting_category",
          amount: activeSession.amount,
          transactionDate: parsedDate,
          promptMessageId: msgId,
        });
        return NextResponse.json({ ok: true });
      }

      if (activeSession.step === "awaiting_custom_subcategory") {
        const cleanText = text.trim().slice(0, 255);
        const category = context.categories.find(
          (c) => c.id === activeSession.categoryId
        );
        if (
          !category ||
          !activeSession.amount ||
          !activeSession.transactionDate
        ) {
          await clearSession(chatId);
          await sendTelegramMessage(
            chatId,
            "⌛ Session expired. Run <code>/log</code> to start again."
          );
          return NextResponse.json({ ok: true });
        }

        const saved = await saveGuidedLogTransaction({
          userId: user.id,
          amount: parseFloat(String(activeSession.amount)),
          transactionDate: activeSession.transactionDate,
          category,
          subCategory: null,
          customDescription: cleanText,
          accounts: context.accounts,
        });
        await clearSession(chatId);
        await sendTelegramMessage(chatId, saved.text, saved.replyMarkup);
        return NextResponse.json({ ok: true });
      }

      if (activeSession.step === "awaiting_pay_date") {
        const parsedDate = parseDateSelectionInput(text, referenceDate);
        if (!parsedDate) {
          const item = activeSession.budgetItemId
            ? await db.query.budgetItems.findFirst({
                where: and(
                  eq(budgetItems.id, activeSession.budgetItemId),
                  eq(budgetItems.userId, user.id)
                ),
              })
            : null;
          if (!item) {
            await clearSession(chatId);
            await sendTelegramMessage(
              chatId,
              "⚠️ Budget item not found. Run <code>/pay</code> to start again."
            );
            return NextResponse.json({ ok: true });
          }

          const displayAmount = activeSession.amount
            ? parseFloat(String(activeSession.amount))
            : parseFloat(String(item.amount));
          const prompt = buildPayDatePrompt(
            item.name,
            displayAmount,
            `⚠️ Couldn't understand "<i>${escapeTelegramHtml(text)}</i>" as a date.`
          );
          const msgId = await sendTelegramMessage(
            chatId,
            prompt.text,
            prompt.replyMarkup
          );
          await upsertSession({
            chatId,
            userId: user.id,
            flow: "pay",
            step: "awaiting_pay_date",
            budgetItemId: activeSession.budgetItemId,
            amount: activeSession.amount,
            accountId: activeSession.accountId,
            promptMessageId: msgId,
          });
          return NextResponse.json({ ok: true });
        }

        await completePendingPaySession({
          session: activeSession,
          userId: user.id,
          paidDate: parsedDate,
          sendChatId: chatId,
        });
        return NextResponse.json({ ok: true });
      }

      // awaiting_category / awaiting_subcategory expect button taps
      await sendTelegramMessage(
        chatId,
        "Please tap one of the buttons above, or send <code>/cancel</code>.",
        buildCancelKeyboard()
      );
      return NextResponse.json({ ok: true });
    }

    if (!text && !voice) {
      await sendTelegramMessage(
        chatId,
        "Send a text message or voice note with an amount (e.g. <code>120 apples cash</code>)."
      );
      return NextResponse.json({ ok: true });
    }

    if (context.categories.length === 0) {
      await sendTelegramMessage(
        chatId,
        "⚠️ You don't have any active categories yet. Please add one in MK Digi first."
      );
      return NextResponse.json({ ok: true });
    }

    // 6. Parse text or voice note via Gemini
    let audioPayload: { buffer: Buffer; mimeType: string } | undefined;
    if (voice) {
      audioPayload = await downloadTelegramFile(voice.file_id);
    }

    const parsed = await parseTransactionWithGemini({
      text,
      audio: audioPayload,
      categories: context.categories,
      accounts: context.accounts,
      referenceDate,
    });

    if (parsed.items.length === 0) {
      await sendTelegramMessage(
        chatId,
        `🤔 Could not extract a transaction.${parsed.error ? `\n<i>${escapeTelegramHtml(parsed.error)}</i>` : ""}\nExample: <code>120 apples cash</code>`
      );
      return NextResponse.json({ ok: true });
    }

    // Build lookup map to strictly validate account IDs against user's own DB data
    const accountMap = new Map(context.accounts.map((a) => [a.id, a]));
    const defaultAccount =
      context.accounts.find((a) => a.isDefault) || context.accounts[0] || null;
    const textExtractedDate = text
      ? extractDateFromText(text, referenceDate).dateStr
      : null;

    const createdRows: Array<{
      id: string;
      amount: number;
      type: string;
      description: string | null;
      transactionDate: string;
      categoryName: string;
      subCategoryName: string | null;
      accountName: string | null;
    }> = [];

    for (const item of parsed.items) {
      const { category: validCategory, subCategory: validSubCategory } =
        resolveCategoryAndSubCategory({
          categoryId: item.categoryId,
          subCategoryId: item.subCategoryId,
          textHint: [item.description, item.notes, text]
            .filter(Boolean)
            .join(" "),
          categories: context.categories,
        });
      const validAccount = item.accountId
        ? accountMap.get(item.accountId) || defaultAccount
        : defaultAccount;

      const roundedAmount = Math.round(item.amount * 100) / 100;
      const dateStr = isValidIsoDate(item.transactionDate)
        ? item.transactionDate
        : textExtractedDate || referenceDate;
      const cleanDescription = item.description?.trim().slice(0, 255) || null;
      const cleanNotes = item.notes?.trim().slice(0, 1000) || "Logged via Telegram";

      const [inserted] = await db
        .insert(transactions)
        .values({
          userId: user.id,
          type: item.type,
          amount: String(roundedAmount),
          description: cleanDescription,
          notes: cleanNotes,
          categoryId: validCategory.id,
          subCategoryId: validSubCategory?.id || null,
          accountId: validAccount?.id || null,
          transactionDate: dateStr,
        })
        .returning();

      createdRows.push({
        id: inserted.id,
        amount: roundedAmount,
        type: inserted.type,
        description: inserted.description,
        transactionDate: inserted.transactionDate,
        categoryName: validCategory.name,
        subCategoryName: validSubCategory?.name || null,
        accountName: validAccount?.name || null,
      });
    }

    // 7. Reply with summary + Undo button(s)
    const lines = createdRows.map((row) => {
      const catLabel = row.subCategoryName
        ? `${escapeTelegramHtml(row.categoryName)} → ${escapeTelegramHtml(row.subCategoryName)}`
        : escapeTelegramHtml(row.categoryName);
      const acctLabel = row.accountName
        ? ` • ${escapeTelegramHtml(row.accountName)}`
        : "";
      const descLabel = row.description
        ? `\n   <i>${escapeTelegramHtml(row.description)}</i>`
        : "";

      return `✅ <b>${formatCurrency(row.amount)}</b> (${row.type})\n   ${catLabel}${acctLabel} • ${row.transactionDate}${descLabel}`;
    });

    const undoButtons = createdRows.map((row) => [
      {
        text:
          createdRows.length > 1
            ? `🗑️ Undo ${formatCurrency(row.amount)}${row.description ? ` (${row.description.slice(0, 15)})` : ""}`
            : "🗑️ Undo",
        callback_data: `undo:${row.id}`,
      },
    ]);

    const replyBody = parsed.usedFallback
      ? `${lines.join("\n\n")}\n\n<i>⚡ Logged via quick parser (Gemini AI busy)</i>`
      : lines.join("\n\n");

    await sendTelegramMessage(chatId, replyBody, {
      inline_keyboard: undoButtons,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Telegram webhook error:", error);
    if (verifiedChatId) {
      try {
        const msg =
          error instanceof GeminiTransientError
            ? "⚠️ Gemini AI is temporarily busy (high demand). Please try again in a few seconds, or send as text (e.g. <code>48 medicines</code>)."
            : "⚠️ Failed to process that message. Please check server logs or try again.";
        await sendTelegramMessage(verifiedChatId, msg);
      } catch {
        // Ignore secondary notification errors
      }
    }
    return NextResponse.json({ ok: true });
  }
}
