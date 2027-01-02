/**
 * MOD-46: 《삼국지: 천하결전》 S1 95% 완성 마무리 4대 디테일 SSOT
 * 1) 토지 개발 5분 대기 타이머 (2~3레벨→Lv.7, 4~5레벨→Lv.8 승급 시 5분 후 완료)
 * 2) 청낭 칭호별 일반 오미자(+30) / 정품 오미자(+60) 등급 차등 조제 & 보유 인벤토리
 * 3) 성 밖 군량지 약탈 시 60분간 산출 -50% 디버프 (내성 개간지는 약탈 면역)
 * 4) S1→S2 이전 조건(동맹 성지·6칸 반경·30분 부지) & 경기 구역 매칭 3단계(전투부대 100황금/200명/기타구역 20명 → 매칭 잠금 → 대장 지역 선점)
 * - 저장 경로: vertical_game.players.buildings_json.s1_finishing
 * - 100% 결정론적 순수 TypeScript (Zero Mock)
 */

import { getKstDayKey } from "./cheonha-yanwu-and-merit-shop-policy";

export const LAND_DEV_COMPLETION_DELAY_MS = 5 * 60 * 1000;
export const RELOCATION_BUILD_DURATION_MS = 30 * 60 * 1000;
export const RELOCATION_CLEAR_RADIUS_TILES = 6;
export const OUTER_FOOD_RAID_PENALTY_PCT = 50;
export const OUTER_FOOD_RAID_DURATION_MS = 60 * 60 * 1000;
export const DAILY_OMIZA_BREW_LIMIT = 3;

export const WARBAND_CREATE_GOLD_COST = 100;
export const WARBAND_MAX_MEMBERS = 200;
export const WARBAND_CROSS_ZONE_MAX_MEMBERS = 20;
export const WARBAND_DISPLAY_THRESHOLD = 100;

export type SeasonMatchPhase = "FORMATION" | "MATCHING" | "REGION_PICK";
export type OmizaGrade = "NORMAL" | "FINE";

export interface PendingLandDevelopmentRecord {
  readonly q: number;
  readonly r: number;
  readonly fromLevel: number;
  readonly targetLevel: 7 | 8;
  readonly startedAtMs: number;
  readonly completesAtMs: number;
}

export interface RaidedOuterFoodTileRecord {
  readonly tileKey: string;
  readonly raidedAtMs: number;
  readonly recoversAtMs: number;
}

export interface SeasonWarbandState {
  readonly phase: SeasonMatchPhase;
  readonly warbandId: string | null;
  readonly warbandName: string | null;
  readonly isCaptain: boolean;
  readonly memberCount: number;
  readonly crossZoneMemberCount: number;
  readonly lockedRegionName: string | null;
}

export interface S1FinishingServerState {
  readonly pendingLandDevs: ReadonlyArray<PendingLandDevelopmentRecord>;
  readonly dayKey: string;
  readonly dailyOmizaBrewed: number;
  readonly normalOmizaStock: number;
  readonly fineOmizaStock: number;
  readonly raidedFoodTiles: ReadonlyArray<RaidedOuterFoodTileRecord>;
  readonly warband: SeasonWarbandState;
}

