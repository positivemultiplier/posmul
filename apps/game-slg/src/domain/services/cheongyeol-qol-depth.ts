/**
 * 《삼국지: 천하결전 (三国：谋定天下)》 3대 감부(降肝减负) 편의성 & 깊이 도메인 서비스
 * 1) 원클릭 전 부대 일괄 보충 (一键补兵)
 * 2) 무장 레벨·경험치 무손실 치환 (武将无损置换)
 * 3) 자동 길뚫기 경로·무료 체력(압도 0) 분석 (自动铺路)
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

import { evaluateTileStaminaAndXp } from "./pioneering-rules";

export interface ReplenishableSquad {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly troopsCount: number;
  readonly maxTroops: number;
}

export interface AutoReplenishPlan<T extends ReplenishableSquad> {
  readonly updatedSquads: ReadonlyArray<T>;
  readonly totalAdded: number;
  readonly remainingReserve: number;
  readonly filledSquadCount: number;
  readonly summary: string;
}

/**
 * 대기(IDLE) 상태의 모든 부대를 예비병으로 원클릭 일괄 보충
 */
export function planAutoReplenishAllSquads<T extends ReplenishableSquad>(
  squads: ReadonlyArray<T>,
  reserveTroops: number
): AutoReplenishPlan<T> {
  let pool = Math.max(0, Math.floor(reserveTroops));
  let totalAdded = 0;
  let filledSquadCount = 0;

  const updatedSquads = squads.map((sq) => {
    if (sq.status !== "IDLE" || pool <= 0) return sq;
    const deficit = Math.max(0, sq.maxTroops - sq.troopsCount);
    if (deficit <= 0) return sq;
    const add = Math.min(deficit, pool);
    pool -= add;
    totalAdded += add;
    filledSquadCount += 1;
    return {
      ...sq,
      troopsCount: sq.troopsCount + add,
    };
  });

  const summary =
    totalAdded > 0
      ? `전 부대 일괄 보충 완료! ${filledSquadCount}개 부대 +${totalAdded.toLocaleString()}병 충원 (잔여 예비병 ${pool.toLocaleString()})`
      : pool <= 0
        ? "예비병이 부족해 보충할 수 없습니다. 내성 징병 또는 긴급 징병을 사용하세요."
        : "모든 대기 부대가 이미 만병(100%) 상태입니다.";

  return {
    updatedSquads,
    totalAdded,
    remainingReserve: pool,
    filledSquadCount,
    summary,
  };
}

export interface SwappableGeneral {
  readonly id: string;
  readonly level: number;
  readonly exp: number;
  readonly stamina?: number;
  readonly general: { readonly name: string };
}

export interface ZeroLossSwapResult<T extends SwappableGeneral> {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextGenerals: ReadonlyArray<T>;
  readonly summary: string;
}

/**
 * 두 무장의 레벨·경험치·체력을 100% 무손실 교환 (시즌 초반 조합 실험 비용 0)
 */
export function swapGeneralLevelsZeroLoss<T extends SwappableGeneral>(
  generals: ReadonlyArray<T>,
  sourcePgId: string,
  targetPgId: string
): ZeroLossSwapResult<T> {
  if (!sourcePgId || !targetPgId || sourcePgId === targetPgId) {
    return {
      ok: false,
      reason: "서로 다른 두 무장을 선택해야 무손실 치환이 가능합니다.",
      nextGenerals: generals,
      summary: "서로 다른 두 무장을 선택하세요.",
    };
  }
  const src = generals.find((g) => g.id === sourcePgId);
  const dst = generals.find((g) => g.id === targetPgId);
  if (!src || !dst) {
    return {
      ok: false,
      reason: "선택한 무장을 찾을 수 없습니다.",
      nextGenerals: generals,
      summary: "무장을 찾을 수 없습니다.",
    };
  }

  const nextGenerals = generals.map((g) => {
    if (g.id === src.id) {
      return {
        ...g,
        level: dst.level,
        exp: dst.exp,
        ...(dst.stamina !== undefined ? { stamina: dst.stamina } : {}),
      };
    }
    if (g.id === dst.id) {
      return {
        ...g,
        level: src.level,
        exp: src.exp,
        ...(src.stamina !== undefined ? { stamina: src.stamina } : {}),
      };
    }
    return g;
  });

  return {
    ok: true,
    nextGenerals,
    summary: `무손실 치환 완료! ${src.general.name}(Lv.${src.level}→Lv.${dst.level}) ↔ ${dst.general.name}(Lv.${dst.level}→Lv.${src.level})`,
  };
}

