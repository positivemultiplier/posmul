import { createGameContainer } from "@/application/composition-root";
import { GameViewportClient } from "@/presentation/components/GameViewportClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const container = createGameContainer();
  const actor = await container.authPort.getCurrentActor();
  const snapshot = await container.getWorldSnapshot.execute(actor?.userId ?? null);

  return (
    <GameViewportClient
      initialSnapshot={snapshot}
      initialActorEmail={actor?.email ?? null}
      isAuthenticated={Boolean(actor)}
      isGuestPreview={false}
    />
  );
}
