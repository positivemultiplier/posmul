import type { PlayerEntity } from "../entities/game-models";
import { ResourceBundle } from "../value-objects/resource-bundle";

/**
 * C-10 단일 출처 상한 가산 유틸:
 * - 기존 보유량이 상한을 이미 초과한 경우(예: 56,330 / 50,000) 기존 초과분을 깎지 않고 보존하되 추가 획득만 차단!
 * - 상한 미만에서 초과한 경우 상한까지만 가산하고, 버려진 초과분(`lost`)을 정확히 반환한다.
 */
export function addResourceRespectingCap(
  current: number,
  delta: number,
  storageCap: number
): { readonly next: number; readonly added: number; readonly lost: number } {
  if (delta <= 0) {
    const next = Math.max(0, current + delta);
    return { next, added: next - current, lost: 0 };
  }
  if (current >= storageCap) {
    return { next: current, added: 0, lost: delta };
  }
  const sum = current + delta;
  if (sum > storageCap) {
    return { next: storageCap, added: storageCap - current, lost: sum - storageCap };
  }
  return { next: sum, added: delta, lost: 0 };
}

/**
 * 지연 평가(Lazy Evaluation) 자원 계산 서비스
 * - DB 크론 없이 last_synced_at 경과 시간 × 시간당 생산량 × 시즌 배속으로 실시간 자원 계산
 * - C-8 · C-9 · C-10: 표시 생산량(+N/h × 배속) === 실제 증가 속도, 상한 도달/초과 시 생산 즉시 중단(기존 초과분 비훼손)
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
