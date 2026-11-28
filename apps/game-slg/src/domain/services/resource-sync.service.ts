import type { PlayerEntity } from "../entities/game-models";
import { ResourceBundle } from "../value-objects/resource-bundle";

/**
 * 지연 평가(Lazy Evaluation) 자원 계산 서비스
 * - DB 크론 없이 last_synced_at 경과 시간 × 시간당 생산량 × 시즌 배속으로 실시간 자원 계산
 * - 서버 RPC(rpc_sync_and_spend_resources)와 정확히 동일한 수학식을 유지한다.
 */
export function computeSyncedResources(
  player: Pick<PlayerEntity, "resources" | "hourlyRates" | "storageCap" | "lastSyncedAt">,
  speedMultiplier: number,
  nowMs: number = Date.now()
): ResourceBundle {
  const lastMs = new Date(player.lastSyncedAt).getTime();
  const elapsedHours = Math.max(0, (nowMs - lastMs) / 3_600_000) * Math.max(0.1, speedMultiplier);

  const delta = new ResourceBundle(
    player.hourlyRates.food * elapsedHours,
    player.hourlyRates.wood * elapsedHours,
    player.hourlyRates.iron * elapsedHours,
    player.hourlyRates.stone * elapsedHours,
    player.hourlyRates.gold * elapsedHours
  );

  const synced = ResourceBundle.from(player.resources).add(delta, player.storageCap);
  return new ResourceBundle(
    Math.floor(synced.food),
    Math.floor(synced.wood),
    Math.floor(synced.iron),
    Math.floor(synced.stone),
    Math.floor(synced.gold)
  );
}
