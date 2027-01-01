/**
 * 《삼국지: 천하결전》 공식 게임가이드(newslg-kr.biligames.com/gameguide/h5) 통합 규칙 SSOT
 * - 외부 의존성 0 (순수 함수)
 * - 개척 권장 레벨 & [적군이 너무 강합니다! → 향상 방법]
 * - 체력 상한(200/진군 240) · 저레벨 길뚫기 차등 소모(20/10/0) · 마이너스 체력 · 닭구이/오미자
 * - 전법 초기화 동전 100% 반환 · 무장 레벨 치환(낮은 체력 승계)
 * - 열세 동맹 보호 계책 [배구일전] (패업 150 미만 → 손실 50% 군량 반환 + 징병 2배속)
 * - 일일 횟수 누적(내성 둔전 최대 20회 · 역도 토벌 최대 6회) · 시즌 결산(개인 80% + 동맹 20%)
 * - S1 공식 인기 부대 조합 7선 & 보유 무장 매칭 · 천하지도 [사건 회고] 빌더
 */

import type {
  AllianceEntity,
  CityEntity,
  MarchEntity,
  PlayerGeneralEntity,
} from "../entities/game-models";
import type { TroopType } from "../value-objects/troop-type";
import type { SlgProfessionId } from "./pioneering-rules";

/** 공식 가이드 기준 토지 레벨별 개척 권장 평균 레벨 */
export const OFFICIAL_TILE_RECOMMENDED_LEVELS: Readonly<Record<number, number>> = {
  1: 1,
  2: 5,
  3: 8,
  4: 12,
  5: 15,
  6: 20,
  7: 25,
  8: 30,
  9: 35,
  10: 40,
};

export function getRecommendedPioneerLevel(tileLevel: number): number {
  const lv = Math.max(1, Math.min(10, Math.round(tileLevel)));
  return OFFICIAL_TILE_RECOMMENDED_LEVELS[lv] ?? 15;
}

export interface TileImprovementAction {
  readonly id: "LEVEL_UP" | "TACTIC_UPGRADE" | "TROOP_COUNTER" | "REFILL_TROOPS";
  readonly label: string;
  readonly detail: string;
}

export interface TileReadinessGuide {
  readonly recommendedLevel: number;
  readonly beginnerSafeLevel: number;
  readonly isTooStrong: boolean;
  readonly warningTitle: string | null;
  readonly summaryBadge: string;
  readonly improvementActions: ReadonlyArray<TileImprovementAction>;
}

/**
 * 토지 클릭·출정 전 "[적군이 너무 강합니다!]" 및 "[향상 방법]" 진단
 */
export function evaluateTileReadinessGuide(params: {
  readonly targetTileLevel: number;
  readonly squadAvgLevel: number;
  readonly squadTroops: number;
  readonly defenderTroops: number;
}): TileReadinessGuide {
  const recommendedLevel = getRecommendedPioneerLevel(params.targetTileLevel);
  const beginnerSafeLevel = recommendedLevel + 2;
  const levelGap = recommendedLevel - Math.max(1, params.squadAvgLevel);
  const troopRatio =
    params.defenderTroops > 0 ? Math.max(0, params.squadTroops) / params.defenderTroops : 1;

  const isTooStrong = levelGap >= 3 || troopRatio < 0.72;
  const improvementActions: TileImprovementAction[] = [];

  if (levelGap >= 2) {
    improvementActions.push({
      id: "LEVEL_UP",
      label: "장수 육성 · 소탕",
      detail: `권장 Lv.${recommendedLevel}까지 내성 개간·저레벨 소탕으로 레벨을 먼저 올리세요.`,
    });
  }
  if (troopRatio < 0.85) {
    improvementActions.push({
      id: "REFILL_TROOPS",
      label: "병력 보충 · 병영 증축",
      detail: `수비군(${params.defenderTroops.toLocaleString()}명) 대비 병력이 부족합니다. 예비병 충원 후 출진하세요.`,
    });
  }
  improvementActions.push(
    {
      id: "TACTIC_UPGRADE",
      label: "전법 강화 (100% 반환)",
      detail: "전법 탈착·초기화 시 동전이 100% 반환되니 부담 없이 조합을 바꿔보세요.",
    },
    {
      id: "TROOP_COUNTER",
      label: "병종 상성 · 진형 조정",
      detail: "수비군 약점 병종(+14%~+20%)과 전열 탱커 진형으로 피해를 줄일 수 있습니다.",
    }
  );

  return {
    recommendedLevel,
    beginnerSafeLevel,
    isTooStrong,
    warningTitle: isTooStrong ? "적군이 너무 강합니다!" : null,
    summaryBadge: isTooStrong
      ? `⚠️ 권장 Lv.${recommendedLevel} (부족)`
      : `권장 Lv.${recommendedLevel} · 안정`,
    improvementActions,
  };
}

