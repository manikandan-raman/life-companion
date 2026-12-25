import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Formats a numeric value as INR currency using Indian digit grouping.
 * Shows no decimals for whole amounts (₹120) and 2 decimals when fractional (₹120.50).
 */
export function formatCurrency(value: number | string): string {
  const numValue = typeof value === "string" ? parseFloat(value) : value;
  const safeValue = Number.isFinite(numValue) ? numValue : 0;
  const roundedAbs =
    Math.round((Math.abs(safeValue) + Number.EPSILON) * 100) / 100;
  const signed = safeValue < 0 && roundedAbs !== 0 ? -roundedAbs : roundedAbs;
  const hasDecimals = !Number.isInteger(roundedAbs);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(signed);
}

/**
 * Formats a Date to YYYY-MM-DD string using local timezone.
 * Unlike toISOString().split("T")[0], this preserves the local date
 * instead of converting to UTC (which can shift the date by a day).
 */
export function formatDateToString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Serializes Date fields in an object to YYYY-MM-DD strings for API calls.
 * This prevents timezone shifts when JSON.stringify converts Dates to UTC ISO strings.
 */
export function serializeDateFields<T extends object>(
  data: T,
  dateFields: (keyof T)[]
): T {
  const result = { ...data } as Record<string, unknown>;
  for (const field of dateFields) {
    const value = result[field as string];
    if (value instanceof Date) {
      result[field as string] = formatDateToString(value);
    }
  }
  return result as T;
}
