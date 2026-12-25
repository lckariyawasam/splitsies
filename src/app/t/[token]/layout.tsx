import type { Metadata } from "next";
import { getTrip } from "@/lib/trip";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const trip = await getTrip((await params).token);
  return { title: trip?.name ?? "Not found", robots: { index: false, follow: false } };
}

export default function TripLayout({ children }: { children: React.ReactNode }) {
  return children;
}