/** 공식 체력 상한 (기본 200 · 진군 직업 240) */
export const OFFICIAL_MAX_STAMINA_DEFAULT = 200;
export const OFFICIAL_MAX_STAMINA_VANGUARD = 240;

export function getOfficialMaxStamina(professionId?: SlgProfessionId | string | null): number {
  return professionId === "VANGUARD"
    ? OFFICIAL_MAX_STAMINA_VANGUARD
    : OFFICIAL_MAX_STAMINA_DEFAULT;
}

export interface OfficialTileStaminaCostResult {
  readonly staminaCost: 0 | 10 | 20;
  readonly isFreeRoadPave: boolean;
  readonly badgeLabel: string;
}

/**
 * 공식 가이드 체력 차등 소모 (20 / 10 / 0):
 * - PvP 교전: 일괄 20
 * - 최저 레벨 무장 >= 토지 권장 레벨 + 10 (또는 Lv.1~3 저레벨 토지 & 무장 Lv.15+): 0 (저레벨 길뚫기 무료!)
 * - 최저 레벨 무장 >= 토지 권장 레벨 + 5: 10
 * - 그 외: 20
 */
export function evaluateOfficialTileStaminaCost(params: {
  readonly minGeneralLevel: number;
  readonly targetTileLevel: number;
  readonly isPvp?: boolean;
}): OfficialTileStaminaCostResult {
  if (params.isPvp) {
    return {
      staminaCost: 20,
      isFreeRoadPave: false,
      badgeLabel: "PvP 교전 · 체력 20",
    };
  }
  const recLv = getRecommendedPioneerLevel(params.targetTileLevel);
  const minLv = Math.max(1, Math.round(params.minGeneralLevel));
  const diff = minLv - recLv;

  if (diff >= 10 || (params.targetTileLevel <= 3 && minLv >= 15)) {
    return {
      staminaCost: 0,
      isFreeRoadPave: true,
      badgeLabel: "길뚫기 체력 0",
    };
  }
  if (diff >= 5) {
    return {
      staminaCost: 10,
      isFreeRoadPave: false,
      badgeLabel: "저레벨 감면 · 체력 10",
    };
  }
  return {
    staminaCost: 20,
    isFreeRoadPave: false,
    badgeLabel: "표준 개척 · 체력 20",
  };
}

/** 마이너스 체력 잠금 판정 (체력 20 미만 피격 시 마이너스 전환 → 귀환 외 행동 불가) */
export function evaluateNegativeStaminaLock(currentStamina: number): {
  readonly isLocked: boolean;
  readonly label: string | null;
} {
  if (currentStamina < 0) {
    return {
      isLocked: true,
      label: `마이너스 체력(${currentStamina}) — 귀환 외 모든 행동 불가`,
    };
  }
  return { isLocked: false, label: null };
}

export type StaminaRecoveryItemKind = "ROAST_CHICKEN" | "OMIZA_NORMAL" | "OMIZA_FINE";

export const MAX_DAILY_OMIZA_USES = 3;
export const ROAST_CHICKEN_MAX_GENERAL_LEVEL = 29;

/**
 * 체력 회복 아이템 판정:
 * - 닭구이: 부대 전원 +60 (부대 내 30레벨 이상 무장 포함 시 사용 불가)
 * - 오미자(청낭 단약): 레벨 제한 없음, 매일 최대 3회 (일반 +30 / 정품 +60)
 */