export interface AutoPaveRouteSummary {
  readonly distanceSteps: number;
  readonly freeStaminaSteps: number;
  readonly totalStaminaCost: number;
  readonly estimatedSeconds: number;
  readonly badgeLabel: string;
}

/**
 * 원거리 타일 자동 길뚫기(自动铺路) 경로·무료 체력 구간·예상 시간 분석
 */
export function buildAutoPaveRouteSummary(params: {
  readonly fromQ: number;
  readonly fromR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly squadPower: number;
  readonly targetDefenderPower: number;
  readonly intermediateDefenderPower?: number;
}): AutoPaveRouteSummary {
  const {
    fromQ,
    fromR,
    targetQ,
    targetR,
    squadPower,
    targetDefenderPower,
    intermediateDefenderPower = 450,
  } = params;
  const distanceSteps = Math.max(1, Math.abs(targetQ - fromQ) + Math.abs(targetR - fromR));
  const intermediateSteps = Math.max(0, distanceSteps - 1);
  const midEval = evaluateTileStaminaAndXp(squadPower, intermediateDefenderPower);
  const endEval = evaluateTileStaminaAndXp(squadPower, targetDefenderPower);

  const freeStaminaSteps =
    (midEval.staminaCost === 0 ? intermediateSteps : 0) + (endEval.staminaCost === 0 ? 1 : 0);
  const totalStaminaCost = intermediateSteps * midEval.staminaCost + endEval.staminaCost;
  const estimatedSeconds = Math.max(4, distanceSteps * 4);

  const badgeLabel =
    freeStaminaSteps > 0
      ? `자동 길뚫기 ${distanceSteps}칸 · 압도 무료 ${freeStaminaSteps}칸 · 체력 ${totalStaminaCost} · 약 ${estimatedSeconds}초`
      : `자동 길뚫기 ${distanceSteps}칸 · 체력 ${totalStaminaCost} · 약 ${estimatedSeconds}초`;

  return {
    distanceSteps,
    freeStaminaSteps,
    totalStaminaCost,
    estimatedSeconds,
    badgeLabel,
  };
}

export interface AutoPaveWaypoint {
  readonly q: number;
  readonly r: number;
  readonly stepIndex: number;
}

export interface AutoPaveWaypointPlan {
  readonly waypoints: ReadonlyArray<AutoPaveWaypoint>;
  readonly totalSteps: number;
  readonly truncated: boolean;
  readonly previewLabel: string;
}

/**
 * 원거리 타일 자동 길뚫기(自动铺路) 최단 경유 좌표 시퀀스 생성
 */
export function buildAutoPaveWaypoints(params: {
  readonly fromQ: number;
  readonly fromR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly maxSteps?: number;
}): AutoPaveWaypointPlan {
  const { fromQ, fromR, targetQ, targetR, maxSteps = 5 } = params;
  const totalSteps = Math.max(0, Math.abs(targetQ - fromQ) + Math.abs(targetR - fromR));
  if (totalSteps === 0) {
    return {
      waypoints: [],
      totalSteps: 0,
      truncated: false,
      previewLabel: `(${targetQ},${targetR})`,
    };
  }

  const limit = Math.max(1, Math.min(totalSteps, maxSteps));
  const waypoints: AutoPaveWaypoint[] = [];
  let curQ = fromQ;
  let curR = fromR;
  for (let i = 1; i <= limit; i += 1) {
    const dq = targetQ - curQ;
    const dr = targetR - curR;
    if (Math.abs(dq) >= Math.abs(dr) && dq !== 0) {
      curQ += Math.sign(dq);
    } else if (dr !== 0) {
      curR += Math.sign(dr);
    }
    waypoints.push({ q: curQ, r: curR, stepIndex: i });
  }

  const truncated = totalSteps > limit;
  const previewCoords = waypoints.slice(0, 3).map((w) => `(${w.q},${w.r})`).join(" → ");
  const previewLabel = truncated
    ? `${previewCoords} … 총 ${totalSteps}칸`
    : waypoints.map((w) => `(${w.q},${w.r})`).join(" → ");

  return {
    waypoints,
    totalSteps,
    truncated,
    previewLabel,
  };
}

