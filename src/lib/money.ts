/**
 * Hard-coded rather than read from Intl: if the server and a phone disagreed
 * about a currency's decimals, amounts would be wrong by a factor of 100.
 */
export const CURRENCIES = {
  AED: { name: "UAE dirham", symbol: "AED ", digits: 2 },
  AUD: { name: "Australian dollar", symbol: "A$", digits: 2 },
  BRL: { name: "Brazilian real", symbol: "R$", digits: 2 },
  CAD: { name: "Canadian dollar", symbol: "C$", digits: 2 },
  CHF: { name: "Swiss franc", symbol: "CHF ", digits: 2 },
  CNY: { name: "Chinese yuan", symbol: "CN¥", digits: 2 },
  CZK: { name: "Czech koruna", symbol: "Kč ", digits: 2 },
  DKK: { name: "Danish krone", symbol: "DKK ", digits: 2 },
  EUR: { name: "Euro", symbol: "€", digits: 2 },
  GBP: { name: "British pound", symbol: "£", digits: 2 },
  HKD: { name: "Hong Kong dollar", symbol: "HK$", digits: 2 },
  HUF: { name: "Hungarian forint", symbol: "Ft ", digits: 2 },
  IDR: { name: "Indonesian rupiah", symbol: "Rp ", digits: 2 },
  ILS: { name: "Israeli shekel", symbol: "₪", digits: 2 },
  INR: { name: "Indian rupee", symbol: "₹", digits: 2 },
  ISK: { name: "Icelandic krona", symbol: "ISK ", digits: 0 },
  JPY: { name: "Japanese yen", symbol: "¥", digits: 0 },
  KRW: { name: "South Korean won", symbol: "₩", digits: 0 },
  KWD: { name: "Kuwaiti dinar", symbol: "KWD ", digits: 3 },
  LKR: { name: "Sri Lankan rupee", symbol: "Rs ", digits: 2 },
  MAD: { name: "Moroccan dirham", symbol: "MAD ", digits: 2 },
  MVR: { name: "Maldivian rufiyaa", symbol: "MVR ", digits: 2 },
  MXN: { name: "Mexican peso", symbol: "MX$", digits: 2 },
  MYR: { name: "Malaysian ringgit", symbol: "RM ", digits: 2 },
  NOK: { name: "Norwegian krone", symbol: "NOK ", digits: 2 },
  NPR: { name: "Nepalese rupee", symbol: "NPR ", digits: 2 },
  NZD: { name: "New Zealand dollar", symbol: "NZ$", digits: 2 },
  PHP: { name: "Philippine peso", symbol: "₱", digits: 2 },
  PLN: { name: "Polish zloty", symbol: "zł ", digits: 2 },
  SEK: { name: "Swedish krona", symbol: "SEK ", digits: 2 },
  SGD: { name: "Singapore dollar", symbol: "S$", digits: 2 },
  THB: { name: "Thai baht", symbol: "฿", digits: 2 },
  TRY: { name: "Turkish lira", symbol: "₺", digits: 2 },
  TWD: { name: "Taiwan dollar", symbol: "NT$", digits: 2 },
  USD: { name: "US dollar", symbol: "$", digits: 2 },
  VND: { name: "Vietnamese dong", symbol: "₫", digits: 0 },
  ZAR: { name: "South African rand", symbol: "R ", digits: 2 },
} as const satisfies Record<string, { name: string; symbol: string; digits: number }>;

export type Currency = keyof typeof CURRENCIES;
export const CURRENCY_CODES = Object.keys(CURRENCIES) as [Currency, ...Currency[]];

/** Largest amount we accept, in minor units. Keeps every sum well inside a safe integer. */
export const MAX_AMOUNT = 100_000_000_000;

export function digitsOf(currency: Currency): number {
  return CURRENCIES[currency].digits;
}

/** 123456 -> "1234.56", with no grouping. The form shows this when editing. */
export function toDecimalString(minor: number, digits: number): string {
  const text = String(Math.abs(minor)).padStart(digits + 1, "0");
  const cut = text.length - digits;
  return (minor < 0 ? "-" : "") + text.slice(0, cut) + (digits ? "." + text.slice(cut) : "");
}

/** 123456 EUR -> "€1,234.56" */
export function formatMoney(minor: number, currency: Currency): string {
  const { symbol, digits } = CURRENCIES[currency];
  const [whole, fraction] = toDecimalString(Math.abs(minor), digits).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ",");
  return (minor < 0 ? "-" : "") + symbol + grouped + (fraction ? "." + fraction : "");
}

/**
 * Turns typed text into whole minor units, or null if it can't be read safely.
 * Accepts "." or "," as the decimal mark, because phone keypads differ.
 */
export function parseDecimal(text: string, digits: number): number | null {
  const s = text.replace(/[\s\u00a0']/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const lastMark = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  let whole = s;
  let fraction = "";

  if (lastMark !== -1) {
    const mark = s[lastMark];
    const after = s.slice(lastMark + 1);
    const count = s.split(mark).length - 1;
    const hasOther = s.includes(mark === "." ? "," : ".");
    const looksGrouped = after.length === 3 && !hasOther;

    if (count > 1 && hasOther) return null;
    if (count > 1 || (looksGrouped && digits < 3)) {
      // Thousands separators only: 1,234 or 1.234.567
    } else if (looksGrouped && mark === ",") {
      return null; // "1,234" in a three-decimal currency could mean either.
    } else {
      whole = s.slice(0, lastMark);
      fraction = after;
    }
  }

  if (/[.,]/.test(whole)) {
    if (!/^\d{1,3}(?:,\d{3})+$|^\d{1,3}(?:\.\d{3})+$/.test(whole)) return null;
    whole = whole.replace(/[.,]/g, "");
  }
  if (fraction.length > digits) return null;

  const minor = Number(whole + fraction.padEnd(digits, "0"));
  return Number.isSafeInteger(minor) && minor <= MAX_AMOUNT ? minor : null;
}

/** For shares and percentages, which are never grouped: "33,3" and "33.3" both work. */
export function parseHundredths(text: string): number | null {
  const match = /^(\d{1,6})(?:[.,](\d{0,2}))?$/.exec(text.trim());
  return match ? Number(match[1] + (match[2] ?? "").padEnd(2, "0")) : null;
}

/** 150 -> "1.5", 200 -> "2" */
export function formatHundredths(value: number): string {
  return toDecimalString(value, 2).replace(/\.?0+$/, "");
}
