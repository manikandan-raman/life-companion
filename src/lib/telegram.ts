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

export function inferTransactionType(
  text: string,
  categoryName?: string | null
): ParsedTelegramTransaction["type"] {
  return inferTypeFromTextAndCategory(
    text.toLowerCase(),
    (categoryName || "").toLowerCase()
  );
}

/**
 * Parses a strictly positive monetary amount from standalone input (e.g. "250", "₹1,250.50", "Rs. 48.5").
 * Rejects extra text, zero/negative values, and more than 2 decimal places.
 */
export function parsePositiveAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const match = trimmed.match(
    /^(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d{1,2})?)$/i
  );
  if (!match) return null;

  const numericStr = match[1].replace(/,/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(numericStr)) return null;

  const value = Number(numericStr);
  if (!Number.isFinite(value) || value <= 0) return null;

  return Math.round(value * 100) / 100;
}

export type QuickDateChoice = "today" | "yday" | "dby";

/**
 * Resolves a quick date button token ("today" | "yday" | "dby") to YYYY-MM-DD.
 */
export function resolveQuickDateChoice(
  choice: string,
  referenceDate: string = getLocalTodayString()
): string | null {
  const baseDate = isValidIsoDate(referenceDate)
    ? referenceDate
    : getLocalTodayString();

  if (choice === "today") return baseDate;
  if (choice === "yday") return shiftIsoDate(baseDate, -1);
  if (choice === "dby") return shiftIsoDate(baseDate, -2);
  return null;
}

/**
 * Parses a standalone date reply (e.g. "yesterday", "15 dec", "15/12/2026", "2026-12-15").
 * Returns null if no valid date is found or unexpected extra text remains.
 */
export function parseDateSelectionInput(
  text: string,
  referenceDate: string = getLocalTodayString()
): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const { dateStr, cleanedText } = extractDateFromText(trimmed, referenceDate);
  if (!dateStr || !isValidIsoDate(dateStr)) return null;
  if (cleanedText.replace(/^on\s+/i, "").trim().length > 0) return null;

  return dateStr;
}

/**
 * Builds the inline keyboard for quick date selection plus Cancel.
 */
export function buildDatePickerKeyboard(
  prefix: "lg_dt" | "py_dt"
): Array<Array<{ text: string; callback_data: string }>> {
  return [
    [
      { text: "Today", callback_data: `${prefix}:today` },
      { text: "Yesterday", callback_data: `${prefix}:yday` },
      { text: "Day before", callback_data: `${prefix}:dby` },
    ],
    [{ text: "✖️ Cancel", callback_data: "ses_cancel" }],
  ];
}

/**
 * Groups inline keyboard buttons into 2-column rows.
 */
