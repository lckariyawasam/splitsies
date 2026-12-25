import { ExpenseForm } from "@/components/expense-form";
import { Header, Main } from "@/components/ui";
import { requireTrip } from "@/lib/trip";

export default async function AddExpensePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { trip, me, members } = await requireTrip(token);
  const people = members.filter((m) => m.removedAt === null).map(({ id, name }) => ({ id, name }));
  return (
    <>
      <Header title="Add expense" back={`/t/${token}`} />
      <Main>
        <ExpenseForm token={token} currency={trip.currency} people={people} meId={me.id} />
      </Main>
    </>
  );
}
