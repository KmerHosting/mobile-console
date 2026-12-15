// Formatting helpers. They take the locale so screens follow the app's language.

export function usdFromMicros(micros: number | null | undefined, locale = "en-US") {
  return usd(micros == null ? null : micros / 1_000_000, locale);
}

export function usd(amount: number | string | null | undefined, locale = "en-US") {
  const value = typeof amount === "string" ? Number(amount) : amount;
  if (value == null || !Number.isFinite(value)) return "—";
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

function parse(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: string | null | undefined, locale = "en-US") {
  const date = parse(value);
  if (!date) return "—";
  try {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatDateTime(value: string | null | undefined, locale = "en-US") {
  const date = parse(value);
  if (!date) return "—";
  try {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace("T", " ");
  }
}

/** Whole days from now until the date; negative once it has passed. */
export function daysUntil(value: string | null | undefined, now = Date.now()) {
  const date = parse(value);
  if (!date) return null;
  return Math.ceil((date.getTime() - now) / 86_400_000);
}

export function relativeTime(value: string | null | undefined, language: "en" | "fr", now = Date.now()) {
  const date = parse(value);
  if (!date) return "—";
  const seconds = Math.round((date.getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [["year", 31_536_000], ["month", 2_592_000], ["day", 86_400], ["hour", 3_600], ["minute", 60]];
  try {
    const rtf = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
    for (const [unit, size] of units) if (abs >= size) return rtf.format(Math.round(seconds / size), unit);
    return rtf.format(0, "minute");
  } catch {
    return formatDateTime(value, language === "fr" ? "fr-FR" : "en-US");
  }
}

export function bytes(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value) || value < 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size >= 10 || unit === 0 ? Math.round(size) : size.toFixed(1)} ${units[unit]}`;
}

export function percent(used: number | null | undefined, total: number | string | null | undefined) {
  const limit = typeof total === "string" ? Number(total) : total;
  if (used == null || limit == null || !Number.isFinite(limit) || limit <= 0) return null;
  return Math.max(0, Math.min(1, used / limit));
}

export function initials(name: string | null | undefined) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "K";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