export function buildTwoColumnKeyboard(
  buttons: Array<{ text: string; callback_data: string }>
): Array<Array<{ text: string; callback_data: string }>> {
  const rows: Array<Array<{ text: string; callback_data: string }>> = [];
  for (let i = 0; i < buttons.length; i += 2) {
    rows.push(buttons.slice(i, i + 2));
  }
  return rows;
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
  vegetables: ["apple", "apples", "banana", "bananas", "mango", "mangoes", "fruit", "fruits", "orange", "grapes", "papaya", "tomato", "tomatoes", "onion", "onions", "potato", "potatoes", "veggie", "veggies", "vegetable", "vegetables", "spinach", "carrot"],
  groceries: ["grocery", "groceries", "rice", "dal", "atta", "flour", "oil", "sugar", "salt", "spices", "masala", "staples", "dmart", "bigbasket", "blinkit", "zepto", "instamart"],
  dairy: ["milk", "curd", "yogurt", "paneer", "butter", "cheese", "ghee", "dairy"],
  meat_fish: ["chicken", "mutton", "fish", "prawns", "egg", "eggs", "meat", "seafood"],
  bakery: ["bread", "cake", "bun", "pastry", "bakery", "croissant"],
  tender_coconut: ["coconut", "nariyal", "elaneer"],
  snacks: ["snack", "snacks", "chips", "biscuit", "biscuits", "cookies", "namkeen", "samosa", "chaat"],
  electricity: ["electricity", "power", "bescom", "eb", "current"],
  water: ["water", "tanker", "bisleri", "can"],
  gas_cylinder: ["gas", "cylinder", "lpg", "indane", "bharatgas", "hp"],
  internet: ["internet", "wifi", "broadband", "fiber", "fibernet", "airtel", "jiofiber", "act"],
  dth_cable: ["dth", "cable", "tv", "tataplay", "tatasky", "dish"],
  mobile_recharge: ["recharge", "mobile", "prepaid", "postpaid", "sim"],
  rent: ["rent", "house", "flat", "pg"],
  petrol: ["petrol", "diesel", "fuel", "cng", "shell", "hpcl", "bpcl", "indianoil"],
  public_transport: ["auto", "metro", "bus", "cab", "uber", "ola", "rapido", "rickshaw", "train", "irctc"],
  medicines: ["medicine", "medicines", "tablet", "tablets", "pharmacy", "syrup", "medical", "apollo", "medplus", "pharmeasy"],
  doctor: ["doctor", "clinic", "consultation", "checkup", "dentist", "opd"],
  lab_tests: ["lab", "blood", "scan", "xray", "mri", "test", "diagnostic", "thyrocare"],
  restaurants: ["restaurant", "dining", "dinner", "lunch", "breakfast", "brunch", "hotel", "biryani", "dosa", "idli", "thali"],
  food_delivery: ["swiggy", "zomato", "delivery"],
  cafe: ["coffee", "cafe", "tea", "chai", "starbucks", "ccd", "latte", "espresso"],
  fast_food: ["pizza", "burger", "fries", "kfc", "mcdonalds", "dominos", "subway", "momos"],
  movies: ["movie", "movies", "cinema", "pvr", "inox", "bookmyshow", "theatre"],
  ott: ["netflix", "prime", "hotstar", "spotify", "youtube", "ott", "subscription"],
  clothes: ["clothes", "shirt", "tshirt", "jeans", "trousers", "dress", "saree", "kurta", "myntra", "ajio", "zudio"],
  footwear: ["shoes", "sandals", "slippers", "footwear", "sneakers"],
  electronics: ["electronics", "phone", "laptop", "charger", "earphones", "headphone", "amazon", "flipkart"],
  salon: ["salon", "haircut", "spa", "barber", "grooming", "parlour"],
  gym: ["gym", "fitness", "workout", "cult"],
  flights: ["flight", "flights", "indigo", "air", "airline"],
  hotels: ["stay", "resort", "airbnb", "oyo", "lodge"],
  fixed_deposit: ["fd", "fixed"],
  recurring_deposit: ["rd", "recurring"],
  mutual_funds: ["sip", "mutual", "mf", "elss", "nifty", "index"],
  stocks: ["stock", "stocks", "equity", "zerodha", "groww", "shares"],
  gold: ["gold", "sgb", "jewellery"],
  monthly_salary: ["salary", "payroll", "stipend"],
  credit_card_bill: ["cred", "card"],
  maid: ["maid", "bai", "househelp"],
  cook: ["cook", "chef"],
};

