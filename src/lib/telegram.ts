import { z } from "zod";

const TELEGRAM_API_BASE = "https://api.telegram.org";
const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

export interface CategoryContext {
  id: string;
  name: string;
  subCategories: Array<{ id: string; name: string }>;
}

export interface AccountContext {
  id: string;
  name: string;
  type: string;
  isDefault: boolean | null;
}

const parsedItemSchema = z.object({
  type: z.enum(["income", "needs", "wants", "savings", "investments"]),
  amount: z.coerce.number().positive(),
  description: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  subCategoryId: z.string().nullable().optional(),
  accountId: z.string().nullable().optional(),
  transactionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

const geminiParseResponseSchema = z.object({
  items: z.array(parsedItemSchema),
  error: z.string().nullable().optional(),
});

export type ParsedTelegramTransaction = z.infer<typeof parsedItemSchema>;

export class GeminiTransientError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function inferBudgetPaymentType(
  itemName: string,
  categoryName?: string | null
): "needs" | "wants" | "savings" | "investments" {
  const inferred = inferTypeFromTextAndCategory(
    itemName.toLowerCase(),
    (categoryName || "").toLowerCase()
  );
  return inferred === "income" ? "needs" : inferred;
}

export function matchAccountFromText(
  text: string,
  accounts: AccountContext[]
): AccountContext | null {
  return findMatchingAccount(text.toLowerCase(), accounts);
}

function inferTypeFromTextAndCategory(
  textLower: string,
  categoryNameLower: string
): ParsedTelegramTransaction["type"] {
  if (
    categoryNameLower.includes("salary") ||
    categoryNameLower.includes("income") ||
    /\b(salary|bonus|refund|cashback|dividend|received)\b/.test(textLower)
  ) {
    return "income";
  }
  if (
    categoryNameLower.includes("investment") ||
    /\b(sip|mutual fund|stock|equity|gold|nps|crypto)\b/.test(textLower)
  ) {
    return "investments";
  }
  if (
    categoryNameLower.includes("saving") ||
    /\b(emergency fund|fd|fixed deposit|rd|ppf)\b/.test(textLower)
  ) {
    return "savings";
  }
  if (
    categoryNameLower.includes("dining") ||
    categoryNameLower.includes("entertainment") ||
    categoryNameLower.includes("shopping") ||
    categoryNameLower.includes("personal care") ||
    categoryNameLower.includes("travel") ||
    categoryNameLower.includes("hobbies") ||
    categoryNameLower.includes("festival") ||
    /\b(swiggy|zomato|coffee|cafe|movie|pizza|burger|dinner|lunch|gift|salon)\b/.test(
      textLower
    )
  ) {
    return "wants";
  }
  return "needs";
}

function findMatchingAccount(
  clauseLower: string,
  accounts: AccountContext[]
): AccountContext | null {
  for (const acc of accounts) {
    const accLower = acc.name.toLowerCase();
    const tokens = accLower.split(/[\s\-_/]+/).filter((t) => t.length >= 3);
    if (
      clauseLower.includes(accLower) ||
      tokens.some((t) => new RegExp(`\\b${t}\\b`).test(clauseLower))
    ) {
      return acc;
    }
  }
  if (/\bupi\b/.test(clauseLower)) {
    const bankAcc = accounts.find((a) => a.type === "bank");
    if (bankAcc) return bankAcc;
  }
  return accounts.find((a) => a.isDefault) || accounts[0] || null;
}

const KEYWORD_SYNONYMS: Record<string, string[]> = {
  vegetables: ["apple", "apples", "banana", "bananas", "mango", "mangoes", "fruit", "fruits", "orange", "grapes", "papaya", "tomato", "onion", "potato", "veggie", "veggies"],
  medicines: ["medicine", "medicines", "tablet", "tablets", "pharmacy", "syrup", "medical"],
  petrol: ["petrol", "diesel", "fuel", "gas"],
  public_transport: ["auto", "metro", "bus", "cab", "uber", "ola", "rapido"],
  food_delivery: ["swiggy", "zomato"],
  dairy: ["milk", "curd", "paneer", "butter", "cheese", "dairy"],
  bakery: ["bread", "cake", "bun", "bakery"],
  snacks: ["snack", "snacks", "chips", "biscuit", "cookies"],
};

function findMatchingCategory(
  clauseLower: string,
  categories: CategoryContext[]
): { category: CategoryContext; subCategory: { id: string; name: string } | null } {
  let bestScore = 0;
  let bestCat = categories[0];
  let bestSub: { id: string; name: string } | null = null;

  const words = clauseLower.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);

  for (const cat of categories) {
    const catLower = cat.name.toLowerCase();
    let catScore = 0;
    for (const word of words) {
      if (catLower.includes(word)) catScore += 2;
    }
    if (catScore > bestScore) {
      bestScore = catScore;
      bestCat = cat;
      bestSub = null;
    }

    for (const sub of cat.subCategories) {
      const subLower = sub.name.toLowerCase();
      let subScore = 0;
      for (const word of words) {
        if (subLower.includes(word)) subScore += 4;
      }
      for (const [, synWords] of Object.entries(KEYWORD_SYNONYMS)) {
        if (
          words.some((w) => synWords.includes(w)) &&
          synWords.some((sw) => subLower.includes(sw))
        ) {
          subScore += 3;
        }
      }
      if (subScore > bestScore) {
        bestScore = subScore;
        bestCat = cat;
        bestSub = sub;
      }
    }
  }

  return { category: bestCat, subCategory: bestSub };
}

/**
 * Deterministic fallback parser for simple text messages (e.g. "48 medicines", "120 apples cash")
 * used automatically when Gemini returns a transient 503/429 error.
 */
export function parseSimpleTextFallback(params: {
  text: string;
  categories: CategoryContext[];
  accounts: AccountContext[];
}): ParsedTelegramTransaction[] {
  if (params.categories.length === 0) return [];

  const today = getLocalTodayString();
  const clauses = params.text
    .split(/,|\band\b/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const sharedAccount = findMatchingAccount(
    params.text.toLowerCase(),
    params.accounts
  );

  const items: ParsedTelegramTransaction[] = [];

  for (const clause of clauses) {
    const amountMatch = clause.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)/i);
    if (!amountMatch) continue;

    const amount = parseFloat(amountMatch[1]);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const clauseLower = clause.toLowerCase();
    const account =
      findMatchingAccount(clauseLower, params.accounts) || sharedAccount;
    const { category, subCategory } = findMatchingCategory(
      clauseLower,
      params.categories
    );

    const cleanedDesc = clause
      .replace(amountMatch[0], "")
      .replace(/\b(rs|inr|rupees|via|from|on|paid|spent|bought|for|yesterday|today)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    items.push({
      type: inferTypeFromTextAndCategory(clauseLower, category.name.toLowerCase()),
      amount,
      description: cleanedDesc || subCategory?.name || category.name,
      notes: "Logged via Telegram (quick fallback)",
      categoryId: category.id,
      subCategoryId: subCategory?.id || null,
      accountId: account?.id || null,
      transactionDate: today,
    });
  }

  return items;
}

function getBotToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  }
  return token;
}

