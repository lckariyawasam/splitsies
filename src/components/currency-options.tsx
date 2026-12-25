import { CURRENCIES, CURRENCY_CODES } from "@/lib/money";

export function CurrencyOptions() {
  return CURRENCY_CODES.map((code) => (
    <option key={code} value={code}>
      {code}, {CURRENCIES[code].name}
    </option>
  ));
}
