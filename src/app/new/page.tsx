import type { Metadata } from "next";
import { connection } from "next/server";
import { NewTripForm } from "@/components/new-trip-form";
import { Header, Main } from "@/components/ui";
import { needsCreationCode } from "@/lib/creation-code";

export const metadata: Metadata = { title: "New trip" };

export default async function NewTripPage() {
  await connection(); // Read the setting on each visit, not once at build time.
  return (
    <>
      <Header title="New trip" back="/" />
      <Main>
        <NewTripForm needsCode={needsCreationCode()} />
      </Main>
    </>
  );
}