export function hydrateS1FinishingState(
  raw: unknown,
  nowMs: number = Date.now()
): S1FinishingServerState {
  const today = getKstDayKey(nowMs);
  const defaultWarband: SeasonWarbandState = {
    phase: "FORMATION",
    warbandId: null,
    warbandName: null,
    isCaptain: false,
    memberCount: 0,
    crossZoneMemberCount: 0,
    lockedRegionName: null,
  };
  if (!raw || typeof raw !== "object") {
    return {
      pendingLandDevs: [],
      dayKey: today,
      dailyOmizaBrewed: 0,
      normalOmizaStock: 1,
      fineOmizaStock: 0,
      raidedFoodTiles: [],
      warband: defaultWarband,
    };
  }
  const r = raw as Record<string, unknown>;
  const sameDay = r.dayKey === today;

  const pendingLandDevs: PendingLandDevelopmentRecord[] = Array.isArray(r.pendingLandDevs)
    ? r.pendingLandDevs
        .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
        .map((x) => ({
          q: Math.floor(Number(x.q ?? 0)),
          r: Math.floor(Number(x.r ?? 0)),
          fromLevel: Math.floor(Number(x.fromLevel ?? 2)),
          targetLevel: (Number(x.targetLevel) === 8 ? 8 : 7) as 7 | 8,
          startedAtMs: Number(x.startedAtMs ?? nowMs),
          completesAtMs: Number(x.completesAtMs ?? nowMs),
        }))
    : [];

  const raidedFoodTiles: RaidedOuterFoodTileRecord[] = Array.isArray(r.raidedFoodTiles)
    ? r.raidedFoodTiles
        .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
        .map((x) => ({
          tileKey: String(x.tileKey ?? ""),
          raidedAtMs: Number(x.raidedAtMs ?? nowMs),
          recoversAtMs: Number(x.recoversAtMs ?? 0),
        }))
        .filter((x) => x.tileKey.length > 0 && x.recoversAtMs > nowMs)
    : [];

  const w = r.warband && typeof r.warband === "object" ? (r.warband as Record<string, unknown>) : null;
  const phase: SeasonMatchPhase =
    w?.phase === "MATCHING" || w?.phase === "REGION_PICK" ? w.phase : "FORMATION";

  return {
    pendingLandDevs,
    dayKey: today,
    dailyOmizaBrewed: sameDay && Number.isFinite(Number(r.dailyOmizaBrewed))
      ? Math.max(0, Math.floor(Number(r.dailyOmizaBrewed)))
      : 0,
    normalOmizaStock: Number.isFinite(Number(r.normalOmizaStock))
      ? Math.max(0, Math.floor(Number(r.normalOmizaStock)))
      : 1,
    fineOmizaStock: Number.isFinite(Number(r.fineOmizaStock))
      ? Math.max(0, Math.floor(Number(r.fineOmizaStock)))
      : 0,
    raidedFoodTiles,
    warband: w
      ? {
          phase,
          warbandId: typeof w.warbandId === "string" ? w.warbandId : null,
          warbandName: typeof w.warbandName === "string" ? w.warbandName : null,
          isCaptain: Boolean(w.isCaptain),
          memberCount: Number.isFinite(Number(w.memberCount)) ? Math.max(0, Math.floor(Number(w.memberCount))) : 0,
          crossZoneMemberCount: Number.isFinite(Number(w.crossZoneMemberCount))
            ? Math.max(0, Math.floor(Number(w.crossZoneMemberCount)))
            : 0,
          lockedRegionName: typeof w.lockedRegionName === "string" ? w.lockedRegionName : null,
        }
      : defaultWarband,
  };
}

/** 1) 토지 개발 5분 타이머 등록 & 완료 분리 */
export function enqueueLandDevelopmentTimer(params: {
  readonly state: S1FinishingServerState;
  readonly q: number;
  readonly r: number;
  readonly fromLevel: number;
  readonly targetLevel: 7 | 8;
  readonly nowMs: number;
}): S1FinishingServerState {
  const filtered = params.state.pendingLandDevs.filter(
    (d) => !(d.q === params.q && d.r === params.r)
  );
  return {
    ...params.state,
    pendingLandDevs: [
      ...filtered,
      {
        q: params.q,
        r: params.r,
        fromLevel: params.fromLevel,
        targetLevel: params.targetLevel,
        startedAtMs: params.nowMs,
        completesAtMs: params.nowMs + LAND_DEV_COMPLETION_DELAY_MS,
      },
    ],
  };
}

export function splitReadyLandDevelopments(
  state: S1FinishingServerState,
  nowMs: number
): {
  readonly ready: ReadonlyArray<PendingLandDevelopmentRecord>;
  readonly remaining: ReadonlyArray<PendingLandDevelopmentRecord>;
} {
  const ready: PendingLandDevelopmentRecord[] = [];
  const remaining: PendingLandDevelopmentRecord[] = [];
  for (const item of state.pendingLandDevs) {
    if (item.completesAtMs <= nowMs) ready.push(item);
    else remaining.push(item);
  }
  return { ready, remaining };
}

