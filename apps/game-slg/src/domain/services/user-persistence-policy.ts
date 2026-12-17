import type { PlayerEntity, PlayerGeneralEntity, SeasonConfig } from "../entities/game-models";
import { resolveStorageCapBreakdown } from "./castle-buildings-policy";
import { computeSyncedResources } from "./resource-sync.service";
import type { SeasonLoungeSelection } from "./season-macro-policy";

/**
 * D-13 · D-14 · D-15: 로그인 사용자 상태 영속화 기초 · 게스트/로그인 저장소 완전 분리 · 활동 PMP 지급 연결 지점
 * - 실제 PMP 원장 지급은 플랫폼 배치(@posmul/auth-economy-sdk)에서 Phase1EconomyStubAdapter 교체로 활성화
 * - PMC 직접 지급·환금은 전면 금지 (PosMul 경제 헌법)
 */

export type PersistenceStorageMode = "SERVER_DB" | "GUEST_DEMO";

export interface UserPersistenceSummary {
  readonly storageMode: PersistenceStorageMode;
  readonly storageBadgeLabel: string;
  readonly seasonNumber: number;
  readonly seasonId: string;
  readonly factionAndRoleLabel: string;
  readonly generalCount: number;
  readonly resourcesSummary: string;
  readonly isolationNote: string;
}

export type PmpHookCode =
  | "TILE_OCCUPY"
  | "ROAD_BUILD"
  | "CONVOY_ESCORT"
  | "CITY_SIEGE"
  | "SEASON_COMPLETE";

export interface PmpHookAuditRecord {
  readonly code: PmpHookCode;
  readonly actionLabel: string;
  readonly sourceDetail: string;
  readonly recordedAtIso: string;
  readonly settlementNote: string;
}

export const PMP_HOOK_CODE_META: Readonly<
  Record<PmpHookCode, { readonly actionLabel: string; readonly hookId: string }>
> = {
  TILE_OCCUPY: { actionLabel: "영지·자원지 점령", hookId: "FIRST_TARGET_OCCUPY" },
  ROAD_BUILD: { actionLabel: "공성 도로 개척·막사 건설", hookId: "SIEGE_ROAD_ENGINEER" },
  CONVOY_ESCORT: { actionLabel: "충차 운송·병목 호위 완주", hookId: "CONVOY_ESCORT_COMPLETE" },
  CITY_SIEGE: { actionLabel: "성채 공성·1틱 공방 참여", hookId: "CITY_SIEGE_PARTICIPATE" },
  SEASON_COMPLETE: { actionLabel: "72시간 시즌 완주·결산", hookId: "SEASON_72H_COMPLETE" },
};

/** #9 PMP 훅 5곳 발동 출처 기록 생성 (실제 PMP 지급 없음 — 플랫폼 배치 연동 몫, PMC 직접 지급 금지) */
export function createPmpHookAuditRecord(
  code: PmpHookCode,
  sourceDetail: string,
  nowMs: number = Date.now()
): PmpHookAuditRecord {
  const meta = PMP_HOOK_CODE_META[code];
  return {
    code,
    actionLabel: meta.actionLabel,
    sourceDetail,
    recordedAtIso: new Date(nowMs).toISOString(),
    settlementNote: "PMP 훅 기록만 완료 (실제 지급은 플랫폼 배치에서 처리 · PMC 직접 지급 없음)",
  };
}

export interface PmpActivityHookPoint {
  readonly id: string;
  readonly hookCode: PmpHookCode;
  readonly activityName: string;
  readonly triggerCodeLocation: string;
  readonly dailyCapNote: string;
  readonly statusLabel: string;
}

/** D-14: 게스트 데모와 로그인 사용자의 브라우저 로컬 상태 키를 네임스페이스로 완전 분리 */
export function buildScopedStorageKey(params: {
  readonly baseKey: string;
  readonly isGuestPreview: boolean;
  readonly playerId: string | null;
}): string {
  if (params.isGuestPreview || !params.playerId) {
    return `${params.baseKey}:guest_demo`;
  }
  return `${params.baseKey}:user_${params.playerId}`;
}

