import { describe, expect, it } from "vitest";
import { formatHundredths, formatMoney, parseDecimal, parseHundredths, toDecimalString } from "@/lib/money";

describe("parseDecimal", () => {
  it.each([
    ["12", 2, 1200],
    ["12.5", 2, 1250],
    ["12,50", 2, 1250],
    ["12.", 2, 1200],
    ["0.01", 2, 1],
    ["1,234.56", 2, 123456],
    ["1.234,56", 2, 123456],
    ["1 234,56", 2, 123456],
    ["1,234", 2, 123400],
    ["1.234", 2, 123400],
    ["1,234,567", 2, 123456700],
    ["1,234,567.8", 2, 123456780],
    ["1500", 0, 1500],
    ["1,500", 0, 1500],
    ["1.234", 3, 1234],
    ["1,234.567", 3, 1234567],
  ])("reads %s with %i decimals as %i", (text, digits, expected) => {
    expect(parseDecimal(text, digits)).toBe(expected);
  });

  it.each([
    ["", 2], ["abc", 2], ["-5", 2], [".", 2], ["1e5", 2], ["12.3456", 2], ["1,23,456", 2],
    ["1.2.3", 2], ["1.234,567.8", 2], ["12.5", 0], ["1,234", 3], ["99999999999999", 2],
  ])("refuses %j with %i decimals", (text, digits) => {
    expect(parseDecimal(text, digits)).toBeNull();
  });

  it("reads back everything toDecimalString writes", () => {
    for (const digits of [0, 2, 3]) {
      for (const n of [0, 1, 9, 10, 99, 100, 1000, 123456, 100000000]) {
        expect(parseDecimal(toDecimalString(n, digits), digits)).toBe(n);
      }
    }
  });
});

describe("formatting", () => {
  it("formats money by currency", () => {
    expect(formatMoney(123456789, "EUR")).toBe("€1,234,567.89");
    expect(formatMoney(5, "USD")).toBe("$0.05");
    expect(formatMoney(-1250, "LKR")).toBe("-Rs 12.50");
    expect(formatMoney(1500, "JPY")).toBe("¥1,500");
    expect(formatMoney(1500, "KWD")).toBe("KWD 1.500");
  });
  it("handles hundredths", () => {
    expect(formatHundredths(200)).toBe("2");
    expect(formatHundredths(1000)).toBe("10");
    expect(formatHundredths(150)).toBe("1.5");
    expect(parseHundredths("33.33")).toBe(3333);
    expect(parseHundredths("1,5")).toBe(150);
    expect(parseHundredths("33.333")).toBeNull();
    expect(parseHundredths("")).toBeNull();
  });
});