export interface BattleReportDiagnosis {
  readonly grade: "압승 (S)" | "우세 승 (A)" | "신승 (B)" | "접전 (C)" | "전손 주의 (D)";
  readonly tone: "emerald" | "sky" | "amber" | "rose";
  readonly exchangeRatio: number;
  readonly causeLabel: string;
  readonly recommendation: string;
  readonly actionKind: "OPEN_SQUAD_TRAINING" | "AUTO_REPLENISH" | "KEEP_PUSHING";
  readonly actionLabel: string;
}

/**
 * 《삼국지: 천하결전》 전보 자동 진단 (战报自动分析)
 * - 승패·교환비·상성 키워드를 1초 판독해 원인 진단 및 다음 행동 추천
 */
export function diagnoseBattleReport(params: {
  readonly outcome: "VICTORY" | "DRAW" | "DEFEAT" | string;
  readonly attackerLosses: number;
  readonly defenderLosses: number;
  readonly summary: string;
}): BattleReportDiagnosis {
  const { outcome, attackerLosses, defenderLosses, summary } = params;
  const safeAtk = Math.max(1, attackerLosses);
  const exchangeRatio = Number((defenderLosses / safeAtk).toFixed(2));
  const hasCounterPenalty = /역상성|상성 불리|불리/.test(summary);
  const hasCounterAdvantage = /상성 우위|상성 적중|유리/.test(summary);

  if (outcome === "DEFEAT" || exchangeRatio < 0.75) {
    return {
      grade: "전손 주의 (D)",
      tone: "rose",
      exchangeRatio,
      causeLabel: hasCounterPenalty
        ? "병종 역상성 페널티 및 전력 열세"
        : "수비군 대비 병력·무장 레벨 열세",
      recommendation:
        "수비 편제의 약점 병종으로 전환하거나, 군영 [육성 → 무손실 치환]으로 고레벨 무장을 투입한 뒤 재도전하세요.",
      actionKind: "OPEN_SQUAD_TRAINING",
      actionLabel: "군영 · 무손실 치환 열기",
    };
  }

  if (outcome === "DRAW") {
    return {
      grade: "접전 (C)",
      tone: "amber",
      exchangeRatio,
      causeLabel: hasCounterPenalty
        ? "병종 상성 불리로 결정타 부족"
        : "전력 비등 · 8턴 내 결판 미달",
      recommendation:
        "좌측 [⚡ 일괄 보충]으로 만병 복구 후 2차 후속 출진하거나, 전법·진형 시너지를 맞춰 돌파하세요.",
      actionKind: "AUTO_REPLENISH",
      actionLabel: "군영 · 병종/진형 보강",
    };
  }

  if (exchangeRatio >= 2.0) {
    return {
      grade: "압승 (S)",
      tone: "emerald",
      exchangeRatio,
      causeLabel: hasCounterAdvantage
        ? "병종 상성 우위 적중 · 최소 피해 완승"
        : "압도적 화력 · 저손실 개척 성공",
      recommendation:
        "교환비가 매우 우수합니다. 동일 편성으로 상위 +1레벨 자원지 또는 자동 길뚫기 연속 개척을 추천합니다.",
      actionKind: "KEEP_PUSHING",
      actionLabel: "군영 편성 확인",
    };
  }

  if (exchangeRatio >= 1.25) {
    return {
      grade: "우세 승 (A)",
      tone: "sky",
      exchangeRatio,
      causeLabel: hasCounterAdvantage
        ? "상성 우위 기반 안정적 승리"
        : "전력 우위 확보 · 표준 개척 손실",
      recommendation:
        "안정적인 승리입니다. [⚡ 일괄 보충]으로 병력을 채운 뒤 인접 고레벨 타일로 확장하세요.",
      actionKind: "KEEP_PUSHING",
      actionLabel: "군영 편성 확인",
    };
  }

  return {
    grade: "신승 (B)",
    tone: "amber",
    exchangeRatio,
    causeLabel: hasCounterPenalty
      ? "승리했으나 병종 역상성으로 손실 과다"
      : "승리했으나 아군 병력 소모 과다 (교환비 1.25 미만)",
    recommendation:
      "병종 상성을 맞추거나 군영 [육성 → 무손실 치환]으로 주력 무장 레벨을 올려 교환비를 1.5:1 이상으로 개선하세요.",
    actionKind: "OPEN_SQUAD_TRAINING",
    actionLabel: "군영 · 무손실 치환 열기",
  };
}