export function evaluateStaminaRecoveryItem(params: {
  readonly itemKind: StaminaRecoveryItemKind;
  readonly squadGeneralLevels: ReadonlyArray<number>;
  readonly dailyOmizaUsed?: number;
}): {
  readonly ok: boolean;
  readonly restoreAmount: number;
  readonly reason: string;
} {
  if (params.itemKind === "ROAST_CHICKEN") {
    const hasHighLevel = params.squadGeneralLevels.some(
      (lv) => lv > ROAST_CHICKEN_MAX_GENERAL_LEVEL
    );
    if (hasHighLevel) {
      return {
        ok: false,
        restoreAmount: 0,
        reason: "부대 내 30레벨 이상 무장이 포함되어 닭구이를 사용할 수 없습니다.",
      };
    }
    return {
      ok: true,
      restoreAmount: 60,
      reason: "닭구이 사용: 부대 전원 체력 +60 회복",
    };
  }

  const used = Math.max(0, Math.floor(params.dailyOmizaUsed ?? 0));
  if (used >= MAX_DAILY_OMIZA_USES) {
    return {
      ok: false,
      restoreAmount: 0,
      reason: `오미자는 하루 최대 ${MAX_DAILY_OMIZA_USES}회까지만 사용할 수 있습니다.`,
    };
  }
  const amount = params.itemKind === "OMIZA_FINE" ? 60 : 30;
  return {
    ok: true,
    restoreAmount: amount,
    reason: `${params.itemKind === "OMIZA_FINE" ? "정품 오미자" : "일반 오미자"} 사용: 체력 +${amount} 회복 (오늘 ${used + 1}/${MAX_DAILY_OMIZA_USES})`,
  };
}

/** 전법 초기화·탈착 시 동전 100% 반환 */
export function evaluateTacticResetRefund(investedCoins: number): {
  readonly refundCoins: number;
  readonly refundRate: 1;
  readonly badgeLabel: string;
} {
  const refundCoins = Math.max(0, Math.round(investedCoins));
  return {
    refundCoins,
    refundRate: 1,
    badgeLabel: `전법 초기화 동전 100% 반환 (+${refundCoins.toLocaleString()} 동전)`,
  };
}

/**
 * 초보자 무장 레벨 무료 치환 규칙:
 * - 레벨과 경험치는 서로 교환하되, 체력은 두 무장 중 더 낮은 수치 적용 (무한 체력 꼼수 차단)
 */
export function evaluateGeneralLevelSwap(params: {
  readonly generalA: { readonly level: number; readonly exp: number; readonly stamina: number };
  readonly generalB: { readonly level: number; readonly exp: number; readonly stamina: number };
  readonly isNewbiePeriod: boolean;
}): {
  readonly nextA: { readonly level: number; readonly exp: number; readonly stamina: number };
  readonly nextB: { readonly level: number; readonly exp: number; readonly stamina: number };
  readonly goldCost: number;
  readonly note: string;
} {
  const sharedLowerStamina = Math.min(params.generalA.stamina, params.generalB.stamina);
  return {
    nextA: {
      level: params.generalB.level,
      exp: params.generalB.exp,
      stamina: sharedLowerStamina,
    },
    nextB: {
      level: params.generalA.level,
      exp: params.generalA.exp,
      stamina: sharedLowerStamina,
    },
    goldCost: params.isNewbiePeriod ? 0 : 100,
    note: `레벨·경험치 치환 완료 (체력은 두 무장 중 낮은 ${sharedLowerStamina} 적용)`,
  };
}

/** 열세 동맹 보호 계책 [배구일전] (패업 점수 150 미만 시 발동) */
export const BEIGUYIZHAN_HEGEMONY_THRESHOLD = 150;

export interface BeiguyizhanStatus {
  readonly isActive: boolean;
  readonly foodRefundRate: number;
  readonly refundedFood: number;
  readonly recruitSpeedMultiplier: number;
  readonly badgeLabel: string;
}

export function evaluateBeiguyizhanPolicy(params: {
  readonly allianceHegemonyScore: number;
  readonly isInStartingProvince: boolean;
  readonly lostTroops?: number;
  readonly foodPerTroop?: number;
}): BeiguyizhanStatus {
  const active =
    params.allianceHegemonyScore < BEIGUYIZHAN_HEGEMONY_THRESHOLD &&
    params.isInStartingProvince;
  const foodPerTroop = params.foodPerTroop ?? 10;
  const lost = Math.max(0, Math.round(params.lostTroops ?? 0));

  if (!active) {
    return {
      isActive: false,
      foodRefundRate: 0,
      refundedFood: 0,
      recruitSpeedMultiplier: 1.0,
      badgeLabel: "배구일전 비활성 (정상 패업 구간)",
    };
  }

  return {
    isActive: true,
    foodRefundRate: 0.5,
    refundedFood: Math.round(lost * foodPerTroop * 0.5),
    recruitSpeedMultiplier: 2.0,
    badgeLabel: "🔥 배구일전 활성 · 시작주 손실 50% 군량 반환 · 빠른 징병 ×2",
  };
}

/** 일일 횟수 누적 계산 (내성 둔전 최대 20회 · 역도 토벌 최대 6회) */
export const MAX_ACCUMULATED_TUNTIAN_CHARGES = 20;
export const MAX_ACCUMULATED_BANDIT_CHARGES = 6;

