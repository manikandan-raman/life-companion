import { NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { eq, and, asc } from "drizzle-orm";
import { db, users, accounts, categories, subCategories, transactions } from "@/db";
import {
  sendTelegramMessage,
  editTelegramMessage,
  editTelegramReplyMarkup,
  answerTelegramCallbackQuery,
  downloadTelegramFile,
  parseTransactionWithGemini,
  GeminiTransientError,
  getLocalTodayString,
  escapeTelegramHtml,
  type CategoryContext,
  type AccountContext,
} from "@/lib/telegram";

export const maxDuration = 30;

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
        eq(categories.isArchived, false)
      ),
      with: {
        subCategories: {
          where: eq(subCategories.isArchived, false),
          orderBy: [asc(subCategories.sortOrder), asc(subCategories.name)],
        },
      },
      orderBy: [asc(categories.sortOrder), asc(categories.name)],
    }),
    db.query.accounts.findMany({
      where: and(eq(accounts.userId, userId), eq(accounts.isArchived, false)),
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

async function handleCallbackQuery(
  callbackQuery: TelegramCallbackQuery,
  userId: string
): Promise<void> {
  const data = callbackQuery.data || "";
  const message = callbackQuery.message;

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
    const amount = Number(existing.amount).toLocaleString("en-IN");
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
        `❌ <b>Undone</b> — Deleted ₹${amount}${desc}`
      );
    } else {
      await editTelegramMessage(
        message.chat.id,
        message.message_id,
        `❌ <b>Undone</b> — Deleted ₹${amount}${desc}`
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

    // 5. Handle slash commands
    if (text === "/start" || text === "/help") {
      await sendTelegramMessage(
        chatId,
        [
          "<b>MK Digi Tracker is ready!</b>",
          "",
          "Send any text or voice note to log a transaction:",
          "• <code>120 apples cash</code>",
          "• <code>150 apples and 80 onions hdfc</code>",
          "• <code>450 petrol yesterday</code>",
          "• <code>50000 salary hdfc</code>",
          "",
          "Commands: /accounts, /categories, /help",
        ].join("\n")
      );
      return NextResponse.json({ ok: true });
    }

    const context = await loadUserFinanceContext(user.id);

    if (text === "/accounts") {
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
    });

    if (parsed.items.length === 0) {
      await sendTelegramMessage(
        chatId,
        `🤔 Could not extract a transaction.${parsed.error ? `\n<i>${escapeTelegramHtml(parsed.error)}</i>` : ""}\nExample: <code>120 apples cash</code>`
      );
      return NextResponse.json({ ok: true });
    }

    // Build lookup maps to strictly validate IDs against user's own DB data
    const categoryMap = new Map(context.categories.map((c) => [c.id, c]));
    const accountMap = new Map(context.accounts.map((a) => [a.id, a]));
    const defaultAccount =
      context.accounts.find((a) => a.isDefault) || context.accounts[0] || null;
    const fallbackCategory = context.categories[0];
    const today = getLocalTodayString();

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
      const validCategory =
        (item.categoryId ? categoryMap.get(item.categoryId) : undefined) ||
        fallbackCategory;
      const validSubCategory = item.subCategoryId
        ? validCategory.subCategories.find((s) => s.id === item.subCategoryId) || null
        : null;
      const validAccount = item.accountId
        ? accountMap.get(item.accountId) || defaultAccount
        : defaultAccount;

      const roundedAmount = Math.round(item.amount * 100) / 100;
      const dateStr = item.transactionDate || today;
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

      return `✅ <b>₹${row.amount.toLocaleString("en-IN")}</b> (${row.type})\n   ${catLabel}${acctLabel} • ${row.transactionDate}${descLabel}`;
    });

    const undoButtons = createdRows.map((row) => [
      {
        text:
          createdRows.length > 1
            ? `🗑️ Undo ₹${row.amount.toLocaleString("en-IN")}${row.description ? ` (${row.description.slice(0, 15)})` : ""}`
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
