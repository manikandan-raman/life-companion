import { z } from "zod";

const TELEGRAM_API_BASE = "https://api.telegram.org";
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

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
  text: string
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
}): Promise<{ items: ParsedTelegramTransaction[]; error?: string | null }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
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

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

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

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errBody}`);
  }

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
  };
}
