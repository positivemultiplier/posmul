import type {
  AiTier,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
} from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";
import type { TroopType } from "../value-objects/troop-type";

export interface AmbientAiGarrisonUnit {
  readonly id: string;
  readonly factionName: string;
  readonly aiTier: AiTier;
  readonly commanderName: string;
  readonly troopType: TroopType;
  readonly q: number;
  readonly r: number;
  readonly troopsCount: number;
  readonly stackCount: number;
}

export interface AmbientAiClashSpot {
  readonly id: string;
  readonly q: number;
  readonly r: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly damageText: string;
  readonly streakText: string;
}

export interface AmbientAiBattlefieldSnapshot {
  readonly totalActiveAiUnits: number;
  readonly garrisons: ReadonlyArray<AmbientAiGarrisonUnit>;
  readonly marches: ReadonlyArray<MarchEntity>;
  readonly marchTroopById: ReadonlyMap<string, TroopType>;
  readonly clashes: ReadonlyArray<AmbientAiClashSpot>;
}

const AI_ROSTER: ReadonlyArray<{
  readonly commander: string;
  readonly troop: TroopType;
  readonly faction: string;
  readonly tier: AiTier;
}> = [
  { commander: "장각", troop: "SPEAR", faction: "황건적", tier: "L1_EMPIRE" },
  { commander: "장료", troop: "CAVALRY", faction: "서량 철기", tier: "L1_EMPIRE" },
  { commander: "화웅", troop: "CAVALRY", faction: "동탁군", tier: "L1_EMPIRE" },
  { commander: "황충", troop: "ARCHER", faction: "형주 수비대", tier: "L2_WARLORD" },
  { commander: "태사자", troop: "ARCHER", faction: "강동 군벌", tier: "L2_WARLORD" },
  { commander: "하후돈", troop: "CAVALRY", faction: "조조 선봉", tier: "L1_EMPIRE" },
  { commander: "허저", troop: "SHIELD", faction: "호위 철벽", tier: "L1_EMPIRE" },
  { commander: "안량", troop: "CAVALRY", faction: "하북 원소군", tier: "L2_WARLORD" },
  { commander: "문추", troop: "SPEAR", faction: "하북 기병", tier: "L2_WARLORD" },
  { commander: "감녕", troop: "ARCHER", faction: "금범 수군", tier: "L2_WARLORD" },
];

/**
 * 플레이어 주변 반경 12타일 내 활성 AI 부대 18~24개(기본 20개)를 상시 유지하는 결정론적 전장 생성기
 * - 주둔 군단(단일 + 군단 ×2~×3) + 실시간 이동 행군/패배 귀환 + AI 교전 불꽃을 함께 생성
 * - 운영 DB에 쓰지 않고 1인/다인·프리뷰 모두 전장이 비지 않도록 유지
 */
