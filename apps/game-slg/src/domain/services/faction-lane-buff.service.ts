import type {
  AllianceRoleTitle,
  BuffCityOption,
  BuffCityState,
  FactionAllianceDeployment,
  FactionSide,
  LaneId,
} from "./arena-tournament.service";
import type { Mountain3LaneCityNode } from "./mountain-3lane-map.service";

export interface BuffCityOptionSpec {
  readonly id: BuffCityOption;
  readonly label: string;
  readonly shortLabel: string;
  readonly bonusPct: number;
  readonly description: string;
}

export interface ManagedAllianceDeployment extends FactionAllianceDeployment {
  readonly allianceName: string;
}

export interface VisibleAllianceDeployment {
  readonly allianceId: string;
  readonly allianceName: string;
  readonly side: FactionSide;
  readonly slotType: "FIXED_LANE" | "FLEX_HIDDEN";
  readonly assignedLane: LaneId | null; // 미정찰 상대 자유 연맹은 null (안개 처리)
  readonly isFogHidden: boolean;
}

export interface BuffCityActionResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly states: ReadonlyArray<BuffCityState>;
}

export interface DeploymentActionResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly deployments: ReadonlyArray<ManagedAllianceDeployment>;
}

export interface LaneScoutResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly targetLane: LaneId;
  readonly revealedAlliances: ReadonlyArray<ManagedAllianceDeployment>;
  readonly deployments: ReadonlyArray<ManagedAllianceDeployment>;
  readonly summary: string;
}

export interface ActiveFactionBuffSummary {
  readonly side: FactionSide;
  readonly activeCities: ReadonlyArray<{
    readonly cityId: string;
    readonly lane: LaneId;
    readonly buff: BuffCityOption;
    readonly label: string;
    readonly bonusPct: number;
  }>;
  readonly attackBonusPct: number;
  readonly defenseBonusPct: number;
  readonly resourceBonusPct: number;
  readonly marchSpeedBonusPct: number;
}

/** 명세서 4.2: 버프성 선택 후 4시간 고정 쿨다운 (전투 직전 무한 스왑 악용 차단) */
export const BUFF_CITY_LOCK_MS = 4 * 60 * 60 * 1000;

export const LANE_LABELS: Readonly<Record<LaneId, string>> = {
  TOP: "탑(Top)",
  MID: "미드(Mid)",
  BOT: "바텀(Bot)",
};

export const BUFF_CITY_SPECS: Readonly<Record<BuffCityOption, BuffCityOptionSpec>> = {
  ATTACK: {
    id: "ATTACK",
    label: "공격 +12%",
    shortLabel: "공격+12%",
    bonusPct: 12,
    description: "진영 전 부대 야전·공성 공격력 +12%",
  },
  DEFENSE: {
    id: "DEFENSE",
    label: "방어 +12%",
    shortLabel: "방어+12%",
    bonusPct: 12,
    description: "진영 전 부대 피해 감소·수성 방어력 +12%",
  },
  RESOURCE: {
    id: "RESOURCE",
    label: "자원 +18%",
    shortLabel: "자원+18%",
    bonusPct: 18,
    description: "진영 전체 식량·목재·철광·석재 생산량 +18%",
  },
  MARCH_SPEED: {
    id: "MARCH_SPEED",
    label: "행군 +20%",
    shortLabel: "행군+20%",
    bonusPct: 20,
    description: "진영 전 부대 행군·로밍 이동 속도 +20%",
  },
};

/** 3라인의 3번째 성(isBuffCity)으로부터 초기 BuffCityState 생성 */
export function createInitialBuffCityStates(
  cities: ReadonlyArray<Mountain3LaneCityNode>
): ReadonlyArray<BuffCityState> {
  return cities
    .filter((c) => c.isBuffCity && c.lane !== "CORE")
    .map((c) => ({
      cityId: c.id,
      lane: c.lane as LaneId,
      ownerSide: c.initialOwnerSide,
      activeBuff: null,
      lockedUntilIso: null,
    }));
}

/**
 * 명세서 4.2: 버프성 점령 및 탈취 처리
 * - 상대 진영에 빼앗기면 즉시 버프 해제(OFF) 및 쿨다운 초기화 → 재탈환 시 새 선택 가능
 */
export function captureBuffCity(params: {
  readonly states: ReadonlyArray<BuffCityState>;
  readonly cityId: string;
  readonly newOwnerSide: FactionSide | null;
}): BuffCityActionResult {
  const exists = params.states.some((s) => s.cityId === params.cityId);
  if (!exists) {
    return { ok: false, reason: "존재하지 않는 버프성입니다.", states: params.states };
  }
  const next = params.states.map((s) => {
    if (s.cityId !== params.cityId) return s;
    if (s.ownerSide === params.newOwnerSide) return s;
    // 점령권이 변경(탈취/상실)되면 즉시 버프 해제(OFF) 및 고정 쿨다운 해제
    return {
      ...s,
      ownerSide: params.newOwnerSide,
      activeBuff: null,
      lockedUntilIso: null,
    };
  });
  return { ok: true, states: next };
}

