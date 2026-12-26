/**
 * 《삼국지: 천하결전》 공식 연무대회(3전 2선승) · 공적(전공) 상점 · 전장 날씨 4종 & 지형 4종 보정 엔진
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

import type { TroopType } from "@/domain/value-objects/troop-type";

export type CheongyeolWeatherId = "CLEAR" | "RAIN" | "STORM" | "FOG";
export type CheongyeolTerrainId = "PLAINS" | "MOUNTAIN" | "RIVER" | "FORTRESS";

export interface WeatherSpec {
  readonly id: CheongyeolWeatherId;
  readonly name: string;
  readonly summary: string;
  readonly archerMult: number;
  readonly marchSpeedMult: number;
  readonly ambushBonusPct: number;
}

export interface TerrainSpec {
  readonly id: CheongyeolTerrainId;
  readonly name: string;
  readonly summary: string;
  readonly cavalryMult: number;
  readonly defenderBonusPct: number;
}

export const OFFICIAL_WEATHER_CATALOG: ReadonlyArray<WeatherSpec> = [
  { id: "CLEAR", name: "맑음", summary: "전 병종 정상 전투 · 화공 효과 정상", archerMult: 1.0, marchSpeedMult: 1.0, ambushBonusPct: 0 },
  { id: "RAIN", name: "폭우", summary: "수공/홍수 +15% · 화공 -20% · 행군 속도 -10%", archerMult: 0.95, marchSpeedMult: 0.9, ambushBonusPct: 0 },
  { id: "STORM", name: "폭풍", summary: "궁병 피해 -15% · 원거리 사격 명중 저하", archerMult: 0.85, marchSpeedMult: 0.9, ambushBonusPct: 5 },
  { id: "FOG", name: "안개", summary: "매복·기습 피해 +15% · 적 부대 정찰 제한", archerMult: 0.92, marchSpeedMult: 0.95, ambushBonusPct: 15 },
];

export const OFFICIAL_TERRAIN_CATALOG: ReadonlyArray<TerrainSpec> = [
  { id: "PLAINS", name: "평지", summary: "기병 돌격 피해 +8% · 기동전 유리", cavalryMult: 1.08, defenderBonusPct: 0 },
  { id: "MOUNTAIN", name: "산악", summary: "수비군 방어 +12% · 기병 돌격 -10%", cavalryMult: 0.9, defenderBonusPct: 12 },
  { id: "RIVER", name: "수상 · 강변", summary: "화공·수공 연계 +10% · 도강 수비 +8%", cavalryMult: 0.92, defenderBonusPct: 8 },
  { id: "FORTRESS", name: "관문 · 성지", summary: "수비군 피해감소 +15% · 공성전 전용", cavalryMult: 0.95, defenderBonusPct: 15 },
];

export function evaluateWeatherAndTerrainModifiers(params: {
  readonly weather: CheongyeolWeatherId;
  readonly terrain: CheongyeolTerrainId;
  readonly attackerTroop: TroopType;
}): {
  readonly attackerMult: number;
  readonly defenderMult: number;
  readonly badgeLabel: string;
} {
  const w = OFFICIAL_WEATHER_CATALOG.find((x) => x.id === params.weather) ?? OFFICIAL_WEATHER_CATALOG[0]!;
  const t = OFFICIAL_TERRAIN_CATALOG.find((x) => x.id === params.terrain) ?? OFFICIAL_TERRAIN_CATALOG[0]!;

  let attackerMult = 1.0;
  if (params.attackerTroop === "ARCHER") attackerMult *= w.archerMult;
  if (params.attackerTroop === "CAVALRY") attackerMult *= t.cavalryMult;
  if (w.ambushBonusPct > 0) attackerMult *= 1 + w.ambushBonusPct / 100;

  const defenderMult = 1 + t.defenderBonusPct / 100;
  const badgeLabel = `${w.name}·${t.name} (공격 ×${attackerMult.toFixed(2)} / 수비 ×${defenderMult.toFixed(2)})`;
  return {
    attackerMult: Number(attackerMult.toFixed(3)),
    defenderMult: Number(defenderMult.toFixed(3)),
    badgeLabel,
  };
}

/** 공식 공적(전공) 상점 카탈로그 */
export interface MeritShopItemSpec {
  readonly id: string;
  readonly name: string;
  readonly meritCost: number;
  readonly weeklyLimit: number;
  readonly description: string;
}

