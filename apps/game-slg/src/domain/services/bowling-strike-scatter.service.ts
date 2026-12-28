import type { HexTileEntity } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";
import type {
  DefeatBrandSkinId,
  ForwardCampSkinId,
  KillStreakSkinId,
} from "./siege-convoy-and-limit.service";

/** 전장 사방에 깔려 있는 개인 전방 지휘 막사 (막사 0 ~ 막사 8) */
export interface ForwardCampNode {
  readonly id: string;
  readonly index: number;
  readonly label: string; // 예: "막사 0" ~ "막사 8"
  readonly ownerNickname: string;
  readonly factionTag: string;
  readonly q: number;
  readonly r: number;
  readonly skinId: ForwardCampSkinId;
  readonly side: "ENEMY" | "FRIENDLY";
}

/** 볼링 스트라이크(밀집 타일)에 모여 있는 적 부대 유형 */
export type BowlingPinRole = "ROAD_ENGINEER" | "SIEGE_CONVOY" | "CHOKE_GARRISON" | "ESCORT_GUARD";

export interface BowlingPinUnit {
  readonly id: string;
  readonly ownerNickname: string;
  readonly commanderName: string;
  readonly commanderCode: string;
  readonly role: BowlingPinRole;
  readonly troops: number;
  readonly homeCampId: string;
  readonly homeCampQ: number;
  readonly homeCampR: number;
  readonly homeCampLabel: string;
}

/** 0.55초 간격 연쇄 격파 + 360도 막사 산개 귀환 1타격 프레임 */
export interface BowlingStrikeStep {
  readonly stepIndex: number; // 1, 2, 3, ... 18
  readonly triggerOffsetMs: number; // 0.55초 간격 따다다닥!
  readonly victim: BowlingPinUnit;
  readonly streakCount: number;
  readonly streakTier: "NORMAL" | "TRIPLE" | "PENTA" | "MUSOU_TEN";
  readonly streakTitle: string;
  readonly scatterDurationMs: number;
  readonly scatterAngleRad: number;
  readonly defeatBrand: DefeatBrandSkinId;
  readonly audioPitchMultiplier: number; // 볼링 핀 쓰러지듯 계단식 피치 상승!
}

export interface BowlingStrikeScenario {
  readonly id: string;
  readonly battleQ: number;
  readonly battleR: number;
  readonly battleSiteLabel: string; // 예: "공성 도로 건설 현장 (공병 밀집)" / "보강 충차 운송대" / "낙양 부두 병목"
  readonly siteKind: "ROAD_CONSTRUCTION" | "SIEGE_CONVOY" | "PIER_CHOKE";
  readonly attackerOriginQ: number;
  readonly attackerOriginR: number;
  readonly attackerName: string;
  readonly attackerPortraitUrl: string | null;
  readonly killStreakSkin: KillStreakSkinId;
  readonly defeatBrandSkin: DefeatBrandSkinId;
  readonly tauntMessage: string;
  readonly camps: ReadonlyArray<ForwardCampNode>;
  readonly steps: ReadonlyArray<BowlingStrikeStep>;
  readonly totalEnemyKilledTroops: number;
  readonly totalPinsCleared: number;
}

