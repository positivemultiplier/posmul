/**
 * 월드맵 좌측 실시간 작전 HUD용 동맹 집결 필터·정렬·카운트다운 SSOT (`alliance-rally-hud-policy.ts`)
 * - 만료(launchesAt <= nowMs) 또는 비-GATHERING 집결을 원천 차단해 유령 알림 방지
 * - 내 동맹 집결 우선 + 남은 시간 임박 순 정렬
 * - 순수 TypeScript 도메인 서비스
 */
import type { AllianceRallyEntity } from "../entities/game-models";

export interface LiveHudRallyItem {
  readonly rally: AllianceRallyEntity;
  readonly remainingSec: number;
  readonly formattedCountdown: string;
  readonly isMyAlliance: boolean;
  readonly alreadyJoined: boolean;
  readonly isUrgent: boolean;
}

export function formatRallyCountdown(remainingSec: number): string {
  const safe = Math.max(0, Math.ceil(remainingSec));
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

/** 월드맵 좌측 HUD에 표시할 진행 중 동맹 집결 목록 산출 (최대 maxItems건) */
export function selectLiveHudRallies(params: {
  readonly activeRallies: ReadonlyArray<AllianceRallyEntity>;
  readonly myAllianceId: string | null;
  readonly myPlayerId: string | null;
  readonly nowMs: number;
  readonly maxItems?: number;
}): ReadonlyArray<LiveHudRallyItem> {
  const { activeRallies, myAllianceId, myPlayerId, nowMs, maxItems = 3 } = params;

  const live: LiveHudRallyItem[] = [];
  for (const rally of activeRallies) {
    if (rally.status !== "GATHERING") continue;
    const launchMs = new Date(rally.launchesAt).getTime();
    if (!Number.isFinite(launchMs) || launchMs <= nowMs) continue;

    const remainingSec = Math.max(1, Math.ceil((launchMs - nowMs) / 1000));
    const isMyAlliance = Boolean(myAllianceId && rally.allianceId === myAllianceId);
    const alreadyJoined = Boolean(myPlayerId && rally.memberPlayerIds.includes(myPlayerId));

    live.push({
      rally,
      remainingSec,
      formattedCountdown: formatRallyCountdown(remainingSec),
      isMyAlliance,
      alreadyJoined,
      isUrgent: remainingSec <= 30,
    });
  }

  // 내 동맹 집결이 있으면 내 동맹 우선, 같은 그룹 내에서는 출발 임박 순
  live.sort((a, b) => {
    if (a.isMyAlliance !== b.isMyAlliance) return a.isMyAlliance ? -1 : 1;
    return a.remainingSec - b.remainingSec;
  });

  return live.slice(0, maxItems);
}