export const OFFICIAL_MERIT_SHOP_ITEMS: ReadonlyArray<MeritShopItemSpec> = [
  { id: "MERIT_BINGFA_FRAG", name: "병법 잔편 ×2", meritCost: 300, weeklyLimit: 10, description: "병법 연구 · 4권 리롤 재료" },
  { id: "MERIT_BINGFA_BOOK", name: "병법 비본 ×1", meritCost: 1200, weeklyLimit: 3, description: "고급 병법 천장 · 전용 병법 확보" },
  { id: "MERIT_IRON_SAND", name: "철영사 ×3", meritCost: 600, weeklyLimit: 5, description: "대장간 전설/절세 장비 제련 재료" },
  { id: "MERIT_POLISH_STONE", name: "연마석 ×2", meritCost: 800, weeklyLimit: 5, description: "장비 특기·이펙트 연마 교체 재료" },
  { id: "MERIT_HORSE_TOKEN", name: "상마령 ×1", meritCost: 1000, weeklyLimit: 4, description: "말 시장 상마사(1~10급) 명마 감정" },
  { id: "MERIT_COPPER_20K", name: "동전 20,000", meritCost: 400, weeklyLimit: 10, description: "병법 3슬롯 개방 및 전법 연구 자금" },
  { id: "MERIT_STONE_50K", name: "석재 50,000", meritCost: 250, weeklyLimit: 8, description: "군왕전·대장간 핵심 업그레이드 자원" },
  { id: "MERIT_FOOD_50K", name: "식량 50,000", meritCost: 250, weeklyLimit: 8, description: "연전 징병 및 주력 부대 유지 군량" },
];

export function purchaseMeritShopItem(params: {
  readonly itemId: string;
  readonly currentMerit: number;
  readonly purchasedSoFar: number;
}):
  | { readonly ok: true; readonly meritLeft: number; readonly nextPurchased: number; readonly item: MeritShopItemSpec }
  | { readonly ok: false; readonly reason: string } {
  const item = OFFICIAL_MERIT_SHOP_ITEMS.find((i) => i.id === params.itemId);
  if (!item) return { ok: false, reason: "존재하지 않는 공적 상점 품목입니다." };
  if (params.purchasedSoFar >= item.weeklyLimit) {
    return { ok: false, reason: `주간 구매 한도(${item.weeklyLimit}회)를 모두 사용했습니다.` };
  }
  if (params.currentMerit < item.meritCost) {
    return { ok: false, reason: `전공이 부족합니다 (필요 ${item.meritCost} / 보유 ${params.currentMerit}).` };
  }
  return {
    ok: true,
    meritLeft: params.currentMerit - item.meritCost,
    nextPurchased: params.purchasedSoFar + 1,
    item,
  };
}

/** 연무대회 (3전 2선승 덱 대전) */
export interface YanwuDeckInput {
  readonly name: string;
  readonly power: number;
  readonly troop: TroopType;
}

export interface YanwuBo3Result {
  readonly wonMatch: boolean;
  readonly playerWins: number;
  readonly enemyWins: number;
  readonly rounds: ReadonlyArray<{
    readonly round: number;
    readonly playerDeck: string;
    readonly enemyDeck: string;
    readonly winner: "PLAYER" | "ENEMY";
    readonly note: string;
  }>;
  readonly rewardMerit: number;
  readonly rewardGold: number;
  readonly matchScorePoints: number;
  readonly rankTier: string;
}

/**
 * #1032 연무대회 공식 3부대 승패 점수제:
 * 3:0 → 10점 / 2:1 → 9점 / 1:2 → 1점 / 0:3 → 0점
 */
export function getYanwuMatchScorePoints(playerWins: number, enemyWins: number): number {
  if (playerWins >= 3) return 10;
  if (playerWins === 2 && enemyWins === 1) return 9;
  if (playerWins === 1 && enemyWins === 2) return 1;
  return 0;
}

export type YanwuBrocadeId = "REROLL_GENERAL" | "REROLL_TACTICS" | "HERO_TACTIC_SLOT";

export interface YanwuBrocadeOption {
  readonly id: YanwuBrocadeId;
  readonly name: string;
  readonly powerBonusPct: number;
  readonly summary: string;
}