/**
 * 명세서 4.2: 점령 중인 진영이 4종 버프(공격/방어/자원/행군) 중 1종 선택·활성화
 * - 선택 후 4시간 고정(쿨다운 만료 전 재전환 차단)
 */
export function selectBuffCityOption(params: {
  readonly states: ReadonlyArray<BuffCityState>;
  readonly cityId: string;
  readonly actorSide: FactionSide;
  readonly option: BuffCityOption;
  readonly nowIso: string;
}): BuffCityActionResult {
  const target = params.states.find((s) => s.cityId === params.cityId);
  if (!target) {
    return { ok: false, reason: "버프성을 찾을 수 없습니다.", states: params.states };
  }
  if (target.ownerSide !== params.actorSide) {
    return {
      ok: false,
      reason: "버프성을 점령 중인 진영만 버프를 활성화할 수 있습니다.",
      states: params.states,
    };
  }
  const nowMs = new Date(params.nowIso).getTime();
  if (target.activeBuff && target.lockedUntilIso) {
    const lockMs = new Date(target.lockedUntilIso).getTime();
    if (nowMs < lockMs) {
      const remainMin = Math.max(1, Math.ceil((lockMs - nowMs) / 60000));
      return {
        ok: false,
        reason: `버프 전환 4시간 고정 중입니다 (남은 시간 약 ${remainMin}분).`,
        states: params.states,
      };
    }
  }

  const nextLockedIso = new Date(nowMs + BUFF_CITY_LOCK_MS).toISOString();
  const next = params.states.map((s) =>
    s.cityId === params.cityId
      ? {
          ...s,
          activeBuff: params.option,
          lockedUntilIso: nextLockedIso,
        }
      : s
  );
  return { ok: true, states: next };
}

/** 진영별 현재 활성화된 버프성 효과 집계 (HUD·미니맵 실시간 표시용) */
export function summarizeActiveFactionBuffs(
  states: ReadonlyArray<BuffCityState>,
  side: FactionSide
): ActiveFactionBuffSummary {
  let attackBonusPct = 0;
  let defenseBonusPct = 0;
  let resourceBonusPct = 0;
  let marchSpeedBonusPct = 0;

  const activeCities: Array<{
    readonly cityId: string;
    readonly lane: LaneId;
    readonly buff: BuffCityOption;
    readonly label: string;
    readonly bonusPct: number;
  }> = [];

  for (const s of states) {
    if (s.ownerSide !== side || !s.activeBuff) continue;
    const spec = BUFF_CITY_SPECS[s.activeBuff];
    activeCities.push({
      cityId: s.cityId,
      lane: s.lane,
      buff: s.activeBuff,
      label: spec.shortLabel,
      bonusPct: spec.bonusPct,
    });
    if (s.activeBuff === "ATTACK") attackBonusPct += spec.bonusPct;
    else if (s.activeBuff === "DEFENSE") defenseBonusPct += spec.bonusPct;
    else if (s.activeBuff === "RESOURCE") resourceBonusPct += spec.bonusPct;
    else if (s.activeBuff === "MARCH_SPEED") marchSpeedBonusPct += spec.bonusPct;
  }

  return {
    side,
    activeCities,
    attackBonusPct,
    defenseBonusPct,
    resourceBonusPct,
    marchSpeedBonusPct,
  };
}

/**
 * 명세서 1장·6장: 청/홍 양 진영 각 5연맹 (3 고정 라인 + 2 숨김 자유 배치) 초기 상태 생성
 */