/**
 * Returns today's date as YYYY-MM-DD in the configured local timezone (defaults to Asia/Kolkata).
 */
export function getLocalTodayString(): string {
  const timeZone = process.env.APP_TIMEZONE || "Asia/Kolkata";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Returns local { year, month, dateStr } in the configured timezone.
 */
export function getLocalTodayParts(): {
  year: number;
  month: number;
  dateStr: string;
} {
  const dateStr = getLocalTodayString();
  const [yearStr, monthStr] = dateStr.split("-");
  return {
    year: Number(yearStr),
    month: Number(monthStr),
    dateStr,
  };
}

/**
 * Sends a text message to a Telegram chat, optionally with inline keyboard buttons.
 */
export async function sendTelegramMessage(
  chatId: string | number,
  text: string,
  replyMarkup?: {
    inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
  }
): Promise<void> {
  const token = getBotToken();
  const res = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("Telegram sendMessage failed:", res.status, errText);
  }
}

/**
 * Edits an existing Telegram message (e.g., after pressing Undo).
 */
export async function editTelegramMessage(
  chatId: string | number,
  messageId: number,
  text: string,
  replyMarkup?: {
    inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
  }
): Promise<void> {
  const token = getBotToken();
  const res = await fetch(`${TELEGRAM_API_BASE}/bot${token}/editMessageText`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: "HTML",
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("Telegram editMessageText failed:", res.status, errText);
  }
}

