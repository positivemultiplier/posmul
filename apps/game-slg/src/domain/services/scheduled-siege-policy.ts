/**
 * 토지 수비군 정찰 난이도 배지 + 삼국지: 천하결전식 예약 공성(자동 출진) 도메인 정책
 */

export const SCHEDULED_SIEGE_DELAY_PRESETS = [
  { seconds: 60, label: "+1분" },
  { seconds: 180, label: "+3분" },
  { seconds: 300, label: "+5분" },
  { seconds: 600, label: "+10분" },
] as const;

export type ScoutDifficultyTier = "FOG" | "EASY" | "FAVORABLE" | "EVEN" | "HARD";

export interface ScoutDifficultyBadge {
  readonly tier: ScoutDifficultyTier;
  readonly label: string;
  readonly shortHint: string;
}

/** 정찰 승률과 안개 여부를 천하결전식 4단계 난이도 배지(+미정찰)로 변환 */
export function resolveScoutDifficultyBadge(
  winRatePercent: number | null | undefined,
  isFogged: boolean
): ScoutDifficultyBadge {
  if (isFogged || typeof winRatePercent !== "number" || Number.isNaN(winRatePercent)) {
    return { tier: "FOG", label: "미정찰", shortHint: "매복 -10%" };
  }
  if (winRatePercent >= 85) {
    return { tier: "EASY", label: "압도", shortHint: "손실 극소" };
  }
  if (winRatePercent >= 65) {
    return { tier: "FAVORABLE", label: "유리", shortHint: "안정 점령" };
  }
  if (winRatePercent >= 45) {
    return { tier: "EVEN", label: "접전", shortHint: "피해 주의" };
  }
  return { tier: "HARD", label: "위험", shortHint: "출진 비권장" };
}

export interface ScheduledSiegeReservation {
  readonly id: string;
  readonly targetQ: number;
  readonly targetR: number;
  readonly targetLabel: string;
  readonly squadId: string;
  readonly squadName: string;
  readonly launchAtMs: number;
  readonly autoReturn: boolean;
  readonly onRoad: boolean;
  readonly distanceTiles: number;
  readonly routeLabel: string;
  readonly requiredStamina: number;
}

export function createScheduledSiegeReservation(input: {
  readonly targetQ: number;
  readonly targetR: number;
  readonly targetLabel: string;
  readonly squadId: string;
  readonly squadName: string;
  readonly delaySeconds: number;
  readonly nowMs: number;
  readonly autoReturn: boolean;
  readonly onRoad: boolean;
  readonly distanceTiles: number;
  readonly routeLabel: string;
  readonly requiredStamina: number;
}): ScheduledSiegeReservation {
  const safeDelaySec = Math.max(10, Math.min(3600, Math.round(input.delaySeconds)));
  const launchAtMs = input.nowMs + safeDelaySec * 1000;
  return {
    id: `siege-${input.targetQ}-${input.targetR}-${input.squadId}-${launchAtMs}`,
    targetQ: input.targetQ,
    targetR: input.targetR,
    targetLabel: input.targetLabel,
    squadId: input.squadId,
    squadName: input.squadName,
    launchAtMs,
    autoReturn: input.autoReturn,
    onRoad: input.onRoad,
    distanceTiles: Math.max(1, Math.round(input.distanceTiles)),
    routeLabel: input.routeLabel,
    requiredStamina: Math.max(0, Math.round(input.requiredStamina)),
  };
}

export function getScheduledSiegeRemainingSec(
  reservation: ScheduledSiegeReservation,
  nowMs: number
): number {
  return Math.max(0, Math.ceil((reservation.launchAtMs - nowMs) / 1000));
}

export function isScheduledSiegeDue(
  reservation: ScheduledSiegeReservation,
  nowMs: number
): boolean {
  return nowMs >= reservation.launchAtMs;
}

export function formatScheduledSiegeCountdown(remainingSec: number): string {
  const safe = Math.max(0, Math.floor(remainingSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