export function createInitialFactionDeployments(): ReadonlyArray<ManagedAllianceDeployment> {
  return [
    // 청진영 5연맹 (3 고정 + 2 자유)
    { allianceId: "blue-fixed-top", allianceName: "청룡 제1연맹 (탑 고정)", side: "BLUE", slotType: "FIXED_LANE", assignedLane: "TOP", revealedToEnemy: true },
    { allianceId: "blue-fixed-mid", allianceName: "청룡 제2연맹 (미드 고정)", side: "BLUE", slotType: "FIXED_LANE", assignedLane: "MID", revealedToEnemy: true },
    { allianceId: "blue-fixed-bot", allianceName: "청룡 제3연맹 (바텀 고정)", side: "BLUE", slotType: "FIXED_LANE", assignedLane: "BOT", revealedToEnemy: true },
    { allianceId: "blue-flex-1", allianceName: "청룡 기동 제4연맹 (자유1)", side: "BLUE", slotType: "FLEX_HIDDEN", assignedLane: "MID", revealedToEnemy: false },
    { allianceId: "blue-flex-2", allianceName: "청룡 기동 제5연맹 (자유2)", side: "BLUE", slotType: "FLEX_HIDDEN", assignedLane: "TOP", revealedToEnemy: false },
    // 홍진영 5연맹 (3 고정 + 2 숨김 자유 — 초기 정찰 전 안개 처리)
    { allianceId: "red-fixed-top", allianceName: "주작 제1연맹 (탑 고정)", side: "RED", slotType: "FIXED_LANE", assignedLane: "TOP", revealedToEnemy: true },
    { allianceId: "red-fixed-mid", allianceName: "주작 제2연맹 (미드 고정)", side: "RED", slotType: "FIXED_LANE", assignedLane: "MID", revealedToEnemy: true },
    { allianceId: "red-fixed-bot", allianceName: "주작 제3연맹 (바텀 고정)", side: "RED", slotType: "FIXED_LANE", assignedLane: "BOT", revealedToEnemy: true },
    { allianceId: "red-flex-1", allianceName: "주작 기습 제4연맹 (자유1)", side: "RED", slotType: "FLEX_HIDDEN", assignedLane: "BOT", revealedToEnemy: false },
    { allianceId: "red-flex-2", allianceName: "주작 기습 제5연맹 (자유2)", side: "RED", slotType: "FLEX_HIDDEN", assignedLane: "MID", revealedToEnemy: false },
  ];
}

/** 아군 총사령관의 자유 연맹 2개 비공개 라인 배치 */
export function assignFlexAllianceLane(params: {
  readonly deployments: ReadonlyArray<ManagedAllianceDeployment>;
  readonly allianceId: string;
  readonly actorSide: FactionSide;
  readonly targetLane: LaneId;
}): DeploymentActionResult {
  const target = params.deployments.find((d) => d.allianceId === params.allianceId);
  if (!target) {
    return { ok: false, reason: "연맹을 찾을 수 없습니다.", deployments: params.deployments };
  }
  if (target.side !== params.actorSide) {
    return { ok: false, reason: "아군 진영 연맹만 배치할 수 있습니다.", deployments: params.deployments };
  }
  if (target.slotType !== "FLEX_HIDDEN") {
    return {
      ok: false,
      reason: "라인 고정 연맹은 이동할 수 없습니다. 자유 전략 연맹 2개만 재배치 가능합니다.",
      deployments: params.deployments,
    };
  }
  const next = params.deployments.map((d) =>
    d.allianceId === params.allianceId
      ? { ...d, assignedLane: params.targetLane, revealedToEnemy: false }
      : d
  );
  return { ok: true, deployments: next };
}

/**
 * 관료(OFFICER) 역할의 정찰 액션 — 지정 라인에 숨겨진 상대 자유 연맹을 탐색·공개
 */
export function scoutEnemyLaneDeployments(params: {
  readonly deployments: ReadonlyArray<ManagedAllianceDeployment>;
  readonly scoutSide: FactionSide;
  readonly targetLane: LaneId;
  readonly actorRole: AllianceRoleTitle;
}): LaneScoutResult {
  if (params.actorRole !== "OFFICER" && params.actorRole !== "SUPREME_COMMANDER") {
    return {
      ok: false,
      reason: "정찰 권한 부족: 관료(OFFICER) 역할만 상대 숨김 자유 연맹을 정찰할 수 있습니다.",
      targetLane: params.targetLane,
      revealedAlliances: [],
      deployments: params.deployments,
      summary: "관료 역할이 필요합니다.",
    };
  }

  const enemySide: FactionSide = params.scoutSide === "BLUE" ? "RED" : "BLUE";
  const revealedAlliances: ManagedAllianceDeployment[] = [];

  const next = params.deployments.map((d) => {
    if (
      d.side === enemySide &&
      d.slotType === "FLEX_HIDDEN" &&
      d.assignedLane === params.targetLane
    ) {
      const updated: ManagedAllianceDeployment = { ...d, revealedToEnemy: true };
      revealedAlliances.push(updated);
      return updated;
    }
    return d;
  });

  const laneLabel = LANE_LABELS[params.targetLane];
  const summary =
    revealedAlliances.length > 0
      ? `🦅 ${laneLabel} 정찰 성공! 상대 숨김 자유 연맹 ${revealedAlliances.length}개 포착: ${revealedAlliances.map((a) => a.allianceName).join(", ")}`
      : `🦅 ${laneLabel} 정찰 완료: 해당 라인에는 상대 자유 연맹이 없습니다 (타 라인 집중 배치 추정).`;

  return {
    ok: true,
    targetLane: params.targetLane,
    revealedAlliances,
    deployments: next,
    summary,
  };
}