/**
 * Updates inline keyboard buttons on an existing Telegram message.
 */
export async function editTelegramReplyMarkup(
  chatId: string | number,
  messageId: number,
  inlineKeyboard: Array<Array<{ text: string; callback_data: string }>>
): Promise<void> {
  const token = getBotToken();
  const res = await fetch(
    `${TELEGRAM_API_BASE}/bot${token}/editMessageReplyMarkup`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: inlineKeyboard },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    console.error("Telegram editMessageReplyMarkup failed:", res.status, errText);
  }
}

/**
 * Acknowledges a Telegram callback query to clear the button loading state.
 */
export async function answerTelegramCallbackQuery(
  callbackQueryId: string,
  text?: string
): Promise<void> {
  const token = getBotToken();
  const res = await fetch(
    `${TELEGRAM_API_BASE}/bot${token}/answerCallbackQuery`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        ...(text ? { text } : {}),
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    console.error("Telegram answerCallbackQuery failed:", res.status, errText);
  }
}

/**
 * Downloads a Telegram file (e.g., voice note .ogg) as a Buffer.
 */
export async function downloadTelegramFile(
  fileId: string
): Promise<{ buffer: Buffer; mimeType: string }> {
  const token = getBotToken();

  const fileMetaRes = await fetch(
    `${TELEGRAM_API_BASE}/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`
  );
  if (!fileMetaRes.ok) {
    throw new Error(`Telegram getFile failed: ${fileMetaRes.status}`);
  }

  const fileMeta = (await fileMetaRes.json()) as {
    ok: boolean;
    result?: { file_path?: string };
  };

  const filePath = fileMeta.result?.file_path;
  if (!fileMeta.ok || !filePath) {
    throw new Error("Telegram getFile returned no file_path");
  }

  const fileRes = await fetch(
    `${TELEGRAM_API_BASE}/file/bot${token}/${filePath}`
  );
  if (!fileRes.ok) {
    throw new Error(`Telegram file download failed: ${fileRes.status}`);
  }

  const arrayBuffer = await fileRes.arrayBuffer();
  const mimeType = filePath.endsWith(".oga") || filePath.endsWith(".ogg")
    ? "audio/ogg"
    : fileRes.headers.get("content-type") || "audio/ogg";

  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType,
  };
}

/**
 * Escapes HTML special characters for Telegram HTML parse_mode.
 */
export function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Uses Gemini (free tier) to parse either text or a voice note into one or more
 * structured transactions matched against the user's actual categories & accounts.
 */