export interface CastleAffairsBuildingCandidate {
  readonly key: string;
  readonly name: string;
  readonly level: number;
  readonly maxLevel: number;
  readonly affordable: boolean;
}

export interface CastleAffairsDelegationPlan {
  readonly actionKind: "HEAL_WOUNDED" | "UPGRADE_BUILDING" | "RECRUIT_TROOPS" | "COLLECT_TAX" | "ALL_CLEAR";
  readonly targetBuildingKey?: string;
  readonly buttonLabel: string;
  readonly reason: string;
  readonly canExecute: boolean;
}

const CASTLE_UPGRADE_PRIORITY: ReadonlyArray<string> = [
  "hall",
  "barracks",
  "warehouse",
  "academy",
  "market",
  "forge",
];

/**
 * 《삼국지: 천하결전》 내성 원클릭 정무 위임 (政务委任)
 * - 부상병 치료 > 주공부(대전) > 병영 > 창고 > 태학 > 시장 > 징병 > 징세 우선순위 자동 판정
 */
export function planCastleAffairsDelegation(params: {
  readonly woundedTroops: number;
  readonly hasActiveUpgrade: boolean;
  readonly buildings: ReadonlyArray<CastleAffairsBuildingCandidate>;
  readonly reserveTroops: number;
  readonly canRecruit: boolean;
}): CastleAffairsDelegationPlan {
  const { woundedTroops, hasActiveUpgrade, buildings, reserveTroops, canRecruit } = params;

  if (woundedTroops > 0) {
    return {
      actionKind: "HEAL_WOUNDED",
      buttonLabel: `정무 위임 · 부상병 ${woundedTroops.toLocaleString()} 치료`,
      reason: "부상병을 먼저 치료해야 출진 병력 손실을 최소화할 수 있습니다.",
      canExecute: true,
    };
  }

  if (!hasActiveUpgrade) {
    const byKey = new Map(buildings.map((b) => [b.key, b]));
    for (const key of CASTLE_UPGRADE_PRIORITY) {
      const b = byKey.get(key);
      if (b && b.level < b.maxLevel && b.affordable) {
        return {
          actionKind: "UPGRADE_BUILDING",
          targetBuildingKey: b.key,
          buttonLabel: `정무 위임 · ${b.name} Lv.${b.level + 1} 착공`,
          reason: `천하결전 성건 우선순위(대전 > 병영 > 창고 > 태학)에 따라 ${b.name} 증축을 추천합니다.`,
          canExecute: true,
        };
      }
    }
  }

  if (reserveTroops < 3000 && canRecruit) {
    return {
      actionKind: "RECRUIT_TROOPS",
      buttonLabel: "정무 위임 · 예비병 +500 징병",
      reason: "예비병이 3,000 미만입니다. 연속 개척을 위해 예비병을 확보하세요.",
      canExecute: true,
    };
  }

  return {
    actionKind: "COLLECT_TAX",
    buttonLabel: "정무 위임 · 세금 징수",
    reason: "대기 중인 긴급 증축/치료가 없어 금화 징수를 바로 수행합니다.",
    canExecute: true,
  };
}

export interface TroopCounterMatrixBrief {
  readonly troopLabel: string;
  readonly strongAgainst: string;
  readonly weakAgainst: string;
  readonly roleSummary: string;
  readonly badgeText: string;
}

/**
 * 《삼국지: 천하결전》 4병종 순환 상성 (방패 > 궁 > 창 > 기 > 방패) + 공성병 1줄 요약
 */