/** 2) 청낭 칭호별 일반 오미자(+30) / 정품 오미자(+60) 등급 차등 조제 */
export function evaluateBrewOmizaPill(params: {
  readonly state: S1FinishingServerState;
  readonly isQingNangProfession: boolean;
  readonly professionTier: number;
}):
  | { readonly ok: true; readonly grade: OmizaGrade; readonly nextState: S1FinishingServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  if (params.state.dailyOmizaBrewed >= DAILY_OMIZA_BREW_LIMIT) {
    return { ok: false, reason: `오늘 오미자 조제 한도(${DAILY_OMIZA_BREW_LIMIT}회)에 도달했습니다.` };
  }
  const grade: OmizaGrade = params.isQingNangProfession && params.professionTier >= 2 ? "FINE" : "NORMAL";
  const nextState: S1FinishingServerState = {
    ...params.state,
    dailyOmizaBrewed: params.state.dailyOmizaBrewed + 1,
    normalOmizaStock: params.state.normalOmizaStock + (grade === "NORMAL" ? 1 : 0),
    fineOmizaStock: params.state.fineOmizaStock + (grade === "FINE" ? 1 : 0),
  };
  return {
    ok: true,
    grade,
    nextState,
    note:
      grade === "FINE"
        ? `💊 [청낭 상급 조제] 정품 오미자(+60 체력) +1 조제 완료 (보유 ${nextState.fineOmizaStock}개)`
        : `💊 [단약 조제] 일반 오미자(+30 체력) +1 조제 완료 (보유 ${nextState.normalOmizaStock}개 · 청낭 2티어 이상 시 정품 조제)`,
  };
}

/** 3) 성 밖 군량지 약탈 디버프 (-50% 산출 · 60분 지속, 내성 개간지는 약탈 면역) */
export function evaluateOuterFoodTileRaid(params: {
  readonly state: S1FinishingServerState;
  readonly tileKey: string;
  readonly isInnerCastleLand: boolean;
  readonly nowMs: number;
}):
  | { readonly ok: true; readonly nextState: S1FinishingServerState; readonly penaltyPct: number; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  if (params.isInnerCastleLand) {
    return { ok: false, reason: "내성 개간지는 약탈 면역 보호 구역입니다." };
  }
  const cleanKey = params.tileKey.trim();
  if (!cleanKey) return { ok: false, reason: "대상 성 밖 군량지 좌표가 필요합니다." };
  const filtered = params.state.raidedFoodTiles.filter((t) => t.tileKey !== cleanKey && t.recoversAtMs > params.nowMs);
  return {
    ok: true,
    penaltyPct: OUTER_FOOD_RAID_PENALTY_PCT,
    nextState: {
      ...params.state,
      raidedFoodTiles: [
        ...filtered,
        {
          tileKey: cleanKey,
          raidedAtMs: params.nowMs,
          recoversAtMs: params.nowMs + OUTER_FOOD_RAID_DURATION_MS,
        },
      ],
    },
    note: `🔥 성 밖 군량지 [${cleanKey}] 약탈 발생 — 60분간 군량 산출 -${OUTER_FOOD_RAID_PENALTY_PCT}% 적용`,
  };
}

