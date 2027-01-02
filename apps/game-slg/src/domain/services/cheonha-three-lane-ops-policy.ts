import type {
  BuffCityOption,
  BuffCityState,
  FactionSide,
  LaneId,
} from "./arena-tournament.service";
import {
  assignFlexAllianceLane,
  BUFF_CITY_SPECS,
  captureBuffCity,
  createInitialBuffCityStates,
  createInitialFactionDeployments,
  LANE_LABELS,
  scoutEnemyLaneDeployments,
  selectBuffCityOption,
  type ManagedAllianceDeployment,
} from "./faction-lane-buff.service";
import {
  createMountain3LaneCities,
  DEFAULT_3LANE_CONFIG,
} from "./mountain-3lane-map.service";

/**
 * MOD-29: 3라인 산맥 전장 버프성 · 5연맹 전략 배치 · 적 라인 정찰 실서버 DB 영속화 정책
 * - buildings_json.three_lane_ops 단일 진실 공급원(SSOT)
 */

export interface ThreeLaneOpsServerState {
  readonly cityOwners: Readonly<Record<string, FactionSide | null>>;
  readonly buffCityStates: ReadonlyArray<BuffCityState>;
  readonly deployments: ReadonlyArray<ManagedAllianceDeployment>;
  readonly scoutedEnemyLanes: ReadonlyArray<LaneId>;
  readonly updatedAtIso: string;
}

export type ThreeLaneOpsMutationInput =
  | {
      readonly kind: "CAPTURE_BUFF_CITY";
      readonly cityId: string;
      readonly newOwnerSide: FactionSide | null;
    }
  | {
      readonly kind: "SELECT_BUFF_OPTION";
      readonly cityId: string;
      readonly option: BuffCityOption;
    }
  | {
      readonly kind: "ASSIGN_FLEX_LANE";
      readonly allianceId: string;
      readonly lane: LaneId;
    }
  | {
      readonly kind: "SCOUT_ENEMY_LANE";
      readonly lane: LaneId;
    };

const VALID_LANES = new Set<LaneId>(["TOP", "MID", "BOT"]);
const VALID_SIDES = new Set<FactionSide>(["BLUE", "RED"]);

export function createDefaultThreeLaneOpsState(nowIso?: string): ThreeLaneOpsServerState {
  const cities = createMountain3LaneCities(DEFAULT_3LANE_CONFIG);
  const cityOwners: Record<string, FactionSide | null> = {};
  for (const c of cities) {
    cityOwners[c.id] = c.initialOwnerSide;
  }
  return {
    cityOwners,
    buffCityStates: createInitialBuffCityStates(cities),
    deployments: createInitialFactionDeployments(),
    scoutedEnemyLanes: [],
    updatedAtIso: nowIso ?? new Date().toISOString(),
  };
}

export function hydrateThreeLaneOpsState(raw: unknown): ThreeLaneOpsServerState {
  const fallback = createDefaultThreeLaneOpsState();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fallback;
  }
  const rec = raw as Record<string, unknown>;

  const cityOwners: Record<string, FactionSide | null> = { ...fallback.cityOwners };
  if (rec.cityOwners && typeof rec.cityOwners === "object" && !Array.isArray(rec.cityOwners)) {
    for (const [cityId, side] of Object.entries(rec.cityOwners as Record<string, unknown>)) {
      if (side === null) {
        cityOwners[cityId] = null;
      } else if (typeof side === "string" && VALID_SIDES.has(side as FactionSide)) {
        cityOwners[cityId] = side as FactionSide;
      }
    }
  }

  const buffCityStates =
    Array.isArray(rec.buffCityStates) && rec.buffCityStates.length > 0
      ? (rec.buffCityStates as ReadonlyArray<BuffCityState>)
      : fallback.buffCityStates;

  const deployments =
    Array.isArray(rec.deployments) && rec.deployments.length > 0
      ? (rec.deployments as ReadonlyArray<ManagedAllianceDeployment>)
      : fallback.deployments;

  const scoutedSet = new Set<LaneId>();
  if (Array.isArray(rec.scoutedEnemyLanes)) {
    for (const lane of rec.scoutedEnemyLanes) {
      if (typeof lane === "string" && VALID_LANES.has(lane as LaneId)) {
        scoutedSet.add(lane as LaneId);
      }
    }
  }

  return {
    cityOwners,
    buffCityStates,
    deployments,
    scoutedEnemyLanes: Array.from(scoutedSet),
    updatedAtIso:
      typeof rec.updatedAtIso === "string" && rec.updatedAtIso.length > 0
        ? rec.updatedAtIso
        : fallback.updatedAtIso,
  };
}

