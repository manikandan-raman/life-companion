import { describe, it, expect } from "vitest";
import {
  formatCurrency,
  formatDateToString,
  serializeDateFields,
} from "../lib/utils";
import {
  isValidIsoDate,
  shiftIsoDate,
  extractDateFromText,
  parseSimpleTextFallback,
  resolveCategoryAndSubCategory,
  parsePositiveAmount,
  resolveQuickDateChoice,
  parseDateSelectionInput,
  inferTransactionType,
  buildDatePickerKeyboard,
  buildTwoColumnKeyboard,
} from "../lib/telegram";
import { escapeCsvCell, buildCsv } from "../lib/csv";
import { transactionSchema } from "../schemas/transaction";

describe("formatCurrency", () => {
  it("always formats INR numbers with 2 decimal places by default", () => {
    expect(formatCurrency(0)).toBe("₹0.00");
    expect(formatCurrency(24)).toBe("₹24.00");
    expect(formatCurrency(120)).toBe("₹120.00");
    expect(formatCurrency("120.00")).toBe("₹120.00");
    expect(formatCurrency(100000)).toBe("₹1,00,000.00");
  });

  it("drops trailing .00 for whole numbers when alwaysDecimals is false", () => {
    expect(formatCurrency(0, { alwaysDecimals: false })).toBe("₹0");
    expect(formatCurrency(120, { alwaysDecimals: false })).toBe("₹120");
    expect(formatCurrency(100000, { alwaysDecimals: false })).toBe("₹1,00,000");
    expect(formatCurrency(120.5, { alwaysDecimals: false })).toBe("₹120.50");
  });

  it("formats fractional INR amounts with exactly 2 decimal places", () => {
    expect(formatCurrency(120.5)).toBe("₹120.50");
    expect(formatCurrency("48.99")).toBe("₹48.99");
    expect(formatCurrency(10.1 + 20.2)).toBe("₹30.30");
  });

  it("handles negative zeros and invalid inputs safely", () => {
    expect(formatCurrency(-0.001)).toBe("₹0.00");
    expect(formatCurrency(-45.5)).toBe("-₹45.50");
    expect(formatCurrency("not-a-number")).toBe("₹0.00");
  });
});