/** 4A) 주성 성지 이전 조건 검증 (동맹 성지 범위 · 6칸 이내 미점령/본인 점령 · 특수 지형 제외 · 30분 건설) */
export function evaluateRelocationSiteEligibility(params: {
  readonly isAllianceOwnedCity: boolean;
  readonly insideCityRadius: boolean;
  readonly foreignTilesWithin6: number;
  readonly hasSpecialTerrain: boolean;
}): { readonly ok: boolean; readonly buildMinutes: number; readonly reason?: string } {
  if (!params.isAllianceOwnedCity) {
    return { ok: false, buildMinutes: 30, reason: "동맹이 소유한 성지 범위로만 이전할 수 있습니다." };
  }
  if (!params.insideCityRadius) {
    return { ok: false, buildMinutes: 30, reason: "이전 부지는 반드시 대상 성지 범위 내에 있어야 합니다." };
  }
  if (params.foreignTilesWithin6 > 0) {
    return {
      ok: false,
      buildMinutes: 30,
      reason: `중심 ${RELOCATION_CLEAR_RADIUS_TILES}칸 이내에 타인 점령 토지(${params.foreignTilesWithin6}칸)가 있어 건설할 수 없습니다.`,
    };
  }
  if (params.hasSpecialTerrain) {
    return { ok: false, buildMinutes: 30, reason: "특수 지형이 포함된 위치에는 이전 부지를 건설할 수 없습니다." };
  }
  return { ok: true, buildMinutes: 30 };
}

/** 4B) S1→S2 경기 구역 매칭 3단계 (전투부대 생성 100황금/200명/기타구역 20명 · 매칭 중 잠금 · 대장 지역 선점) */
export function evaluateCreateSeasonWarband(params: {
  readonly state: S1FinishingServerState;
  readonly warbandName: string;
  readonly currentGold: number;
  readonly warbandId: string;
}):
  | { readonly ok: true; readonly goldCost: number; readonly nextState: S1FinishingServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  if (params.state.warband.phase === "MATCHING") {
    return { ok: false, reason: "경기 구역 매칭 기간 중에는 전투부대를 생성하거나 탈퇴할 수 없습니다." };
  }
  if (params.state.warband.warbandId) {
    return { ok: false, reason: `이미 [${params.state.warband.warbandName}] 전투부대에 소속되어 있습니다.` };
  }
  if (params.currentGold < WARBAND_CREATE_GOLD_COST) {
    return { ok: false, reason: `전투부대 생성에 ${WARBAND_CREATE_GOLD_COST} 황금이 필요합니다.` };
  }
  const cleanName = params.warbandName.trim().slice(0, 20);
  if (!cleanName) return { ok: false, reason: "전투부대 이름을 입력해 주세요." };

  return {
    ok: true,
    goldCost: WARBAND_CREATE_GOLD_COST,
    nextState: {
      ...params.state,
      warband: {
        phase: "FORMATION",
        warbandId: params.warbandId,
        warbandName: cleanName,
        isCaptain: true,
        memberCount: 1,
        crossZoneMemberCount: 0,
        lockedRegionName: null,
      },
    },
    note: `🚩 S1→S2 전투부대 [${cleanName}] 창설 완료! (100 황금 · 정원 ${WARBAND_MAX_MEMBERS}명 · 기타 경기 구역 최대 ${WARBAND_CROSS_ZONE_MAX_MEMBERS}명)`,
  };
}

export function evaluateLockWarbandStartRegion(params: {
  readonly state: S1FinishingServerState;
  readonly regionName: string;
}):
  | { readonly ok: true; readonly nextState: S1FinishingServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  if (!params.state.warband.warbandId) {
    return { ok: false, reason: "먼저 S1→S2 전투부대를 결성해 주세요." };
  }
  if (!params.state.warband.isCaptain) {
    return { ok: false, reason: "시작 지역 선점은 오직 전투부대 대장만 수행할 수 있습니다." };
  }
  const cleanRegion = params.regionName.trim().slice(0, 20);
  if (!cleanRegion) return { ok: false, reason: "선점할 시작 지역을 선택해 주세요." };

  return {
    ok: true,
    nextState: {
      ...params.state,
      warband: {
        ...params.state.warband,
        phase: "REGION_PICK",
        lockedRegionName: cleanRegion,
      },
    },
    note: `🗺️ 전투부대 [${params.state.warband.warbandName}] S2 시작 지역 [${cleanRegion}] 선점 완료! (새 시즌 시작 직전까지 수정 가능)`,
  };
}