function findMatchingCategory(
  clauseLower: string,
  categories: CategoryContext[]
): {
  category: CategoryContext;
  subCategory: { id: string; name: string } | null;
  score: number;
} {
  let bestScore = 0;
  let bestCat = categories[0];
  let bestSub: { id: string; name: string } | null = null;

  const allTokens = clauseLower.split(/[^a-z0-9]+/).filter(Boolean);
  const longWords = allTokens.filter((w) => w.length >= 3);
  const shortExactTokens = allTokens.filter((w) => w.length >= 2);

  for (const cat of categories) {
    const catLower = cat.name.toLowerCase();
    let catScore = 0;
    for (const word of longWords) {
      if (catLower.includes(word)) catScore += 2;
    }
    if (catScore > bestScore) {
      bestScore = catScore;
      bestCat = cat;
      bestSub = null;
    }

    for (const sub of cat.subCategories) {
      const subLower = sub.name.toLowerCase();
      const subTokens = subLower.split(/[^a-z0-9]+/).filter(Boolean);
      let subScore = 0;

      for (const word of longWords) {
        if (subLower.includes(word)) subScore += 4;
      }
      for (const token of shortExactTokens) {
        if (subTokens.includes(token)) subScore += 4;
      }
      for (const [, synWords] of Object.entries(KEYWORD_SYNONYMS)) {
        const clauseMatchesSyn = shortExactTokens.some((w) => synWords.includes(w));
        if (!clauseMatchesSyn) continue;

        const subMatchesSyn = synWords.some((sw) =>
          sw.length >= 3 ? subLower.includes(sw) : subTokens.includes(sw)
        );
        if (subMatchesSyn) {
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

  return { category: bestCat, subCategory: bestSub, score: bestScore };
}

/**
 * Resolves a valid category and subCategory from Gemini/fallback IDs (or names),
 * preventing silent drops when Gemini mismatches parent/child IDs or omits subCategoryId.
 */
export function resolveCategoryAndSubCategory(params: {
  categoryId?: string | null;
  subCategoryId?: string | null;
  textHint?: string | null;
  categories: CategoryContext[];
}): {
  category: CategoryContext;
  subCategory: { id: string; name: string } | null;
} {
  const categoryById = new Map(params.categories.map((c) => [c.id, c]));
  const categoryByName = new Map(
    params.categories.map((c) => [c.name.trim().toLowerCase(), c])
  );

  const subById = new Map<
    string,
    { category: CategoryContext; subCategory: { id: string; name: string } }
  >();
  const subByName = new Map<
    string,
    { category: CategoryContext; subCategory: { id: string; name: string } }
  >();

  for (const cat of params.categories) {
    for (const sub of cat.subCategories) {
      subById.set(sub.id, { category: cat, subCategory: sub });
      const key = sub.name.trim().toLowerCase();
      if (!subByName.has(key)) {
        subByName.set(key, { category: cat, subCategory: sub });
      }
    }
  }

  const rawCat = params.categoryId?.trim() || null;
  const rawSub = params.subCategoryId?.trim() || null;

  let matchedCat: CategoryContext | undefined = rawCat
    ? categoryById.get(rawCat) || categoryByName.get(rawCat.toLowerCase())
    : undefined;

  let matchedSub: { id: string; name: string } | null = null;

  if (rawSub && rawSub.toLowerCase() !== "null") {
    if (matchedCat) {
      matchedSub =
        matchedCat.subCategories.find(
          (s) => s.id === rawSub || s.name.trim().toLowerCase() === rawSub.toLowerCase()
        ) || null;
    }

    // If Gemini sent a valid subCategoryId belonging to another category (or categoryId was invalid),
    // trust the subCategory and align the parent category so subCategoryId isn't dropped.
    if (!matchedSub) {
      const globalMatch =
        subById.get(rawSub) || subByName.get(rawSub.toLowerCase());
      if (globalMatch) {
        matchedCat = globalMatch.category;
        matchedSub = globalMatch.subCategory;
      }
    }
  }

  const hint = params.textHint?.trim().toLowerCase();
  if (!matchedSub && hint) {
    if (matchedCat && matchedCat.subCategories.length > 0) {
      const withinCat = findMatchingCategory(hint, [matchedCat]);
      if (withinCat.subCategory && withinCat.score > 0) {
        matchedSub = withinCat.subCategory;
      }
    } else if (!matchedCat) {
      const globalTextMatch = findMatchingCategory(hint, params.categories);
      if (globalTextMatch.score > 0) {
        matchedCat = globalTextMatch.category;
        matchedSub = globalTextMatch.subCategory;
      }
    }
  }

  return {
    category: matchedCat || params.categories[0],
    subCategory: matchedSub,
  };
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

/**
 * Checks whether a string is a valid calendar date in YYYY-MM-DD format.
 */
export function isValidIsoDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

/**
 * Shifts a YYYY-MM-DD date string by deltaDays using UTC arithmetic.
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Formats a Unix timestamp (seconds) into YYYY-MM-DD in APP_TIMEZONE.
 */
export function formatUnixSecondsToLocalDate(unixSeconds: number): string {
  const timeZone = process.env.APP_TIMEZONE || "Asia/Kolkata";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(unixSeconds * 1000));
}

function buildIsoDate(year: number, month: number, day: number): string | null {
  const fullYear = year < 100 ? 2000 + year : year;
  const candidate = `${String(fullYear).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isValidIsoDate(candidate) ? candidate : null;
}

function resolveYearlessDate(month: number, day: number, referenceDate: string): string | null {
  const refYear = Number(referenceDate.slice(0, 4));
  const thisYear = buildIsoDate(refYear, month, day);
  if (!thisYear) return null;
  // If the date is more than 1 day after the reference date, assume previous year
  if (thisYear > shiftIsoDate(referenceDate, 1)) {
    return buildIsoDate(refYear - 1, month, day) || thisYear;
  }
  return thisYear;
}

/**
 * Extracts a single explicit or relative date phrase from free-form text
 * and returns the normalized YYYY-MM-DD date plus the remaining text.
 */
export function extractDateFromText(
  text: string,
  referenceDate: string = getLocalTodayString()
): { dateStr: string | null; cleanedText: string } {
  const baseDate = isValidIsoDate(referenceDate) ? referenceDate : getLocalTodayString();

  const stripMatch = (matchText: string, index: number) => {
    const before = text.slice(0, index);
    const after = text.slice(index + matchText.length);
    return `${before} ${after}`.replace(/\s+/g, " ").trim();
  };

  // 1. ISO date: YYYY-MM-DD (optionally preceded by "on")
  const isoMatch = text.match(/(?:^|\s)(?:on\s+)?(\d{4}-\d{2}-\d{2})(?=\s|$|[.,;])/i);
  if (isoMatch && isoMatch.index !== undefined && isValidIsoDate(isoMatch[1])) {
    return { dateStr: isoMatch[1], cleanedText: stripMatch(isoMatch[0], isoMatch.index) };
  }

  // 2. Numeric DD/MM/YYYY, DD-MM-YYYY, DD/MM/YY, DD-MM-YY
  const dmyFullMatch = text.match(
    /(?:^|\s)(?:on\s+)?(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})(?=\s|$|[.,;])/i
  );
  if (dmyFullMatch && dmyFullMatch.index !== undefined) {
    const resolved = buildIsoDate(
      Number(dmyFullMatch[3]),
      Number(dmyFullMatch[2]),
      Number(dmyFullMatch[1])
    );
    if (resolved) {
      return { dateStr: resolved, cleanedText: stripMatch(dmyFullMatch[0], dmyFullMatch.index) };
    }
  }

  // 3. DD MMM (YYYY/YY) e.g. "15 dec", "15th Dec 2026", "on 5-Dec-26"
  const monthNamesPattern = Object.keys(MONTH_NAME_MAP).join("|");
  const dMonMatch = text.match(
    new RegExp(
      `(?:^|\\s)(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?[\\s-]+(${monthNamesPattern})(?:[\\s,-]+(\\d{2}|\\d{4}))?(?=\\s|$|[.,;])`,
      "i"
    )
  );
  if (dMonMatch && dMonMatch.index !== undefined) {
    const day = Number(dMonMatch[1]);
    const month = MONTH_NAME_MAP[dMonMatch[2].toLowerCase()];
    const resolved = dMonMatch[3]
      ? buildIsoDate(Number(dMonMatch[3]), month, day)
      : resolveYearlessDate(month, day, baseDate);
    if (resolved) {
      return { dateStr: resolved, cleanedText: stripMatch(dMonMatch[0], dMonMatch.index) };
    }
  }

  // 4. MMM DD (YYYY/YY) e.g. "dec 15", "Dec 15, 2026", "on December 5th"
  const monDMatch = text.match(
    new RegExp(
      `(?:^|\\s)(?:on\\s+)?(${monthNamesPattern})[\\s-]+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{2}|\\d{4}))?(?=\\s|$|[.,;])`,
      "i"
    )
  );
  if (monDMatch && monDMatch.index !== undefined) {
    const month = MONTH_NAME_MAP[monDMatch[1].toLowerCase()];
    const day = Number(monDMatch[2]);
    const resolved = monDMatch[3]
      ? buildIsoDate(Number(monDMatch[3]), month, day)
      : resolveYearlessDate(month, day, baseDate);
    if (resolved) {
      return { dateStr: resolved, cleanedText: stripMatch(monDMatch[0], monDMatch.index) };
    }
  }

  // 5. Numeric DD/MM or DD-MM without year
  const dmyShortMatch = text.match(
    /(?:^|\s)(?:on\s+)?(\d{1,2})[/-](\d{1,2})(?=\s|$|[.,;])/i
  );
  if (dmyShortMatch && dmyShortMatch.index !== undefined) {
    const resolved = resolveYearlessDate(
      Number(dmyShortMatch[2]),
      Number(dmyShortMatch[1]),
      baseDate
    );
    if (resolved) {
      return { dateStr: resolved, cleanedText: stripMatch(dmyShortMatch[0], dmyShortMatch.index) };
    }
  }

  // 6. Relative phrases: "day before yesterday", "N days ago", "last <weekday>", "yesterday", "today"
  const dbyMatch = text.match(/(?:^|\s)(?:on\s+)?day\s+before\s+yesterday(?=\s|$|[.,;])/i);
  if (dbyMatch && dbyMatch.index !== undefined) {
    return {
      dateStr: shiftIsoDate(baseDate, -2),
      cleanedText: stripMatch(dbyMatch[0], dbyMatch.index),
    };
  }

  const daysAgoMatch = text.match(/(?:^|\s)(\d{1,3})\s+days?\s+ago(?=\s|$|[.,;])/i);
  if (daysAgoMatch && daysAgoMatch.index !== undefined) {
    const days = Number(daysAgoMatch[1]);
    if (days >= 0 && days <= 365) {
      return {
        dateStr: shiftIsoDate(baseDate, -days),
        cleanedText: stripMatch(daysAgoMatch[0], daysAgoMatch.index),
      };
    }
  }

  const weekdayPattern = Object.keys(WEEKDAY_MAP).join("|");
  const lastWeekdayMatch = text.match(
    new RegExp(`(?:^|\\s)(?:on\\s+)?last\\s+(${weekdayPattern})(?=\\s|$|[.,;])`, "i")
  );
  if (lastWeekdayMatch && lastWeekdayMatch.index !== undefined) {
    const targetDay = WEEKDAY_MAP[lastWeekdayMatch[1].toLowerCase()];
    const [y, m, d] = baseDate.split("-").map(Number);
    const currentDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const diff = (currentDay - targetDay + 7) % 7 || 7;
    return {
      dateStr: shiftIsoDate(baseDate, -diff),
      cleanedText: stripMatch(lastWeekdayMatch[0], lastWeekdayMatch.index),
    };
  }

  const yesterdayMatch = text.match(/(?:^|\s)(?:on\s+)?yesterday(?=\s|$|[.,;])/i);
  if (yesterdayMatch && yesterdayMatch.index !== undefined) {
    return {
      dateStr: shiftIsoDate(baseDate, -1),
      cleanedText: stripMatch(yesterdayMatch[0], yesterdayMatch.index),
    };
  }

  const todayMatch = text.match(/(?:^|\s)(?:on\s+)?today(?=\s|$|[.,;])/i);
  if (todayMatch && todayMatch.index !== undefined) {
    return {
      dateStr: baseDate,
      cleanedText: stripMatch(todayMatch[0], todayMatch.index),
    };
  }

  return { dateStr: null, cleanedText: text.trim() };
}

/**
 * Deterministic fallback parser for simple text messages (e.g. "48 medicines", "120 apples cash yesterday")
 * used automatically when Gemini returns a transient 503/429 error.
 */
export function parseSimpleTextFallback(params: {
  text: string;
  categories: CategoryContext[];
  accounts: AccountContext[];
  referenceDate?: string;
}): ParsedTelegramTransaction[] {
  if (params.categories.length === 0) return [];

  const baseDate =
    params.referenceDate && isValidIsoDate(params.referenceDate)
      ? params.referenceDate
      : getLocalTodayString();

  const sharedDateInfo = extractDateFromText(params.text, baseDate);
  const sharedDate = sharedDateInfo.dateStr || baseDate;

  const clauses = params.text
    // Split on "and" or commas that aren't numeric thousands separators (e.g. "1,250.50", "1,25,000")
    .split(/(?<!\d),|,(?!\d{2,3}(?:,|\.\d{1,2}|\b))|\band\b/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const sharedAccount = findMatchingAccount(
    params.text.toLowerCase(),
    params.accounts
  );

  const items: ParsedTelegramTransaction[] = [];

  for (const clause of clauses) {
    // Strip date phrase before matching amount so "15 dec 120 apples" doesn't treat "15" as the amount
    const clauseDateInfo = extractDateFromText(clause, baseDate);
    const clauseWithoutDate = clauseDateInfo.cleanedText;
    const itemDate = clauseDateInfo.dateStr || sharedDate;

    const amountMatch = clauseWithoutDate.match(
      /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i
    );
    if (!amountMatch) continue;

    const amount = parseFloat(amountMatch[1].replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const clauseLower = clauseWithoutDate.toLowerCase();
    const account =
      findMatchingAccount(clauseLower, params.accounts) || sharedAccount;
    const { category, subCategory } = findMatchingCategory(
      clauseLower,
      params.categories
    );

    const cleanedDesc = clauseWithoutDate
      .replace(amountMatch[0], "")
      .replace(/\b(rs|inr|rupees|via|from|on|paid|spent|bought|for)\b/gi, "")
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
      transactionDate: itemDate,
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
): Promise<number | null> {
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
    return null;
  }

  try {
    const payload = (await res.json()) as {
      result?: { message_id?: number };
    };
    return payload.result?.message_id ?? null;
  } catch {
    return null;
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
  referenceDate?: string;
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

  const today =
    params.referenceDate && isValidIsoDate(params.referenceDate)
      ? params.referenceDate
      : getLocalTodayString();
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
2. Always pick a valid "categoryId" from the list above AND the best matching "subCategoryId" from that exact category's "subCategories" array. Only set "subCategoryId" to null if that category has no subCategories or genuinely none apply.
3. Match "accountId" from the account names mentioned (e.g. "hdfc", "cash", "icici", "upi" -> bank account). If unspecified, use the default account (${defaultAccount ? `"${defaultAccount.id}" (${defaultAccount.name})` : "null"}).
4. Put specific item details (like "Apples", "Bananas", "Petrol") in "description". Put extra context in "notes" if helpful, otherwise null.
5. Extract and normalize "transactionDate" as YYYY-MM-DD against reference date ${today}:
   - Relative dates: "today", "yesterday", "day before yesterday", "N days ago", "last monday/friday/etc."
   - Explicit dates: "2026-12-15", "15/12/2026", "15-12-26", "15 dec", "15th Dec 2026", "dec 15", "15/12" (DD/MM order — Indian format).
   - If month/day has no year and would be more than 1 day after ${today}, assume the previous year.
   - If no date is mentioned, default to "${today}".
   - Never put date words (e.g. "yesterday", "15 dec") into "description".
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
        const normalizedItems = validated.items.map((item) => ({
          ...item,
          transactionDate: isValidIsoDate(item.transactionDate)
            ? item.transactionDate
            : null,
        }));

        return {
          items: normalizedItems,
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
      referenceDate: today,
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