export function buildAmbientAiBattlefield(params: {
  readonly seasonId: string;
  readonly centerQ: number;
  readonly centerR: number;
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "terrain" | "cityId" | "ownerPlayerId">>;
  readonly players: ReadonlyArray<Pick<PlayerEntity, "id" | "nickname" | "factionType" | "aiTier">>;
  readonly nowMs: number;
  readonly radius?: number;
  readonly targetUnitCount?: number;
}): AmbientAiBattlefieldSnapshot {
  const radius = Math.max(8, Math.min(14, params.radius ?? 12));
  const targetUnits = Math.max(18, Math.min(24, params.targetUnitCount ?? 20));
  const center = new HexCoord(params.centerQ, params.centerR);

  const aiPlayers = params.players.filter((p) => p.factionType === "AI");

  // 반경 4~12타일 내 안전한 육지 타일 후보 수집 (플레이어 본성 2×2와 겹침 차단)
  const landTiles = params.tiles.filter((t) => {
    if (t.cityId || t.terrain === "MOUNTAIN" || t.terrain === "RIVER") return false;
    const dist = center.distanceTo(new HexCoord(t.q, t.r));
    return dist >= 4 && dist <= radius;
  });

  if (landTiles.length < 6) {
    return {
      totalActiveAiUnits: 0,
      garrisons: [],
      marches: [],
      marchTroopById: new Map(),
      clashes: [],
    };
  }

  // 균일한 방위 분산을 위해 결정론적 해시 정렬
  const ranked = [...landTiles].sort((a, b) => {
    const ha = Math.abs((a.q * 73 + a.r * 137 + 19) % 997);
    const hb = Math.abs((b.q * 73 + b.r * 137 + 19) % 997);
    return ha - hb;
  });

  const garrisons: AmbientAiGarrisonUnit[] = [];
  const marches: MarchEntity[] = [];
  const marchTroopById = new Map<string, TroopType>();
  const clashes: AmbientAiClashSpot[] = [];

  // 1. 이동(행군·귀환) AI 부대 6개 생성 (22초 주기 왕복 이동 + 1개 패배 귀환 산개 연출)
  const marchCount = 6;
  const cycleMs = 22000;
  for (let m = 0; m < marchCount; m++) {
    const tA = ranked[(m * 3) % ranked.length]!;
    const tB = ranked[(m * 3 + 5) % ranked.length]!;
    if (tA.q === tB.q && tA.r === tB.r) continue;
    const roster = AI_ROSTER[m % AI_ROSTER.length]!;
    const aiOwner = aiPlayers[m % Math.max(1, aiPlayers.length)];

    const phaseOffset = m * 3400;
    const localMs = (params.nowMs + phaseOffset) % cycleMs;
    const isReturnLeg = localMs >= cycleMs * 0.52;
    const legDuration = Math.round(cycleMs * 0.48);
    const legStartMs = params.nowMs - (isReturnLeg ? localMs - cycleMs * 0.52 : localMs);
    const legEndMs = legStartMs + legDuration;
    const squadId = `ambient-ai-squad-${m + 1}`;
    const isDefeatReturn = isReturnLeg && m % 3 === 1;

    marches.push({
      id: `ambient-ai-march-${m + 1}`,
      seasonId: params.seasonId,
      playerId: aiOwner?.id ?? `ambient-ai-p-${m % 4}`,
      squadId,
      actionType: isReturnLeg ? "RETURN" : "OCCUPY",
      originQ: isReturnLeg ? tB.q : tA.q,
      originR: isReturnLeg ? tB.r : tA.r,
      targetQ: isReturnLeg ? tA.q : tB.q,
      targetR: isReturnLeg ? tA.r : tB.r,
      departedAt: new Date(legStartMs).toISOString(),
      battleEndsAt: new Date(legStartMs).toISOString(),
      arrivesAt: new Date(legEndMs).toISOString(),
      status: "MARCHING",
      battleOutcome: isDefeatReturn ? "DEFEAT" : null,
      commanderName: roster.commander,
      commanderPortraitUrl: null,
      commanderRarity: 5,
    });
    marchTroopById.set(squadId, roster.troop);
  }

  // 2. 주둔 AI 군단 배치 (나머지 14부대를 8~10개 거점에 단일 + 군단 ×2/×3로 분배 -> 총 20개 활성 AI 부대 유지!)
  let remainingUnits = Math.max(12, targetUnits - marches.length);
  let cursor = marchCount * 3 + 2;
  let garrisonIdx = 0;

  while (remainingUnits > 0 && garrisonIdx < 12) {
    const tile = ranked[cursor % ranked.length]!;
    cursor += 2;
    const stackCount =
      remainingUnits >= 3 && garrisonIdx % 3 === 0
        ? 3
        : remainingUnits >= 2 && garrisonIdx % 2 === 1
          ? 2
          : 1;
    const roster = AI_ROSTER[(garrisonIdx + 2) % AI_ROSTER.length]!;
    const aiOwner = aiPlayers[garrisonIdx % Math.max(1, aiPlayers.length)];

    garrisons.push({
      id: `ambient-ai-garrison-${garrisonIdx + 1}`,
      factionName: aiOwner?.nickname ?? roster.faction,
      aiTier: aiOwner?.aiTier ?? roster.tier,
      commanderName: roster.commander,
      troopType: roster.troop,
      q: tile.q,
      r: tile.r,
      troopsCount: 2400 * stackCount + ((garrisonIdx * 370) % 900),
      stackCount,
    });

    remainingUnits -= stackCount;
    garrisonIdx += 1;
  }

  // 3. 실시간 AI 교전 불꽃 2곳 (주둔 거점 0, 1에서 5초 주기로 교전 연출)
  const clashCycleMs = 5200;
  const clashWindowStart = Math.floor(params.nowMs / clashCycleMs) * clashCycleMs;
  for (let c = 0; c < Math.min(2, garrisons.length); c++) {
    const g = garrisons[c]!;
    clashes.push({
      id: `ambient-ai-clash-${c}-${clashWindowStart}`,
      q: g.q,
      r: g.r,
      startMs: clashWindowStart + c * 900,
      endMs: clashWindowStart + c * 900 + 3600,
      damageText: `-${(1250 + c * 380).toLocaleString()}`,
      streakText: "AI 교전 중!",
    });
  }

  const totalGarrisonUnits = garrisons.reduce((sum, g) => sum + g.stackCount, 0);
  return {
    totalActiveAiUnits: totalGarrisonUnits + marches.length,
    garrisons,
    marches,
    marchTroopById,
    clashes,
  };
}