export function getTroopCounterMatrixBrief(troopType: string): TroopCounterMatrixBrief {
  switch (troopType) {
    case "SHIELD":
      return {
        troopLabel: "방패병",
        strongAgainst: "궁병 (+20%)",
        weakAgainst: "기병 (-15%)",
        roleSummary: "전열 탱커 · 궁병 화력 차단",
        badgeText: "방패병: 궁병 유리(+20%) · 기병 불리(-15%)",
      };
    case "ARCHER":
      return {
        troopLabel: "궁병",
        strongAgainst: "창병 (+20%)",
        weakAgainst: "방패병 (-15%)",
        roleSummary: "후열 폭딜 · 창병 카운터",
        badgeText: "궁병: 창병 유리(+20%) · 방패병 불리(-15%)",
      };
    case "SPEAR":
      return {
        troopLabel: "창병",
        strongAgainst: "기병 (+20%)",
        weakAgainst: "궁병 (-15%)",
        roleSummary: "돌격 저지 · 기병 카운터",
        badgeText: "창병: 기병 유리(+20%) · 궁병 불리(-15%)",
      };
    case "CAVALRY":
      return {
        troopLabel: "기병",
        strongAgainst: "방패병 (+20%)",
        weakAgainst: "창병 (-15%)",
        roleSummary: "고속 기동 · 방패병 돌파",
        badgeText: "기병: 방패병 유리(+20%) · 창병 불리(-15%)",
      };
    default:
      return {
        troopLabel: "공성병",
        strongAgainst: "성문·내구도 (+60%)",
        weakAgainst: "전 병종 (-20%)",
        roleSummary: "공성 전용 · 성문 파괴 특화",
        badgeText: "공성병: 성문 내구도 특화(+60%) · 야전 전 병종 불리",
      };
  }
}

export type SmartResourcePreference = "AUTO" | "WOOD" | "IRON" | "STONE" | "FOOD";

export interface SearchableWorldTile {
  readonly q: number;
  readonly r: number;
  readonly terrain: string;
  readonly level?: number;
  readonly resourceLevel?: number;
  readonly ownerPlayerId: string | null;
}

export interface SmartResourceTileResult {
  readonly found: boolean;
  readonly targetResource: Exclude<SmartResourcePreference, "AUTO">;
  readonly targetResourceLabel: string;
  readonly maxSafeLevel: number;
  readonly tile: (SearchableWorldTile & { readonly level: number; readonly distance: number }) | null;
  readonly summary: string;
}

const RESOURCE_LABEL_KR: Record<Exclude<SmartResourcePreference, "AUTO">, string> = {
  WOOD: "목재(벌목림)",
  IRON: "철광(철광맥)",
  STONE: "석재(채석장)",
  FOOD: "식량(농장)",
};

function matchesTerrainForResource(
  terrain: string,
  res: Exclude<SmartResourcePreference, "AUTO">
): boolean {
  const upper = terrain.toUpperCase();
  if (res === "WOOD") return upper === "FOREST";
  if (res === "IRON") return upper === "IRON" || upper === "MINE";
  if (res === "STONE") return upper === "QUARRY";
  return upper === "FARM" || upper === "PLAIN";
}

/**
 * 《삼국지: 천하결전》 스마트 자원지 탐색기 (土地搜索)
 * - AUTO 시 보유 자원이 가장 부족한 자원을 자동 선별
 * - 레드팀 전멸 방지: 현재 아군 병력 기준 안전 점령 레벨(maxSafeLevel) 이내의 최단 거리 빈 타일을 우선 반환
 */