/** D-13: 로그인 사용자(서버 DB 영속) vs 게스트 데모(임시 메모리·로컬 격리) 상태 구조 요약 */
export function buildUserPersistenceSummary(params: {
  readonly isAuthenticated: boolean;
  readonly isGuestPreview: boolean;
  readonly season: SeasonConfig;
  readonly player: PlayerEntity | null;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly loungeSelection: SeasonLoungeSelection | null;
  readonly nowMs?: number;
}): UserPersistenceSummary {
  const isServerBacked = params.isAuthenticated && !params.isGuestPreview && Boolean(params.player);
  const roleMap: Record<string, string> = {
    VANGUARD: "주력",
    ENGINEER: "공병(×1.5)",
    LOGISTICS: "운송(×1.5)",
    DEFENDER: "수비(×1.2)",
  };
  const factionMap: Record<string, string> = { WEI: "위", SHU: "촉", WU: "오" };
  const factionAndRoleLabel = params.loungeSelection
    ? `${factionMap[params.loungeSelection.factionId] ?? params.loungeSelection.factionId} · ${roleMap[params.loungeSelection.roleId] ?? params.loungeSelection.roleId}`
    : "라운지 미선택";

  // #3 오래된 스냅샷 숫자 정리: TopResourceBar와 동일한 computeSyncedResources + 창고 상한 공식 사용!
  const effectiveSpeed = params.isGuestPreview
    ? Math.max(1, params.season.speedMultiplier ?? 1)
    : 1;
  const syncedRes = params.player
    ? computeSyncedResources(
        {
          ...params.player,
          storageCap: resolveStorageCapBreakdown(params.player.buildings?.warehouse ?? 2).totalCap,
        },
        effectiveSpeed,
        params.nowMs ?? Date.now()
      )
    : null;
  const resourcesSummary = syncedRes
    ? `식량 ${syncedRes.food.toLocaleString()} · 목재 ${syncedRes.wood.toLocaleString()} · 철광 ${syncedRes.iron.toLocaleString()} · 석재 ${syncedRes.stone.toLocaleString()}`
    : "미생성";

  return {
    storageMode: isServerBacked ? "SERVER_DB" : "GUEST_DEMO",
    storageBadgeLabel: isServerBacked
      ? "로그인 계정 · Supabase vertical_game 서버 저장"
      : "게스트 플레이 중 · 이 기기 로컬 저장 (서버·로그인 계정과 분리)",
    seasonNumber: params.season.seasonNumber ?? 1,
    seasonId: params.season.id,
    factionAndRoleLabel,
    generalCount: params.myGenerals.length,
    resourcesSummary,
    isolationNote: isServerBacked
      ? "시즌(seasons) · 자원/건물(players) · 무장(player_generals) · 부대(squads)는 DB 영속화, 라운지 역할은 계정별 키로 분리 저장"
      : "게스트 플레이 기록은 이 기기 브라우저(guest_demo 전용 키)에만 저장되며 운영 DB·로그인 계정에 기록되지 않습니다.",
  };
}

/** D-15: 게임 활동 PMP 지급 연결 지점 5곳 (실제 원장 지급은 플랫폼 배치에서 스텁 교체로 연동) */
export const PMP_ACTIVITY_HOOK_POINTS: ReadonlyArray<PmpActivityHookPoint> = [
  {
    id: "FIRST_TARGET_OCCUPY",
    hookCode: "TILE_OCCUPY",
    activityName: "자원지 점령 · 첫 목표 돌파",
    triggerCodeLocation: "world-session.use-cases.ts → economyPort.grantActivityPmp('TILE_OCCUPY')",
    dailyCapNote: "일일 활동 PMP Cap 적용 · PMC 직접 지급 금지",
    statusLabel: "Phase 1 스텁 연결 완료 (플랫폼 배치 연동 예정)",
  },
  {
    id: "SIEGE_ROAD_ENGINEER",
    hookCode: "ROAD_BUILD",
    activityName: "공병 공성 도로 개척 · 전방 막사 건설",
    triggerCodeLocation: "siege-convoy-and-limit.service.ts → economyPort.grantActivityPmp('ROAD_BUILD')",
    dailyCapNote: "무과금 공병 활동 보상 · 일일 Cap 공유",
    statusLabel: "연결 지점 정의 완료 (플랫폼 배치 연동 예정)",
  },
  {
    id: "CONVOY_ESCORT_COMPLETE",
    hookCode: "CONVOY_ESCORT",
    activityName: "공성병기(충차) 운송 · 관문 병목 호위 완주",
    triggerCodeLocation: "siege-convoy-and-limit.service.ts → economyPort.grantActivityPmp('CONVOY_ESCORT')",
    dailyCapNote: "무과금 운송 활동 보상 · 일일 Cap 공유",
    statusLabel: "연결 지점 정의 완료 (플랫폼 배치 연동 예정)",
  },
  {
    id: "CITY_SIEGE_PARTICIPATE",
    hookCode: "CITY_SIEGE",
    activityName: "Day 3 최종 공성 · 1틱 공방 참여",
    triggerCodeLocation: "world-session.use-cases.ts → economyPort.grantActivityPmp('CITY_SIEGE')",
    dailyCapNote: "성채 공성 참여 PMP · 기부는 EAT 풀로 별도 확정",
    statusLabel: "Phase 1 스텁 연결 완료 (플랫폼 배치 연동 예정)",
  },
  {
    id: "SEASON_72H_COMPLETE",
    hookCode: "SEASON_COMPLETE",
    activityName: "72시간 3일천하 시즌 완주 · 랭킹 결산",
    triggerCodeLocation: "season-macro-policy.ts → economyPort.grantActivityPmp('SEASON_COMPLETE')",
    dailyCapNote: "시즌당 1회 PMP · 현금/PMC 직접 환금 0원",
    statusLabel: "연결 지점 정의 완료 (플랫폼 배치 연동 예정)",
  },
];