const PIN_ROSTER: ReadonlyArray<{
  readonly nickname: string;
  readonly commanderName: string;
  readonly commanderCode: string;
}> = [
  { nickname: "공병대장철수", commanderName: "하후돈", commanderCode: "XIAHOU_DUN" },
  { nickname: "도로장인영희", commanderName: "장료", commanderCode: "ZHANG_LIAO" },
  { nickname: "충차밀기장인", commanderName: "허저", commanderCode: "XU_CHU" },
  { nickname: "무과금돌격대", commanderName: "조인", commanderCode: "CAO_REN" },
  { nickname: "사예운송기사", commanderName: "주유", commanderCode: "ZHOU_YU" },
  { nickname: "벽력차포수", commanderName: "육손", commanderCode: "LU_XUN" },
  { nickname: "부두수비대장", commanderName: "황개", commanderCode: "HUANG_GAI" },
  { nickname: "야간기습조", commanderName: "전위", commanderCode: "DIAN_WEI" },
  { nickname: "막사건설러", commanderName: "곽가", commanderCode: "GUO_JIA" },
  { nickname: "철벽방패원툴", commanderName: "조조", commanderCode: "CAO_CAO" },
  { nickname: "낙양보급선", commanderName: "사마의", commanderCode: "SIMA_YI" },
  { nickname: "호위기사단", commanderName: "여포", commanderCode: "LU_BU" },
  { nickname: "강동도하대", commanderName: "손견", commanderCode: "SUN_JIAN" },
  { nickname: "관중척후병", commanderName: "태사자", commanderCode: "TAISHI_CI" },
  { nickname: "황하수군대", commanderName: "감녕", commanderCode: "GAN_NING" },
  { nickname: "천하운송조합", commanderName: "진궁", commanderCode: "CHEN_GONG" },
  { nickname: "돌격공병3조", commanderName: "마초", commanderCode: "MA_CHAO" },
  { nickname: "최후호위대", commanderName: "황충", commanderCode: "HUANG_ZHONG" },
];

/**
 * 격전 타일 주변 360도 9개 방위(반경 3~5칸)에 적 개인 전방 지휘 막사(막사 0 ~ 막사 8) 배치 생성
 * - tiles가 주어지면 강물(RIVER)·산맥(MOUNTAIN)·성채(CITY) 타일을 자동 회피해 육지 위에만 정확히 배치!
 */
export function generateSurroundingForwardCamps(params: {
  readonly centerQ: number;
  readonly centerR: number;
  readonly count?: number;
  readonly mapSize?: number;
  readonly tiles?: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "terrain" | "cityId">>;
}): ReadonlyArray<ForwardCampNode> {
  const count = Math.max(5, Math.min(9, params.count ?? 9));
  const mapSize = params.mapSize ?? 120;
  const centerPx = new HexCoord(params.centerQ, params.centerR).toPixel(44);
  const usedKeys = new Set<string>([`${params.centerQ},${params.centerR}`]);
  const tileMap = params.tiles
    ? new Map(params.tiles.map((t) => [`${t.q},${t.r}`, t]))
    : null;
  const camps: ForwardCampNode[] = [];

  const isValidLand = (q: number, r: number): boolean => {
    if (q < 2 || q > mapSize - 2 || r < 2 || r > mapSize - 2) return false;
    const key = `${q},${r}`;
    if (usedKeys.has(key)) return false;
    if (!tileMap) return true;
    const t = tileMap.get(key);
    if (!t) return false;
    return t.terrain !== "RIVER" && t.terrain !== "MOUNTAIN" && t.terrain !== "CITY" && !t.cityId;
  };

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
    const radiusHex = i % 2 === 0 ? 4.0 : 3.1;
    const px = centerPx.x + Math.cos(angle) * radiusHex * 44 * 1.65;
    const py = centerPx.y + Math.sin(angle) * radiusHex * 44 * 1.65;
    const snapped = HexCoord.fromPixel(px, py, 44);
    let cq = Math.max(2, Math.min(mapSize - 2, snapped.q));
    let cr = Math.max(2, Math.min(mapSize - 2, snapped.r));

    if (!isValidLand(cq, cr)) {
      const alt = new HexCoord(cq, cr)
        .neighbors()
        .find((n) => isValidLand(n.q, n.r));
      if (!alt) continue;
      cq = alt.q;
      cr = alt.r;
    }

    const key = `${cq},${cr}`;
    usedKeys.add(key);

    const roster = PIN_ROSTER[i % PIN_ROSTER.length]!;
    camps.push({
      id: `fwd-camp-${cq}-${cr}-${i}`,
      index: i,
      label: `막사 ${i}`,
      ownerNickname: roster.nickname,
      factionTag: "[적]",
      q: cq,
      r: cr,
      skinId: "DEFAULT_CAMP",
      side: "ENEMY",
    });
  }

  return camps;
}

