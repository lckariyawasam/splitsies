import { RefreshOnFocus } from "@/components/refresh-on-focus";
import { Tabs } from "@/components/tabs";
import { Header, Main } from "@/components/ui";
import { requireTrip } from "@/lib/trip";

type Props = { children: React.ReactNode; params: Promise<{ token: string }> };

export default async function TripTabsLayout({ children, params }: Props) {
  const { token } = await params;
  const { trip } = await requireTrip(token);
  return (
    <>
      <Header title={trip.name} back="/">
        <Tabs token={token} />
      </Header>
      <Main>{children}</Main>
      <RefreshOnFocus />
    </>
  );
}
