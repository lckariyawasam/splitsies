export const SPLIT_TYPES = ["equal", "exact", "shares", "percent"] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];

/**
 * What someone typed for one person. The unit depends on the split type:
 * equal: always 1. exact: minor units. shares and percent: hundredths.
 */
export type SplitInput = { memberId: string; value: number };
export type Split = SplitInput & { owed: number };

export type SplitResult =
  | { ok: true; splits: Split[] }
  | { ok: false; reason: "nobody" }
  /** left > 0: still to assign. left < 0: assigned too much. Same unit as the inputs. */
  | { ok: false; reason: "mismatch"; left: number };

const FULL_PERCENT = 100_00;

/** Works out what each person owes. The results always add up to `amount` exactly. */
export function computeSplits(
  amount: number,
  type: SplitType,
  inputs: SplitInput[],
  expenseId: string,
): SplitResult {
  const used = inputs.filter((i) => i.value > 0);
  if (used.length === 0) return { ok: false, reason: "nobody" };

  const total = used.reduce((sum, i) => sum + i.value, 0);
  if (type === "exact") {
    if (total !== amount) return { ok: false, reason: "mismatch", left: amount - total };
    return { ok: true, splits: used.map((i) => ({ ...i, owed: i.value })) };
  }
  if (type === "percent" && total !== FULL_PERCENT) {
    return { ok: false, reason: "mismatch", left: FULL_PERCENT - total };
  }
  return { ok: true, splits: allocate(amount, used, total, expenseId) };
}

/**
 * Rounds everyone down, then hands the leftover cents to the largest remainders.
 * Ties go by a hash of the expense and person, so the extra cent moves around
 * between expenses but never changes for a given one.
 */
function allocate(amount: number, inputs: SplitInput[], total: number, expenseId: string): Split[] {
  const rows = inputs.map((input) => {
    // BigInt, because amount * weight can pass the safe integer limit.
    const product = BigInt(amount) * BigInt(input.value);
    return {
      input,
      owed: Number(product / BigInt(total)),
      remainder: Number(product % BigInt(total)),
      tie: hash(`${expenseId}:${input.memberId}`),
    };
  });
  let leftover = amount - rows.reduce((sum, r) => sum + r.owed, 0);
  const order = [...rows].sort(
    (a, b) =>
      b.remainder - a.remainder ||
      a.tie - b.tie ||
      (a.input.memberId < b.input.memberId ? -1 : 1),
  );
  for (const row of order) {
    if (leftover === 0) break;
    row.owed += 1;
    leftover -= 1;
  }
  return rows.map(({ input, owed }) => ({ ...input, owed }));
}

/** 32-bit FNV-1a plus a final mix, without which similar ids sort alike. Only needs to be stable and well spread, not secure. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
