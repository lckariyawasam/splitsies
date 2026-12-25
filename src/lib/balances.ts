type ExpenseLike = { amount: number; paidBy: string; splits: { memberId: string; owed: number }[] };
export type Transfer = { from: string; to: string; amount: number };

/** Positive: the group owes them. Negative: they owe the group. Always sums to zero. */
export function computeBalances(
  memberIds: string[],
  expenses: ExpenseLike[],
  payments: Transfer[],
): Map<string, number> {
  const balances = new Map(memberIds.map((id) => [id, 0]));
  const add = (id: string, amount: number) => balances.set(id, (balances.get(id) ?? 0) + amount);

  for (const e of expenses) {
    add(e.paidBy, e.amount);
    for (const s of e.splits) add(s.memberId, -s.owed);
  }
  for (const p of payments) {
    add(p.from, p.amount);
    add(p.to, -p.amount);
  }
  return balances;
}

/**
 * A short list of payments that clears every balance, at most one fewer than the
 * number of people. Settles exact matches first, then largest debt to largest credit.
 */
export function suggestPayments(balances: Map<string, number>): Transfer[] {
  const people = [...balances]
    .filter(([, amount]) => amount !== 0)
    .map(([id, amount]) => ({ id, amount }));
  const transfers: Transfer[] = [];

  while (true) {
    // Sorted by id on ties so everyone's phone shows the same list.
    const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
    const debtors = people.filter((p) => p.amount < 0).sort((a, b) => a.amount - b.amount || byId(a, b));
    const creditors = people.filter((p) => p.amount > 0).sort((a, b) => b.amount - a.amount || byId(a, b));
    if (debtors.length === 0 || creditors.length === 0) return transfers;

    let from = debtors[0];
    let to = creditors[0];
    for (const d of debtors) {
      const match = creditors.find((c) => c.amount === -d.amount);
      if (match) {
        from = d;
        to = match;
        break;
      }
    }
    const amount = Math.min(-from.amount, to.amount);
    from.amount += amount;
    to.amount -= amount;
    transfers.push({ from: from.id, to: to.id, amount });
  }
}