/** 실제 강물(RIVER) 타일 중 육지와 인접한 최적의 1타일 병목 [부두] 좌표 탐색 */
export function findBestPierRiverTile(params: {
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "terrain" | "cityId">>;
  readonly anchorQ: number;
  readonly anchorR: number;
}): { readonly q: number; readonly r: number; readonly adjacentRiverTiles: ReadonlyArray<{ readonly q: number; readonly r: number }> } | null {
  const tileMap = new Map(params.tiles.map((t) => [`${t.q},${t.r}`, t]));
  const anchor = new HexCoord(params.anchorQ, params.anchorR);
  const riverCandidates = params.tiles
    .filter((t) => t.terrain === "RIVER" && t.q >= 4 && t.q <= 36 && t.r >= 4 && t.r <= 36)
    .map((t) => {
      const c = new HexCoord(t.q, t.r);
      const landNeighbors = c.neighbors().filter((n) => {
        const nt = tileMap.get(n.key());
        return nt && nt.terrain !== "RIVER" && nt.terrain !== "MOUNTAIN" && nt.terrain !== "CITY";
      });
      return { tile: t, dist: anchor.distanceTo(c), landCount: landNeighbors.length };
    })
    .filter((x) => x.landCount >= 2)
    .sort((a, b) => a.dist - b.dist || b.landCount - a.landCount);

  const picked = riverCandidates[0]?.tile;
  if (!picked) return null;
  const adjacentRiverTiles = new HexCoord(picked.q, picked.r)
    .neighbors()
    .filter((n) => tileMap.get(n.key())?.terrain === "RIVER")
    .map((n) => ({ q: n.q, r: n.r }));
  return { q: picked.q, r: picked.r, adjacentRiverTiles };
}

export function resolveBowlingStreakTier(
  streak: number
): {
  readonly tier: BowlingStrikeStep["streakTier"];
  readonly title: string;
} {
  if (streak >= 10) return { tier: "MUSOU_TEN", title: `천하무쌍 ${streak}연참!` };
  if (streak >= 5) return { tier: "PENTA", title: `${streak}연참 대폭발!` };
  if (streak >= 3) return { tier: "TRIPLE", title: `${streak}연참` };
  return { tier: "NORMAL", title: `${streak}연승` };
}

/**
 * 2.3 [볼링 스트라이크 산개 귀환] 0.55초 연쇄 격파 + 360도 막사 산개 타임라인 생성기
 * - 12~18개 밀집 부대(공병·운송대·수비군)가 0.55초 간격으로 *따다다닥!* 터지며
 *   사방에 깔린 각자의 전방 막사(막사 0~8)로 부채꼴처럼 쫙 흩어져 귀환!
 */
