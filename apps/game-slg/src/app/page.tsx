import { createGameContainer } from "@/application/composition-root";
import { applyGuestPreviewSnapshot } from "@/application/guest-preview-snapshot";
import { GameViewportClient } from "@/presentation/components/GameViewportClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const container = createGameContainer();
  const actor = await container.authPort.getCurrentActor();
  const rawSnapshot = await container.getWorldSnapshot.execute(actor?.userId ?? null);
  const isGuestPreview = !actor;
  const snapshot = isGuestPreview ? applyGuestPreviewSnapshot(rawSnapshot) : rawSnapshot;

  return (
    <GameViewportClient
      initialSnapshot={snapshot}
      initialActorEmail={actor?.email ?? null}
      isAuthenticated={Boolean(actor)}
      isGuestPreview={isGuestPreview}
    />
  );
}
