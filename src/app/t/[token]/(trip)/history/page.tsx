import { LocalTime } from "@/components/local-time";
import { UndoButton } from "@/components/undo-button";
import { getDb } from "@/db";
import { describeActivity } from "@/lib/describe";
import { loadHistory } from "@/lib/store";
import { requireTrip } from "@/lib/trip";

export default async function HistoryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { trip, nameOf } = await requireTrip(token);
  const entries = await loadHistory(getDb(), trip.id);
  return (
    <section>
      <h2 className="text-lg font-extrabold">What changed</h2>
      <p className="mb-3 text-soft">You can undo the latest change to each item.</p>
      <ul className="rows">
        {entries.map((entry) => {
          const { text, details } = describeActivity(entry, nameOf, trip.currency);
          return (
            <li key={entry.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0 break-words">
                <p><b>{nameOf(entry.memberId)}</b> {text}</p>
                {details.map((d) => <p key={d} className="text-sm">{d}</p>)}
                <p className="text-sm text-soft"><LocalTime ms={entry.createdAt} /></p>
              </div>
              {entry.undoable && <UndoButton token={token} activityId={entry.id} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