export function computeAccumulatedDailyCharges(params: {
  readonly currentUnused: number;
  readonly dailyGrant: number;
  readonly daysElapsed: number;
  readonly maxCap: number;
}): number {
  const next =
    Math.max(0, Math.floor(params.currentUnused)) +
    Math.max(0, Math.floor(params.dailyGrant)) * Math.max(0, Math.floor(params.daysElapsed));
  return Math.min(Math.max(1, Math.floor(params.maxCap)), next);
}

/** 시즌 결산 점수 (개인 80% + 동맹 20%, 동맹 탈퇴 시 개인 80% 보존) */
export function evaluateSeasonSettlementScore(params: {
  readonly personalRawScore: number;
  readonly allianceRawScore: number;
  readonly leftAlliance?: boolean;
}): {
  readonly personalWeighted: number;
  readonly allianceWeighted: number;
  readonly totalScore: number;
} {
  const personalWeighted = Math.round(Math.max(0, params.personalRawScore) * 0.8);
  const allianceWeighted = params.leftAlliance
    ? 0
    : Math.round(Math.max(0, params.allianceRawScore) * 0.2);
  return {
    personalWeighted,
    allianceWeighted,
    totalScore: personalWeighted + allianceWeighted,
  };
}

export interface OfficialRecommendedDeck {
  readonly id: string;
  readonly title: string;
  readonly archetype: string;
  readonly generalNames: readonly [string, string, string];
  readonly recommendedTroop: TroopType;
  readonly summary: string;
}

/** 공식 게임가이드 S1 인기 추천 부대 조합 7선 */
export const OFFICIAL_S1_RECOMMENDED_DECKS: ReadonlyArray<OfficialRecommendedDeck> = [
  {
    id: "s1-zhaoyun-zhuge-yueying",
    title: "촉한 지구력 삼각대",
    archetype: "지구력 · 회복",
    generalNames: ["조운", "제갈량", "황월영"],
    recommendedTroop: "SPEAR",
    summary: "조운의 회피·반격과 황월영의 회복, 제갈량의 책략 폭딜이 맞물린 최상위 만능 조합",
  },
  {
    id: "s1-three-zhangs",
    title: "황건 삼장 제어폭발",
    archetype: "제어 · 폭발",
    generalNames: ["장각", "장보", "장량"],
    recommendedTroop: "ARCHER",
    summary: "황건 인연 시너지로 상태이상(요술·폭풍)과 광역 책략 폭발을 동시에 터뜨리는 덱",
  },
  {
    id: "s1-liubei-zhangfei-xushu",
    title: "도원 제어 속공대",
    archetype: "제어 · 폭발",
    generalNames: ["유비", "장비", "서서"],
    recommendedTroop: "SHIELD",
    summary: "유비의 유지력 위에 장비·서서의 선제 제어와 병기·책략 복합 화력을 얹은 개척·교전 덱",
  },
  {
    id: "s1-liubei-huangzhong-zhangfei",
    title: "촉한 병기 추격대",
    archetype: "추격 · 병기 피해",
    generalNames: ["유비", "황충", "장비"],
    recommendedTroop: "SPEAR",
    summary: "장비의 방어 약화 후 황충의 고계수 병기 폭딜로 적 전열을 빠르게 돌파하는 조합",
  },
  {
    id: "s1-daqiao-huanggai-zhuge",
    title: "화공 피해감소 폭발대",
    archetype: "피해 감소 · 폭발",
    generalNames: ["대교", "황개", "제갈량"],
    recommendedTroop: "ARCHER",
    summary: "대교의 피해 감소·치유와 황개의 화공 점화, 제갈량의 책략 연쇄로 장기전 우위 확보",
  },
  {
    id: "s1-two-qiaos-zhouyu",
    title: "동오 이교 화공대",
    archetype: "제어 · 디버프",
    generalNames: ["대교", "소교", "주유"],
    recommendedTroop: "ARCHER",
    summary: "이교의 약화·디버프 중첩을 주유의 화공 광역기로 일괄 결산하는 동오 대표 조합",
  },
  {
    id: "s1-caocao-zhenji-dianwei",
    title: "위국 반격 철벽대",
    archetype: "반격 · 병기 피해",
    generalNames: ["조조", "견희", "전위"],
    recommendedTroop: "SHIELD",
    summary: "조조·견희의 버프와 보호 아래 전위가 전열 피격을 받아내며 치명 반격을 퍼붓는 철벽 덱",
  },
];