describe("date helpers", () => {
  it("serializes local dates without UTC shifts", () => {
    const d = new Date(2026, 11, 25, 0, 30, 0);
    expect(formatDateToString(d)).toBe("2026-12-25");
    expect(
      serializeDateFields({ transactionDate: d, amount: 10 }, [
        "transactionDate",
      ])
    ).toEqual({
      transactionDate: "2026-12-25",
      amount: 10,
    });
  });

  it("validates real calendar dates", () => {
    expect(isValidIsoDate("2026-12-25")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
  });

  it("shifts dates across month and year boundaries", () => {
    expect(shiftIsoDate("2026-01-01", -1)).toBe("2025-12-31");
    expect(shiftIsoDate("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("extractDateFromText", () => {
  const ref = "2026-12-25";

  it("extracts relative date expressions", () => {
    expect(extractDateFromText("450 petrol yesterday", ref)).toEqual({
      dateStr: "2026-12-24",
      cleanedText: "450 petrol",
    });
    expect(extractDateFromText("450 petrol day before yesterday", ref)).toEqual(
      { dateStr: "2026-12-23", cleanedText: "450 petrol" }
    );
    expect(extractDateFromText("450 petrol 3 days ago", ref)).toEqual({
      dateStr: "2026-12-22",
      cleanedText: "450 petrol",
    });
    expect(extractDateFromText("300 lunch last friday", ref)).toEqual({
      dateStr: "2026-12-18",
      cleanedText: "300 lunch",
    });
    expect(extractDateFromText("300 lunch last monday", ref)).toEqual({
      dateStr: "2026-12-21",
      cleanedText: "300 lunch",
    });
  });

  it("extracts explicit Indian and ISO date formats", () => {
    expect(extractDateFromText("15 dec 120 apples", ref)).toEqual({
      dateStr: "2026-12-15",
      cleanedText: "120 apples",
    });
    expect(extractDateFromText("120 apples on Dec 15th, 2026", ref)).toEqual({
      dateStr: "2026-12-15",
      cleanedText: "120 apples",
    });
    expect(extractDateFromText("48.50 meds 15/12/2026", ref)).toEqual({
      dateStr: "2026-12-15",
      cleanedText: "48.50 meds",
    });
    expect(extractDateFromText("200 dinner 20-12-26", ref)).toEqual({
      dateStr: "2026-12-20",
      cleanedText: "200 dinner",
    });
    expect(extractDateFromText("200 dinner 2026-12-18", ref)).toEqual({
      dateStr: "2026-12-18",
      cleanedText: "200 dinner",
    });
    expect(extractDateFromText("100 snacks 28/12", "2027-01-02")).toEqual({
      dateStr: "2026-12-28",
      cleanedText: "100 snacks",
    });
  });
});

describe("parseSimpleTextFallback & category resolution", () => {
  const categories = [
    {
      id: "11111111-1111-1111-1111-111111111111",
      name: "Food",
      subCategories: [
        { id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", name: "Vegetables" },
      ],
    },
    {
      id: "22222222-2222-2222-2222-222222222222",
      name: "Health",
      subCategories: [
        { id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", name: "Medicines" },
      ],
    },
  ];
  const accounts = [
    {
      id: "99999999-9999-9999-9999-999999999999",
      name: "HDFC Bank",
      type: "bank",
      isDefault: true,
    },
  ];

  it("parses comma-formatted amounts without splitting clauses", () => {
    const res = parseSimpleTextFallback({
      text: "15 dec 1,250.50 medicines",
      categories,
      accounts,
      referenceDate: "2026-12-25",
    });
    expect(res).toHaveLength(1);
    expect(res[0].amount).toBe(1250.5);
    expect(res[0].transactionDate).toBe("2026-12-15");
    expect(res[0].subCategoryId).toBe("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");

    const indian = parseSimpleTextFallback({
      text: "1,25,000.50 salary hdfc",
      categories,
      accounts,
      referenceDate: "2026-12-25",
    });
    expect(indian).toHaveLength(1);
    expect(indian[0].amount).toBe(125000.5);
  });

  it("splits multiple items with per-clause dates", () => {
    const res = parseSimpleTextFallback({
      text: "120 apples yesterday and 80 onions today",
      categories,
      accounts,
      referenceDate: "2026-12-25",
    });
    expect(res).toHaveLength(2);
    expect(res[0].transactionDate).toBe("2026-12-24");
    expect(res[1].transactionDate).toBe("2026-12-25");

    const noSpaceComma = parseSimpleTextFallback({
      text: "120 apples,80 onions",
      categories,
      accounts,
      referenceDate: "2026-12-25",
    });
    expect(noSpaceComma).toHaveLength(2);
  });

  it("aligns mismatched category/subCategory IDs", () => {
    const resolved = resolveCategoryAndSubCategory({
      categoryId: categories[0].id,
      subCategoryId: categories[1].subCategories[0].id,
      categories,
    });
    expect(resolved.category.id).toBe(categories[1].id);
    expect(resolved.subCategory?.id).toBe(categories[1].subCategories[0].id);
  });
});

describe("guided telegram /log and /pay helpers", () => {
  it("parses valid positive amounts and rejects invalid input", () => {
    expect(parsePositiveAmount("250")).toBe(250);
    expect(parsePositiveAmount("₹1,250.50")).toBe(1250.5);
    expect(parsePositiveAmount("Rs. 48.5")).toBe(48.5);
    expect(parsePositiveAmount("INR 1,25,000")).toBe(125000);
    expect(parsePositiveAmount("0")).toBeNull();
    expect(parsePositiveAmount("-50")).toBeNull();
    expect(parsePositiveAmount("12.345")).toBeNull();
    expect(parsePositiveAmount("120 apples")).toBeNull();
    expect(parsePositiveAmount("")).toBeNull();
  });

  it("resolves quick date buttons against the reference date", () => {
    expect(resolveQuickDateChoice("today", "2026-12-26")).toBe("2026-12-26");
    expect(resolveQuickDateChoice("yday", "2026-12-26")).toBe("2026-12-25");
    expect(resolveQuickDateChoice("dby", "2026-12-26")).toBe("2026-12-24");
    expect(resolveQuickDateChoice("invalid", "2026-12-26")).toBeNull();
  });

  it("parses standalone date replies and rejects mixed text", () => {
    expect(parseDateSelectionInput("yesterday", "2026-12-26")).toBe("2026-12-25");
    expect(parseDateSelectionInput("15 dec", "2026-12-26")).toBe("2026-12-15");
    expect(parseDateSelectionInput("15/12/2026", "2026-12-26")).toBe("2026-12-15");
    expect(parseDateSelectionInput("2 days ago", "2026-12-26")).toBe("2026-12-24");
    expect(parseDateSelectionInput("500 yesterday", "2026-12-26")).toBeNull();
    expect(parseDateSelectionInput("not a date", "2026-12-26")).toBeNull();
  });

  it("infers transaction type including income", () => {
    expect(inferTransactionType("Monthly Salary", "Income")).toBe("income");
    expect(inferTransactionType("Mutual Fund SIP", "Investments")).toBe("investments");
    expect(inferTransactionType("Fixed Deposit", "Savings")).toBe("savings");
    expect(inferTransactionType("Swiggy", "Dining Out")).toBe("wants");
    expect(inferTransactionType("Vegetables", "Food & Groceries")).toBe("needs");
  });

  it("builds compact inline keyboards within Telegram callback limits", () => {
    const logKb = buildDatePickerKeyboard("lg_dt");
    const payKb = buildDatePickerKeyboard("py_dt");
    for (const row of [...logKb, ...payKb]) {
      for (const btn of row) {
        expect(btn.callback_data.length).toBeLessThanOrEqual(64);
      }
    }

    const twoCol = buildTwoColumnKeyboard([
      { text: "A", callback_data: "a" },
      { text: "B", callback_data: "b" },
      { text: "C", callback_data: "c" },
    ]);
    expect(twoCol).toHaveLength(2);
    expect(twoCol[0]).toHaveLength(2);
    expect(twoCol[1]).toHaveLength(1);
  });
});

describe("csv helpers", () => {
  it("escapes quotes, commas, and spreadsheet formulas", () => {
    expect(escapeCsvCell("plain")).toBe("plain");
    expect(escapeCsvCell('a, "b"')).toBe('"a, ""b"""');
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(buildCsv(["Desc", "Amount"], [["Apples, fresh", 120.5]])).toBe(
      '\uFEFFDesc,Amount\r\n"Apples, fresh",120.5'
    );
  });
});

describe("transactionSchema", () => {
  it("accepts valid decimal amounts and rejects invalid ones", () => {
    const base = {
      type: "needs",
      categoryId: "11111111-1111-4111-8111-111111111111",
      transactionDate: "2026-12-25",
    };
    expect(transactionSchema.safeParse({ ...base, amount: 48.5 }).success).toBe(
      true
    );
    expect(transactionSchema.safeParse({ ...base, amount: 0 }).success).toBe(
      false
    );
    expect(
      transactionSchema.safeParse({ ...base, amount: 10.123 }).success
    ).toBe(false);
  });
});
