export const TAIPEI_TIMEZONE = "Asia/Taipei";

function monthPartsFromDate(date: Date, timeZone: string): { year: string; month: string } {
  const formatter = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  });

  const parts = formatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;

  if (!year || !month) {
    throw new Error("Unable to format month key");
  }

  return { year, month };
}

export function monthKeyFromDateInTaipei(date: Date): string {
  const { year, month } = monthPartsFromDate(date, TAIPEI_TIMEZONE);
  return `${year}-${month}`;
}

export function currentMonthKeyInTaipei(now = new Date()): string {
  return monthKeyFromDateInTaipei(now);
}

export function previousMonthKey(monthKey: string): string {
  const [yearRaw, monthRaw] = monthKey.split("-");
  const year = Number(yearRaw);
  const month = Number(monthRaw);

  if (!Number.isInteger(year) || !Number.isInteger(month)) {
    throw new Error(`Invalid month key: ${monthKey}`);
  }

  const value = new Date(Date.UTC(year, month - 2, 1));
  const outputYear = value.getUTCFullYear();
  const outputMonth = String(value.getUTCMonth() + 1).padStart(2, "0");
  return `${outputYear}-${outputMonth}`;
}

export function nextMonthKey(monthKey: string): string {
  const [yearRaw, monthRaw] = monthKey.split("-");
  const year = Number(yearRaw);
  const month = Number(monthRaw);

  if (!Number.isInteger(year) || !Number.isInteger(month)) {
    throw new Error(`Invalid month key: ${monthKey}`);
  }

  const value = new Date(Date.UTC(year, month, 1));
  const outputYear = value.getUTCFullYear();
  const outputMonth = String(value.getUTCMonth() + 1).padStart(2, "0");
  return `${outputYear}-${outputMonth}`;
}

export function isMonthInRange(monthKey: string, startMonth: string, endMonth: string): boolean {
  return monthKey >= startMonth && monthKey <= endMonth;
}

export function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  return `${year} 年 ${month} 月`;
}
