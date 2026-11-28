import type { CityEntity } from "../entities/game-models";

/**
 * 기부 성채 공성 개방 예고 및 12~24시간(테스트 15분) 수성 카운트다운 도메인 정책
 */
export function canAttackCity(
  city: CityEntity,
  nowMs: number = Date.now()
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (city.status === "DONATED") {
    return { ok: false, reason: `${city.name}은(는) 이미 수성 확정되어 기부가 완료된 성채입니다.` };
  }
  const opensAtMs = new Date(city.siegeOpensAt).getTime();
  if (city.status === "LOCKED" || nowMs < opensAtMs) {
    return { ok: false, reason: `${city.name} 공성전 보호막 해제 대기 중입니다.` };
  }
  return { ok: true };
}

/** 수성 확정까지 남은 시간(초) 산출 */
export function getRemainingHoldSeconds(city: CityEntity, nowMs: number = Date.now()): number {
  if (city.status !== "HOLDING" || !city.holdConfirmedAt) return 0;
  const targetMs = new Date(city.holdConfirmedAt).getTime();
  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

/** 수성 카운트다운 완료 여부 */
export function isCityHoldReadyToConfirm(city: CityEntity, nowMs: number = Date.now()): boolean {
  if (city.status !== "HOLDING" || !city.holdConfirmedAt) return false;
  return nowMs >= new Date(city.holdConfirmedAt).getTime();
}

/** 기부 인증서 명의 포맷터 (연맹 + 공성 MVP vs 단독 군주) */
export function formatDonationWinnerLabel(params: {
  readonly allianceName: string | null;
  readonly mvpNickname: string;
}): string {
  if (params.allianceName) {
    return `[${params.allianceName}] ${params.mvpNickname} (공성 MVP)`;
  }
  return `${params.mvpNickname} 군주`;
}