/** #1032 연무대회 7라운드 금낭 선택 3종 */
export const YANWU_BROCADE_OPTIONS: ReadonlyArray<YanwuBrocadeOption> = [
  {
    id: "REROLL_GENERAL",
    name: "금낭 ① 무장 재추첨",
    powerBonusPct: 3,
    summary: "비지원 무장 1명 병기/책략/보조 지정 재추첨 (조합 완성도 +3%)",
  },
  {
    id: "REROLL_TACTICS",
    name: "금낭 ② 전법 재추첨",
    powerBonusPct: 4,
    summary: "비지원 전법 2개 병기/책략/추격 지정 재추첨 (전법 시너지 +4%)",
  },
  {
    id: "HERO_TACTIC_SLOT",
    name: "금낭 ③ 영웅 전법 지원",
    powerBonusPct: 5,
    summary: "내 창고 영웅 전법 지원 슬롯 +1 추가 (최고 레벨 자동 보정 · +5%)",
  },
];

/** #1032 전지역 토너먼트 예측 주화 규칙 (기본 6,000개 · 적중 ×1.5 / 실패 ×0.7) */
export const YANWU_INITIAL_PREDICTION_COINS = 6000;

export function resolveYanwuPrediction(params: {
  readonly currentCoins: number;
  readonly stake: number;
  readonly didWin: boolean;
}): {
  readonly nextCoins: number;
  readonly delta: number;
  readonly returnedCoins: number;
  readonly multiplier: number;
} {
  const safeCurrent = Math.max(0, Math.floor(params.currentCoins));
  const safeStake = Math.max(0, Math.min(safeCurrent, Math.floor(params.stake)));
  const multiplier = params.didWin ? 1.5 : 0.7;
  const returnedCoins = Math.round(safeStake * multiplier);
  const delta = returnedCoins - safeStake;
  return {
    nextCoins: Math.max(0, safeCurrent - safeStake + returnedCoins),
    delta,
    returnedCoins,
    multiplier,
  };
}

const TROOP_ADVANTAGE: Readonly<Record<TroopType, TroopType | null>> = {
  CAVALRY: "SHIELD",
  SHIELD: "ARCHER",
  ARCHER: "SPEAR",
  SPEAR: "CAVALRY",
  SIEGE: null,
};

export function simulateYanwuBo3Match(params: {
  readonly playerDecks: readonly [YanwuDeckInput, YanwuDeckInput, YanwuDeckInput];
  readonly enemyDecks: readonly [YanwuDeckInput, YanwuDeckInput, YanwuDeckInput];
  readonly currentRankPoints: number;
  readonly brocadeId?: YanwuBrocadeId;
}): YanwuBo3Result {
  const brocadeBonus =
    (YANWU_BROCADE_OPTIONS.find((b) => b.id === params.brocadeId)?.powerBonusPct ?? 0) / 100;
  let playerWins = 0;
  let enemyWins = 0;
  const rounds: Array<{
    readonly round: number;
    readonly playerDeck: string;
    readonly enemyDeck: string;
    readonly winner: "PLAYER" | "ENEMY";
    readonly note: string;
  }> = [];

  for (let i = 0; i < 3; i += 1) {
    const p = params.playerDecks[i]!;
    const e = params.enemyDecks[i]!;
    const pAdv = TROOP_ADVANTAGE[p.troop] === e.troop ? 1.15 : TROOP_ADVANTAGE[e.troop] === p.troop ? 0.85 : 1.0;
    const pEff = Math.round(p.power * pAdv * (1 + brocadeBonus));
    const winner: "PLAYER" | "ENEMY" = pEff >= e.power ? "PLAYER" : "ENEMY";
    if (winner === "PLAYER") playerWins += 1;
    else enemyWins += 1;
    rounds.push({
      round: i + 1,
      playerDeck: p.name,
      enemyDeck: e.name,
      winner,
      note: pAdv > 1 ? "상성 우세 (+15%)" : pAdv < 1 ? "상성 열세 (-15%)" : "동일 상성",
    });
  }

  const wonMatch = playerWins >= 2;
  const matchScorePoints = getYanwuMatchScorePoints(playerWins, enemyWins);
  const nextPoints = params.currentRankPoints + (wonMatch ? 40 : 10);
  const rankTier =
    nextPoints >= 2000
      ? "천하제일"
      : nextPoints >= 1600
        ? "패왕"
        : nextPoints >= 1300
          ? "황금"
          : nextPoints >= 1100
            ? "백은"
            : "동관";

  return {
    wonMatch,
    playerWins,
    enemyWins,
    rounds,
    rewardMerit: wonMatch ? 450 : 150,
    rewardGold: wonMatch ? 120 : 40,
    matchScorePoints,
    rankTier,
  };
}