/** 시야(Fog of War) 적용 연맹 목록 — 미정찰 상대 자유 연맹은 안개 마스킹 */
export function getVisibleDeploymentsForViewer(
  deployments: ReadonlyArray<ManagedAllianceDeployment>,
  viewerSide: FactionSide
): ReadonlyArray<VisibleAllianceDeployment> {
  return deployments.map((d) => {
    const isEnemyFlexHidden =
      d.side !== viewerSide && d.slotType === "FLEX_HIDDEN" && !d.revealedToEnemy;
    return {
      allianceId: d.allianceId,
      allianceName: d.allianceName,
      side: d.side,
      slotType: d.slotType,
      assignedLane: isEnemyFlexHidden ? null : d.assignedLane,
      isFogHidden: isEnemyFlexHidden,
    };
  });
}

/**
 * 3라인(탑·미드·바텀) + 2전략 연맹(기동 로밍 / 지원 무쌍저지) 전장 특성 버프
 * - 정본 근거: 06_시너지_아이템과_무장_30인_3라인_매트릭스.md (5절)
 */
export type StrategicLanePosition = "TOP" | "MID" | "BOT" | "FLEX_ROAM" | "FLEX_ANTI_META";

export interface LanePositionCombatBuffSpec {
  readonly position: StrategicLanePosition;
  readonly label: string;
  readonly theme: string;
  readonly defenseBonus: number;
  readonly siegeBonus: number;
  readonly aoeAndExplosionBonus: number;
  readonly dotAndSustainBonus: number;
  readonly speedBonus: number;
  readonly antiUnrivaledBonus: number;
  readonly description: string;
}

export const LANE_POSITION_COMBAT_BUFFS: Readonly<
  Record<StrategicLanePosition, LanePositionCombatBuffSpec>
> = {
  TOP: {
    position: "TOP",
    label: "상단 (탑 · 요새 철벽 공성)",
    theme: "요새 · 철벽 · 방패 분쇄",
    defenseBonus: 0.08,
    siegeBonus: 0.12,
    aoeAndExplosionBonus: 0,
    dotAndSustainBonus: 0,
    speedBonus: 0,
    antiUnrivaledBonus: 0,
    description: "탑 라인 전장 특성: 방어·보강 효율 +8%, 공성 성벽 피해 +12%",
  },
  MID: {
    position: "MID",
    label: "중앙 (미드 · 도로 밀집 한타)",
    theme: "광역 원소폭발 · 연쇄 한타",
    defenseBonus: 0,
    siegeBonus: 0.06,
    aoeAndExplosionBonus: 0.12,
    dotAndSustainBonus: 0,
    speedBonus: 0,
    antiUnrivaledBonus: 0,
    description: "미드 라인 전장 특성: 6대 원소폭발 및 광역 피해 +12%, 중앙 관문 공성 +6%",
  },
  BOT: {
    position: "BOT",
    label: "하단 (바텀 · 보급선 소모전)",
    theme: "지속 DOT · 정화 유지",
    defenseBonus: 0.04,
    siegeBonus: 0,
    aoeAndExplosionBonus: 0,
    dotAndSustainBonus: 0.12,
    speedBonus: 0,
    antiUnrivaledBonus: 0,
    description: "바텀 라인 전장 특성: 지속 피해(DOT)·회복/정화 효율 +12%, 장기전 방어 +4%",
  },
  FLEX_ROAM: {
    position: "FLEX_ROAM",
    label: "전략 1연맹 (기동 · 정글 로밍 갱킹)",
    theme: "초고속 선공 · 은신 유격 · 연참",
    defenseBonus: 0,
    siegeBonus: 0,
    aoeAndExplosionBonus: 0,
    dotAndSustainBonus: 0,
    speedBonus: 8,
    antiUnrivaledBonus: 0,
    description: "기동 전략 연맹 특성: 전 부대 선공 +8, 개전 첫 턴 암살·로밍 우위",
  },
  FLEX_ANTI_META: {
    position: "FLEX_ANTI_META",
    label: "전략 2연맹 (지원 · 무쌍 저지 저격)",
    theme: "천하무쌍 절단 · CoC 봉쇄",
    defenseBonus: 0.04,
    siegeBonus: 0,
    aoeAndExplosionBonus: 0,
    dotAndSustainBonus: 0,
    speedBonus: 4,
    antiUnrivaledBonus: 0.15,
    description: "지원 전략 연맹 특성: 천하무쌍(5연참+)·버프 누적 적 대상 피해 +15%, 선공 +4",
  },
};

export function resolveLanePositionCombatBuff(
  position: StrategicLanePosition | null | undefined
): LanePositionCombatBuffSpec | null {
  if (!position) return null;
  return LANE_POSITION_COMBAT_BUFFS[position] ?? null;
}