export function buildBowlingStrikeScenario(params: {
  readonly battleQ: number;
  readonly battleR: number;
  readonly siteKind: BowlingStrikeScenario["siteKind"];
  readonly attackerOriginQ: number;
  readonly attackerOriginR: number;
  readonly attackerName: string;
  readonly attackerPortraitUrl: string | null;
  readonly pinCount?: number;
  readonly killStreakSkin?: KillStreakSkinId;
  readonly defeatBrandSkin?: DefeatBrandSkinId;
  readonly tauntMessage?: string;
  readonly tiles?: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "terrain" | "cityId">>;
}): BowlingStrikeScenario {
  const pinCount = Math.max(5, Math.min(18, params.pinCount ?? 12));
  const killStreakSkin = params.killStreakSkin ?? "DEFAULT_FLAME";
  const defeatBrandSkin = params.defeatBrandSkin ?? "FLAME_BRAND";
  const camps = generateSurroundingForwardCamps({
    centerQ: params.battleQ,
    centerR: params.battleR,
    count: 9,
    tiles: params.tiles,
  });

  const siteLabelMap: Record<BowlingStrikeScenario["siteKind"], string> = {
    ROAD_CONSTRUCTION: `공성 도로 건설 현장 (공병 ×${pinCount})`,
    SIEGE_CONVOY: `보강 충차 운송 행렬 (운송대 ×${pinCount})`,
    PIER_CHOKE: `낙양 부두 병목 교두보 (수비군 ×${pinCount})`,
  };

  const defaultRole: BowlingPinRole =
    params.siteKind === "ROAD_CONSTRUCTION"
      ? "ROAD_ENGINEER"
      : params.siteKind === "SIEGE_CONVOY"
        ? "SIEGE_CONVOY"
        : "CHOKE_GARRISON";

  const battlePx = new HexCoord(params.battleQ, params.battleR).toPixel(44);
  const steps: BowlingStrikeStep[] = [];
  let totalKilled = 0;

  for (let i = 0; i < pinCount; i++) {
    const camp = camps[i % Math.max(1, camps.length)] ?? {
      id: "fallback-camp",
      index: 0,
      label: "막사 0",
      ownerNickname: "적군",
      factionTag: "[적]",
      q: Math.min(38, params.battleQ + 3),
      r: Math.min(38, params.battleR + 2),
      skinId: "DEFAULT_CAMP" as const,
      side: "ENEMY" as const,
    };
    const roster = PIN_ROSTER[i % PIN_ROSTER.length]!;
    const troops = i === 0 ? 1800 : 850 + ((i * 197) % 650);
    totalKilled += troops;

    const campPx = new HexCoord(camp.q, camp.r).toPixel(44);
    const scatterAngleRad = Math.atan2(campPx.y - battlePx.y, campPx.x - battlePx.x);
    const streak = i + 1;
    const { tier, title } = resolveBowlingStreakTier(streak);

    // 격파 간격 0.5~0.8초 연쇄 연출 (초반 0.68초 → 3연참 이후 0.56초 리듬)
    const triggerOffsetMs = i === 0 ? 750 : 750 + Math.round(i * (i >= 3 ? 560 : 680));

    steps.push({
      stepIndex: streak,
      triggerOffsetMs,
      victim: {
        id: `pin-${params.battleQ}-${params.battleR}-${streak}`,
        ownerNickname: roster.nickname,
        commanderName: roster.commanderName,
        commanderCode: roster.commanderCode,
        role: i < 2 ? "ESCORT_GUARD" : defaultRole,
        troops,
        homeCampId: camp.id,
        homeCampQ: camp.q,
        homeCampR: camp.r,
        homeCampLabel: camp.label,
      },
      streakCount: streak,
      streakTier: tier,
      streakTitle: title,
      scatterDurationMs: 1750 + (i % 3) * 280,
      scatterAngleRad,
      defeatBrand: defeatBrandSkin,
      audioPitchMultiplier: Number(Math.min(1.85, 0.92 + streak * 0.08).toFixed(2)),
    });
  }

  return {
    id: `bowling-${params.battleQ}-${params.battleR}-${Date.now()}`,
    battleQ: params.battleQ,
    battleR: params.battleR,
    battleSiteLabel: siteLabelMap[params.siteKind],
    siteKind: params.siteKind,
    attackerOriginQ: params.attackerOriginQ,
    attackerOriginR: params.attackerOriginR,
    attackerName: params.attackerName,
    attackerPortraitUrl: params.attackerPortraitUrl,
    killStreakSkin,
    defeatBrandSkin,
    tauntMessage: params.tauntMessage ?? "전부 막사로 돌려보내주마!",
    camps,
    steps,
    totalEnemyKilledTroops: totalKilled,
    totalPinsCleared: pinCount,
  };
}