export async function parseTransactionWithGemini(params: {
  text?: string;
  audio?: { buffer: Buffer; mimeType: string };
  categories: CategoryContext[];
  accounts: AccountContext[];
}): Promise<{
  items: ParsedTelegramTransaction[];
  error?: string | null;
  usedFallback?: boolean;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const primaryModel = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL?.trim();
  const modelsToTry = fallbackModel && fallbackModel !== primaryModel
    ? [primaryModel, fallbackModel]
    : [primaryModel];

  const today = getLocalTodayString();
  const defaultAccount =
    params.accounts.find((a) => a.isDefault) || params.accounts[0] || null;

  const systemPrompt = `You are a personal finance assistant for an Indian user (currency INR / ₹).
Your job is to extract one or more financial transactions from the user's message or voice note.

Today's date (YYYY-MM-DD): ${today}

Available transaction types:
- "income": salary, bonus, refund, cashback, dividend, money received
- "needs": essentials like groceries, vegetables, fruits, dairy, utilities, rent, petrol, commute, medicines, household help
- "wants": discretionary like dining out, Swiggy/Zomato, coffee, movies, shopping, travel, gifts
- "savings": emergency fund, FD, RD, PPF, transfer to savings
- "investments": mutual funds, SIP, stocks, gold, NPS, crypto

Available categories and subCategories (use exact UUIDs):
${JSON.stringify(params.categories)}

Available accounts (use exact UUIDs):
${JSON.stringify(params.accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, isDefault: a.isDefault })))}

Rules:
1. If the message lists multiple distinct items with individual amounts (e.g. "120 apples and 80 onions cash"), return multiple items in "items" so each item gets the best category/subCategory and description.
2. Always pick a valid "categoryId" from the list above. Pick the closest "subCategoryId" belonging to that category, or null if none fits.
3. Match "accountId" from the account names mentioned (e.g. "hdfc", "cash", "icici", "upi" -> bank account). If unspecified, use the default account (${defaultAccount ? `"${defaultAccount.id}" (${defaultAccount.name})` : "null"}).
4. Put specific item details (like "Apples", "Bananas", "Petrol") in "description". Put extra context in "notes" if helpful, otherwise null.
5. Resolve relative dates like "yesterday" against ${today}. Default to "${today}".
6. Round "amount" to at most 2 decimal places.
7. If the input has no recognizable transaction or amount, return { "items": [], "error": "short helpful reason" }.

Return ONLY valid JSON matching:
{
  "items": [
    {
      "type": "needs",
      "amount": 120,
      "description": "Apples",
      "notes": null,
      "categoryId": "uuid",
      "subCategoryId": "uuid-or-null",
      "accountId": "uuid-or-null",
      "transactionDate": "${today}"
    }
  ],
  "error": null
}`;

  const parts: Array<Record<string, unknown>> = [{ text: systemPrompt }];

  if (params.text) {
    parts.push({ text: `User message: ${params.text}` });
  }

  if (params.audio) {
    parts.push({
      inlineData: {
        mimeType: params.audio.mimeType,
        data: params.audio.buffer.toString("base64"),
      },
    });
    parts.push({
      text: "Transcribe this voice note and extract the transaction(s) following the rules above.",
    });
  }

  let lastError: Error | null = null;

  for (const model of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });

      if (res.ok) {
        const payload = (await res.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ text?: string }>;
            };
          }>;
        };

        const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
          throw new Error("Gemini returned an empty response");
        }

        const parsedJson = JSON.parse(rawText);
        const validated = geminiParseResponseSchema.parse(parsedJson);

        return {
          items: validated.items,
          error: validated.error,
          usedFallback: false,
        };
      }

      const errBody = await res.text();
      const isTransient = res.status === 429 || res.status >= 500;
      lastError = isTransient
        ? new GeminiTransientError(
            res.status,
            `Gemini API error (${res.status}): ${errBody}`
          )
        : new Error(`Gemini API error (${res.status}): ${errBody}`);

      if (!isTransient) {
        throw lastError;
      }

      if (attempt === 0) {
        await sleep(800);
      }
    }
  }

  // If Gemini is temporarily overloaded (503/429), fall back to local text parser
  if (params.text && lastError instanceof GeminiTransientError) {
    const fallbackItems = parseSimpleTextFallback({
      text: params.text,
      categories: params.categories,
      accounts: params.accounts,
    });
    if (fallbackItems.length > 0) {
      return {
        items: fallbackItems,
        error: null,
        usedFallback: true,
      };
    }
  }

  throw lastError || new Error("Gemini request failed");
}
