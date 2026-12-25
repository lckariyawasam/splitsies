import Link from "next/link";
import { ExpenseForm } from "@/components/expense-form";
import { Header, Main } from "@/components/ui";
import { requireTrip } from "@/lib/trip";

export default async function EditExpensePage({ params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const { trip, me, members, expenses } = await requireTrip(token);
  const expense = expenses.find((e) => e.id === id);
  if (!expense) {
    return (
      <>
        <Header title="Expense deleted" back={`/t/${token}`} />
        <Main>
          <p>This expense isn&apos;t in the trip any more. You can bring it back from the history.</p>
          <Link href={`/t/${token}/history`} className="btn btn-main">Open history</Link>
        </Main>
      </>
    );
  }
  // People who left stay on the expenses they were part of.
  const involved = new Set([expense.paidBy, ...expense.splits.map((s) => s.memberId)]);
  const people = members
    .filter((m) => m.removedAt === null || involved.has(m.id))
    .map(({ id, name }) => ({ id, name }));
  const { version, title, amount, paidBy, spentOn, splitType, splits } = expense;
  return (
    <>
      <Header title="Edit expense" back={`/t/${token}`} />
      <Main>
        <ExpenseForm
          token={token}
          currency={trip.currency}
          people={people}
          meId={me.id}
          existing={{ id, version, title, amount, paidBy, spentOn, splitType, splits }}
        />
      </Main>
    </>
  );
}
