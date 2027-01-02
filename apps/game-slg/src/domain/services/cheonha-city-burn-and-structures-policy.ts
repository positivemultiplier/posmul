import {
  CITY_BURN_DURATION_MS,
  evaluateCityBurnState,
  type CityBurnStatus,
  type TacticalStructureEntity,
  type TacticalStructureKind,
} from "./battlefield-structures";

/**
 * MOD-35: 《삼국지: 천하결전》 성지 연소·폐허 타임어택([부흥의 시작]) & 중립 요충지/야외 전술 구조물 실서버 영속화 정책 (SSOT)
 * - 저장 위치: vertical_game.players.buildings_json.city_burn_and_structures
 * - 외부 의존성 0 순수 도메인 서비스
 */

export interface CityBurnRecord {
  readonly declaredAtMs: number;
  readonly capturedAtMs: number | null;
  readonly ruinedAtMs: number | null;
}

export interface CityBurnAndStructuresServerState {
  readonly capturedKeypointIds: ReadonlyArray<string>;
  readonly destroyedStructureIds: ReadonlyArray<string>;
  readonly cityBurnByCityId: Readonly<Record<string, CityBurnRecord>>;
}

export const CITY_BURN_REVIVE_MERIT_REWARD = 250;
export const CITY_BURN_REVIVE_RESERVE_REWARD = 600;

export function createDefaultCityBurnAndStructuresState(): CityBurnAndStructuresServerState {
  return {
    capturedKeypointIds: [],
    destroyedStructureIds: [],
    cityBurnByCityId: {},
  };
}

export function hydrateCityBurnAndStructuresState(raw: unknown): CityBurnAndStructuresServerState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createDefaultCityBurnAndStructuresState();
  }
  const rec = raw as Record<string, unknown>;
  const capturedKeypointIds = Array.isArray(rec.capturedKeypointIds)
    ? rec.capturedKeypointIds.filter((v): v is string => typeof v === "string" && v.length > 0)
    : [];
  const destroyedStructureIds = Array.isArray(rec.destroyedStructureIds)
    ? rec.destroyedStructureIds.filter((v): v is string => typeof v === "string" && v.length > 0)
    : [];

  const rawBurns =
    rec.cityBurnByCityId && typeof rec.cityBurnByCityId === "object" && !Array.isArray(rec.cityBurnByCityId)
      ? (rec.cityBurnByCityId as Record<string, unknown>)
      : {};
  const cityBurnByCityId: Record<string, CityBurnRecord> = {};
  for (const [cityId, entry] of Object.entries(rawBurns)) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.declaredAtMs !== "number" || !Number.isFinite(e.declaredAtMs)) continue;
    cityBurnByCityId[cityId] = {
      declaredAtMs: e.declaredAtMs,
      capturedAtMs: typeof e.capturedAtMs === "number" && Number.isFinite(e.capturedAtMs) ? e.capturedAtMs : null,
      ruinedAtMs: typeof e.ruinedAtMs === "number" && Number.isFinite(e.ruinedAtMs) ? e.ruinedAtMs : null,
    };
  }

  return {
    capturedKeypointIds: Array.from(new Set(capturedKeypointIds)),
    destroyedStructureIds: Array.from(new Set(destroyedStructureIds)),
    cityBurnByCityId,
  };
}

/**
 * 결정론적 기본 전술 구조물 목록에 실서버 점령/파괴 상태를 투영한다.
 */
export function applyServerStateToTacticalStructures(
  baseStructures: ReadonlyArray<TacticalStructureEntity>,
  state: CityBurnAndStructuresServerState
): ReadonlyArray<TacticalStructureEntity> {
  const capturedSet = new Set(state.capturedKeypointIds);
  const destroyedSet = new Set(state.destroyedStructureIds);
  return baseStructures
    .filter((st) => !destroyedSet.has(st.id))
    .map((st) => (capturedSet.has(st.id) ? { ...st, owner: "MINE" as const } : st));
}

