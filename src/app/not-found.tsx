import Link from "next/link";
import { Header, Main } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <Header title="Nothing here" />
      <Main>
        <p>This link doesn&apos;t work. Someone may have replaced it, so ask your friends for the new one.</p>
        <Link href="/" className="btn btn-main">
          Go to your trips
        </Link>
      </Main>
    </>
  );
}