export function applyThreeLaneOpsMutation(params: {
  readonly state: ThreeLaneOpsServerState;
  readonly mutation: ThreeLaneOpsMutationInput;
  readonly actorSide?: FactionSide;
  readonly nowIso?: string;
}):
  | { readonly ok: true; readonly nextState: ThreeLaneOpsServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const actorSide: FactionSide = params.actorSide ?? "BLUE";
  const nowIso = params.nowIso ?? new Date().toISOString();
  const cities = createMountain3LaneCities(DEFAULT_3LANE_CONFIG);

  if (params.mutation.kind === "CAPTURE_BUFF_CITY") {
    const { cityId, newOwnerSide } = params.mutation;
    const res = captureBuffCity({
      states: params.state.buffCityStates,
      cityId,
      newOwnerSide,
    });
    if (!res.ok) return { ok: false, reason: res.reason ?? "버프성 점령 변경 실패" };
    const cityName = cities.find((c) => c.id === cityId)?.name ?? cityId;
    return {
      ok: true,
      nextState: {
        ...params.state,
        cityOwners: { ...params.state.cityOwners, [cityId]: newOwnerSide },
        buffCityStates: res.states,
        updatedAtIso: nowIso,
      },
      note:
        newOwnerSide === actorSide
          ? `🏰 ${cityName} 점령 확정! 이제 4종 버프 중 1종을 활성화할 수 있습니다.`
          : `⚠️ ${cityName} 점령권이 변경되어 기존 진영 버프가 즉시 해제(OFF)되었습니다.`,
    };
  }

  if (params.mutation.kind === "SELECT_BUFF_OPTION") {
    const { cityId, option } = params.mutation;
    const res = selectBuffCityOption({
      states: params.state.buffCityStates,
      cityId,
      actorSide,
      option,
      nowIso,
    });
    if (!res.ok) return { ok: false, reason: res.reason ?? "버프 선택 불가" };
    const cityName = cities.find((c) => c.id === cityId)?.name ?? cityId;
    return {
      ok: true,
      nextState: {
        ...params.state,
        buffCityStates: res.states,
        updatedAtIso: nowIso,
      },
      note: `★ ${cityName} 버프 [${BUFF_CITY_SPECS[option].label}] 활성화! (실서버 DB 저장 완료)`,
    };
  }

  if (params.mutation.kind === "ASSIGN_FLEX_LANE") {
    const { allianceId, lane } = params.mutation;
    const res = assignFlexAllianceLane({
      deployments: params.state.deployments,
      allianceId,
      actorSide,
      targetLane: lane,
    });
    if (!res.ok) return { ok: false, reason: res.reason ?? "자유 연맹 배치 실패" };
    return {
      ok: true,
      nextState: {
        ...params.state,
        deployments: res.deployments,
        updatedAtIso: nowIso,
      },
      note: `🕵️ 아군 자유 전략 연맹을 ${LANE_LABELS[lane]}에 비공개 배치했습니다 (실서버 DB 저장 완료).`,
    };
  }

  const { lane } = params.mutation;
  const res = scoutEnemyLaneDeployments({
    deployments: params.state.deployments,
    scoutSide: actorSide,
    targetLane: lane,
    actorRole: "OFFICER",
  });
  if (!res.ok) return { ok: false, reason: res.reason ?? "정찰 실패" };
  const nextScouted = Array.from(new Set<LaneId>([...params.state.scoutedEnemyLanes, lane]));
  return {
    ok: true,
    nextState: {
      ...params.state,
      deployments: res.deployments,
      scoutedEnemyLanes: nextScouted,
      updatedAtIso: nowIso,
    },
    note: res.summary,
  };
}