export type TacticalStructureResolutionResult =
  | {
      readonly ok: true;
      readonly nextState: CityBurnAndStructuresServerState;
      readonly foodGain: number;
      readonly woodGain: number;
      readonly ironGain: number;
      readonly stoneGain: number;
      readonly heatDelta: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string };

export function evaluateTacticalStructureResolution(params: {
  readonly state: CityBurnAndStructuresServerState;
  readonly structureId: string;
  readonly kind: TacticalStructureKind;
  readonly name: string;
  readonly rewardAmount: number;
}): TacticalStructureResolutionResult {
  const safeReward = Math.max(0, Math.min(10_000, Math.floor(params.rewardAmount)));

  if (params.kind === "KEYPOINT") {
    if (params.state.capturedKeypointIds.includes(params.structureId)) {
      return { ok: false, reason: "이미 점령 완료된 요충지입니다." };
    }
    const nextState: CityBurnAndStructuresServerState = {
      ...params.state,
      capturedKeypointIds: [...params.state.capturedKeypointIds, params.structureId],
    };
    return {
      ok: true,
      nextState,
      foodGain: safeReward,
      woodGain: safeReward,
      ironGain: safeReward,
      stoneGain: safeReward,
      heatDelta: 1_500_000,
      note: `🏯 ${params.name} 점령 완료(실서버 저장)! 보급권 6칸(+15% 사기) · 4자원 +${safeReward.toLocaleString()} · 열기 +150만`,
    };
  }

  if (params.kind === "ARROW_TOWER" || params.kind === "CHEVAUX") {
    if (params.state.destroyedStructureIds.includes(params.structureId)) {
      return { ok: false, reason: "이미 파괴 완료된 전술 구조물입니다." };
    }
    const nextState: CityBurnAndStructuresServerState = {
      ...params.state,
      destroyedStructureIds: [...params.state.destroyedStructureIds, params.structureId],
    };
    return {
      ok: true,
      nextState,
      foodGain: 0,
      woodGain: safeReward,
      ironGain: safeReward,
      stoneGain: safeReward,
      heatDelta: 800_000,
      note: `🔥 ${params.name} 파괴 완료(실서버 저장)! 목재·철광·석재 +${safeReward.toLocaleString()} · 열기 +80만`,
    };
  }

  return { ok: false, reason: "지원하지 않는 전술 구조물 유형입니다." };
}

export function getCityBurnStatusFromServerState(params: {
  readonly state: CityBurnAndStructuresServerState;
  readonly cityId: string;
  readonly nowMs: number;
  readonly durationMs?: number;
}): CityBurnStatus {
  const rec = params.state.cityBurnByCityId[params.cityId];
  if (!rec) {
    return evaluateCityBurnState({
      declaredAtMs: null,
      nowMs: params.nowMs,
      captured: false,
      durationMs: params.durationMs ?? CITY_BURN_DURATION_MS,
    });
  }
  return evaluateCityBurnState({
    declaredAtMs: rec.declaredAtMs,
    nowMs: params.nowMs,
    captured: rec.capturedAtMs !== null,
    durationMs: params.durationMs ?? CITY_BURN_DURATION_MS,
  });
}

export type CityBurnMutationResult =
  | {
      readonly ok: true;
      readonly nextState: CityBurnAndStructuresServerState;
      readonly status: CityBurnStatus;
      readonly meritGain: number;
      readonly reserveTroopsGain: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string };

/**
 * 성지 연소 선전포고 (30분 타임어택 개시)
 */