export function findSmartResourceTile(params: {
  readonly tiles: ReadonlyArray<SearchableWorldTile>;
  readonly homeQ: number;
  readonly homeR: number;
  readonly resources: {
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
    readonly food: number;
  };
  readonly preferredResource: SmartResourcePreference;
  readonly squadTroops: number;
}): SmartResourceTileResult {
  const { tiles, homeQ, homeR, resources, preferredResource, squadTroops } = params;

  const resourcePairs: Array<[Exclude<SmartResourcePreference, "AUTO">, number]> = [
    ["WOOD", resources.wood],
    ["IRON", resources.iron],
    ["STONE", resources.stone],
    ["FOOD", resources.food],
  ];
  resourcePairs.sort((a, b) => a[1] - b[1]);
  const targetResource: Exclude<SmartResourcePreference, "AUTO"> =
    preferredResource !== "AUTO" ? preferredResource : resourcePairs[0]![0];

  const targetResourceLabel = RESOURCE_LABEL_KR[targetResource];
  const maxSafeLevel =
    squadTroops <= 1200 ? 3 : squadTroops <= 2500 ? 5 : squadTroops <= 5000 ? 7 : 10;

  const candidates = tiles
    .filter((t) => !t.ownerPlayerId && matchesTerrainForResource(t.terrain, targetResource))
    .map((t) => ({
      ...t,
      level: t.level ?? t.resourceLevel ?? 1,
      distance: Math.abs(t.q - homeQ) + Math.abs(t.r - homeR),
    }))
    .filter((t) => t.distance >= 1);

  if (candidates.length === 0) {
    return {
      found: false,
      targetResource,
      targetResourceLabel,
      maxSafeLevel,
      tile: null,
      summary: `주변에서 점령 가능한 ${targetResourceLabel} 빈 타일을 찾지 못했습니다.`,
    };
  }

  const safeNearby = candidates
    .filter((t) => t.level <= maxSafeLevel && t.distance <= 15)
    .sort((a, b) => a.distance - b.distance || b.level - a.level);

  const safeAny = candidates
    .filter((t) => t.level <= maxSafeLevel)
    .sort((a, b) => a.distance - b.distance || b.level - a.level);

  const fallbackAny = [...candidates].sort((a, b) => a.distance - b.distance || a.level - b.level);
  const picked = safeNearby[0] ?? safeAny[0] ?? fallbackAny[0]!;

  const safeTag =
    picked.level <= maxSafeLevel
      ? `안전 추천 (적정 ≤Lv.${maxSafeLevel})`
      : `고난도 주의 (권장 ≤Lv.${maxSafeLevel})`;

  return {
    found: true,
    targetResource,
    targetResourceLabel,
    maxSafeLevel,
    tile: picked,
    summary: `${targetResourceLabel} Lv.${picked.level} (${picked.q},${picked.r}) 탐색 완료 · 거리 ${picked.distance}칸 · ${safeTag}`,
  };
}

export interface BattleInboxMetrics {
  readonly total: number;
  readonly wins: number;
  readonly lossesOrDraws: number;
  readonly winRatePct: number;
  readonly currentWinStreak: number;
  readonly maxWinStreak: number;
  readonly totalKills: number;
  readonly totalLosses: number;
  readonly streakBannerLabel: string;
}

/**
 * Sprint 51: 《삼국지: 천하결전》 전보함 연승(연참)·전적 요약 배너 지표 계산
 * - reports는 최신순(index 0 = 가장 최근 전투)으로 전달됨
 */
export function computeBattleInboxMetrics(
  reports: ReadonlyArray<{
    readonly outcome: "VICTORY" | "DEFEAT" | "DRAW";
    readonly attackerLosses: number;
    readonly defenderLosses: number;
  }>
): BattleInboxMetrics {
  const total = reports.length;
  if (total === 0) {
    return {
      total: 0,
      wins: 0,
      lossesOrDraws: 0,
      winRatePct: 0,
      currentWinStreak: 0,
      maxWinStreak: 0,
      totalKills: 0,
      totalLosses: 0,
      streakBannerLabel: "전투 기록 대기 중",
    };
  }

  let wins = 0;
  let totalKills = 0;
  let totalLosses = 0;
  let currentWinStreak = 0;
  let streakBroken = false;
  let runningStreak = 0;
  let maxWinStreak = 0;

  for (const rep of reports) {
    totalKills += Math.max(0, rep.defenderLosses);
    totalLosses += Math.max(0, rep.attackerLosses);
    if (rep.outcome === "VICTORY") {
      wins += 1;
      if (!streakBroken) currentWinStreak += 1;
      runningStreak += 1;
      if (runningStreak > maxWinStreak) maxWinStreak = runningStreak;
    } else {
      streakBroken = true;
      runningStreak = 0;
    }
  }

  const lossesOrDraws = total - wins;
  const winRatePct = Math.round((wins / total) * 100);
  const streakBannerLabel =
    currentWinStreak >= 2
      ? `${currentWinStreak}연참 진행 중`
      : maxWinStreak >= 2
        ? `최고 ${maxWinStreak}연참 · 승률 ${winRatePct}%`
        : `누적 ${total}전 ${wins}승 · 승률 ${winRatePct}%`;

  return {
    total,
    wins,
    lossesOrDraws,
    winRatePct,
    currentWinStreak,
    maxWinStreak,
    totalKills,
    totalLosses,
    streakBannerLabel,
  };
}