export interface MatchedOfficialDeck {
  readonly deck: OfficialRecommendedDeck;
  readonly matchedPgIds: readonly [string | null, string | null, string | null];
  readonly ownedCount: number;
}

/** 보유 무장 목록을 기준으로 공식 S1 추천 7대 조합 매칭 & 완성도순 정렬 */
export function matchOfficialRecommendedDecks(
  ownedGenerals: ReadonlyArray<PlayerGeneralEntity>
): ReadonlyArray<MatchedOfficialDeck> {
  const byName = new Map<string, PlayerGeneralEntity>();
  for (const pg of ownedGenerals) {
    const key = pg.general.name.trim();
    const existing = byName.get(key);
    if (!existing || pg.level > existing.level) {
      byName.set(key, pg);
    }
  }

  return OFFICIAL_S1_RECOMMENDED_DECKS.map((deck) => {
    const m0 = byName.get(deck.generalNames[0])?.id ?? null;
    const m1 = byName.get(deck.generalNames[1])?.id ?? null;
    const m2 = byName.get(deck.generalNames[2])?.id ?? null;
    const ownedCount = [m0, m1, m2].filter(Boolean).length;
    return {
      deck,
      matchedPgIds: [m0, m1, m2] as const,
      ownedCount,
    };
  }).sort((a, b) => b.ownedCount - a.ownedCount);
}

export interface ServerChronicleEvent {
  readonly id: string;
  readonly kind: "CITY_CAPTURE" | "ACTIVE_BATTLE" | "UNDERDOG_BUFF";
  readonly badge: string;
  readonly title: string;
  readonly detail: string;
  readonly q?: number;
  readonly r?: number;
}

/** 천하지도 [사건 회고] 실시간 타임라인 생성 */
export function buildServerChronicleEvents(params: {
  readonly cities: ReadonlyArray<CityEntity>;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
}): ReadonlyArray<ServerChronicleEvent> {
  const events: ServerChronicleEvent[] = [];
  const allianceById = new Map(params.alliances.map((a) => [a.id, a]));

  const capturedCities = params.cities
    .filter((c) => Boolean(c.ownerAllianceId))
    .sort((a, b) => a.tier - b.tier)
    .slice(0, 6);

  for (const c of capturedCities) {
    const ally = c.ownerAllianceId ? allianceById.get(c.ownerAllianceId) : null;
    events.push({
      id: `city-${c.id}`,
      kind: "CITY_CAPTURE",
      badge: c.tier === 1 ? "황성 점령" : c.tier === 2 ? "주부 함락" : "성지 점령",
      title: `${ally?.name ?? "동맹"} · ${c.name} 점령`,
      detail: `(${c.centerQ}, ${c.centerR}) 거점 장악 및 동맹 버프 활성화`,
      q: c.centerQ,
      r: c.centerR,
    });
  }

  for (const ally of params.alliances) {
    const ownedCities = params.cities.filter((c) => c.ownerAllianceId === ally.id);
    const cityHegemony = ownedCities.reduce(
      (sum, c) => sum + (c.tier === 1 ? 200 : c.tier === 2 ? 100 : 50),
      0
    );
    const score = cityHegemony + Math.max(0, ally.memberCount) * 10;
    if (score < BEIGUYIZHAN_HEGEMONY_THRESHOLD) {
      events.push({
        id: `underdog-${ally.id}`,
        kind: "UNDERDOG_BUFF",
        badge: "배구일전",
        title: `${ally.name} 열세 보호 계책 발동`,
        detail: `패업 ${score}pt (<150) · 시작주 손실 50% 군량 반환 & 징병 ×2`,
      });
    }
  }

  if (params.activeMarches.length > 0) {
    const lead = params.activeMarches[0]!;
    events.push({
      id: `march-${lead.id}`,
      kind: "ACTIVE_BATTLE",
      badge: "전선 교전",
      title: `현재 대륙 활성 행군 ${params.activeMarches.length}건 진행 중`,
      detail: `최전선 목표 (${lead.targetQ}, ${lead.targetR}) 방면 이동 중`,
      q: lead.targetQ,
      r: lead.targetR,
    });
  }

  if (events.length === 0) {
    events.push({
      id: "opening-era",
      kind: "ACTIVE_BATTLE",
      badge: "개척기",
      title: "군웅할거 개막 — 첫 4레벨 성지 쟁탈전 대기 중",
      detail: "출생주 개척 후 공성 대영을 세워 첫 관문·성지를 점령하세요.",
    });
  }

  return events.slice(0, 8);
}