export function evaluateCityBurnDeclare(params: {
  readonly state: CityBurnAndStructuresServerState;
  readonly cityId: string;
  readonly cityName: string;
  readonly nowMs: number;
}): CityBurnMutationResult {
  const existing = params.state.cityBurnByCityId[params.cityId];
  if (existing?.capturedAtMs !== null && existing?.capturedAtMs !== undefined) {
    return { ok: false, reason: "이미 [부흥의 시작] 버프가 확정된 성지입니다." };
  }
  if (existing) {
    const cur = getCityBurnStatusFromServerState({
      state: params.state,
      cityId: params.cityId,
      nowMs: params.nowMs,
    });
    if (cur.phase === "BURNING") {
      return { ok: false, reason: `이미 연소 타임어택 진행 중입니다 (${cur.badgeLabel}).` };
    }
    if (cur.phase === "RUINED") {
      return { ok: false, reason: "연소 제한시간이 초과되어 이미 폐허 상태인 성지입니다." };
    }
  }

  const nextState: CityBurnAndStructuresServerState = {
    ...params.state,
    cityBurnByCityId: {
      ...params.state.cityBurnByCityId,
      [params.cityId]: {
        declaredAtMs: params.nowMs,
        capturedAtMs: null,
        ruinedAtMs: null,
      },
    },
  };
  const status = getCityBurnStatusFromServerState({
    state: nextState,
    cityId: params.cityId,
    nowMs: params.nowMs,
  });

  return {
    ok: true,
    nextState,
    status,
    meritGain: 0,
    reserveTroopsGain: 0,
    note: `🔥 ${params.cityName} 성지 연소 선전포고! 30분 내 점령 확정 시 [부흥의 시작](징병 +20% · 동원 +40%) 버프를 획득합니다.`,
  };
}

/**
 * 성지 연소 타임어택 점령 확정 ([부흥의 시작] vs [폐허])
 */
export function evaluateCityBurnCapture(params: {
  readonly state: CityBurnAndStructuresServerState;
  readonly cityId: string;
  readonly cityName: string;
  readonly nowMs: number;
  readonly durationMs?: number;
}): CityBurnMutationResult {
  const existing = params.state.cityBurnByCityId[params.cityId];
  if (!existing) {
    return { ok: false, reason: "먼저 해당 성지에 연소 선전포고를 진행해야 합니다." };
  }
  if (existing.capturedAtMs !== null) {
    return { ok: false, reason: "이미 [부흥의 시작] 정산이 완료된 성지입니다." };
  }

  const cur = getCityBurnStatusFromServerState({
    state: params.state,
    cityId: params.cityId,
    nowMs: params.nowMs,
    durationMs: params.durationMs,
  });

  if (cur.phase === "RUINED") {
    const nextState: CityBurnAndStructuresServerState = {
      ...params.state,
      cityBurnByCityId: {
        ...params.state.cityBurnByCityId,
        [params.cityId]: {
          ...existing,
          ruinedAtMs: params.nowMs,
        },
      },
    };
    return {
      ok: true,
      nextState,
      status: cur,
      meritGain: 0,
      reserveTroopsGain: 0,
      note: `🏚️ ${params.cityName} 연소 제한시간 초과로 [폐허] 확정 (부흥 보너스 상실).`,
    };
  }

  const nextState: CityBurnAndStructuresServerState = {
    ...params.state,
    cityBurnByCityId: {
      ...params.state.cityBurnByCityId,
      [params.cityId]: {
        ...existing,
        capturedAtMs: params.nowMs,
      },
    },
  };
  const nextStatus = getCityBurnStatusFromServerState({
    state: nextState,
    cityId: params.cityId,
    nowMs: params.nowMs,
    durationMs: params.durationMs,
  });

  return {
    ok: true,
    nextState,
    status: nextStatus,
    meritGain: CITY_BURN_REVIVE_MERIT_REWARD,
    reserveTroopsGain: CITY_BURN_REVIVE_RESERVE_REWARD,
    note: `✨ ${params.cityName} [부흥의 시작] 확정! 징병 +20% · 동원 +40% · 전공 +${CITY_BURN_REVIVE_MERIT_REWARD} · 예비병 +${CITY_BURN_REVIVE_RESERVE_REWARD}`,
  };
}
