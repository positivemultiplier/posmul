import type {
  AiTier,
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
} from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";
import type { TroopType } from "../value-objects/troop-type";
import { PLAYER_LOOP_NUMBERS } from "./player-loop-config";

/** AI 전장 4대 역할 구분 (수비 · 순찰 · 공병/운송 · 라이벌) */
export type AiBattlefieldRole = "DEFENSE" | "PATROL" | "ENGINEER_CONVOY" | "RIVAL";

export interface AiRoleVisualMeta {
  readonly role: AiBattlefieldRole;
  readonly icon: string;
  readonly label: string;
  readonly badgeColor: string;
}

export const AI_ROLE_VISUALS: Readonly<Record<AiBattlefieldRole, AiRoleVisualMeta>> = {
  DEFENSE: { role: "DEFENSE", icon: "🛡️", label: "수비", badgeColor: "#60A5FA" },
  PATROL: { role: "PATROL", icon: "👁", label: "순찰", badgeColor: "#34D399" },
  ENGINEER_CONVOY: { role: "ENGINEER_CONVOY", icon: "🔧", label: "공병·운송", badgeColor: "#FBBF24" },
  RIVAL: { role: "RIVAL", icon: "⚔", label: "라이벌", badgeColor: "#F472B6" },
};

/**
 * 낙양 중앙 과밀 완화 및 화면 이름표 겹침 방지 최소 간격 정책 (타일 단위, 사각 맨해튼 거리)
 * - MIN_AI_GARRISON_SPACING: AI 주둔 거점 간 최소 3타일 이격
 * - LUOYANG_EXCLUSION_RADIUS: 낙양(황성 5×5) 중심으로부터 반경 5타일 이내 AI 주둔·스폰 금지
 * - CITY_EXCLUSION_RADIUS: 일반 주성/주부(3×3) 중심으로부터 반경 3타일 이내 AI 주둔 금지
 * - PLAYER_HOME_MIN_RADIUS: 플레이어 본성(2×2) 중심으로부터 반경 4타일 이내 AI 스폰 금지
 * - MARCH_ANCHOR_MIN_SPACING: AI 이동 출발/도착지 간 최소 2타일 이격
 */
export const AI_BATTLEFIELD_SPACING = {
  MIN_AI_GARRISON_SPACING: 3,
  LUOYANG_EXCLUSION_RADIUS: 5,
  CITY_EXCLUSION_RADIUS: 3,
  PLAYER_HOME_MIN_RADIUS: 4,
  MARCH_ANCHOR_MIN_SPACING: 2,
} as const;

export interface AmbientAiGarrisonUnit {
  readonly id: string;
  readonly factionName: string;
  readonly aiTier: AiTier;
  readonly aiRole: AiBattlefieldRole;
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
  readonly activeHumanUsers: number;
  readonly targetUnitCount: number;
  readonly totalActiveAiUnits: number;
  readonly garrisons: ReadonlyArray<AmbientAiGarrisonUnit>;
  readonly marches: ReadonlyArray<MarchEntity>;
  readonly marchTroopById: ReadonlyMap<string, TroopType>;
  readonly marchRoleById: ReadonlyMap<string, AiBattlefieldRole>;
  readonly clashes: ReadonlyArray<AmbientAiClashSpot>;
}

const AI_ROSTER: ReadonlyArray<{
  readonly commander: string;
  readonly troop: TroopType;
  readonly faction: string;
  readonly tier: AiTier;
  readonly role: AiBattlefieldRole;
}> = [
  { commander: "장각", troop: "SPEAR", faction: "황건적", tier: "L1_EMPIRE", role: "DEFENSE" },
  { commander: "장료", troop: "CAVALRY", faction: "서량 철기", tier: "L1_EMPIRE", role: "PATROL" },
  { commander: "화웅", troop: "SIEGE", faction: "동탁 공병", tier: "L1_EMPIRE", role: "ENGINEER_CONVOY" },
  { commander: "하후돈", troop: "CAVALRY", faction: "조조 선봉", tier: "L1_EMPIRE", role: "RIVAL" },
  { commander: "황충", troop: "ARCHER", faction: "형주 수비대", tier: "L2_WARLORD", role: "DEFENSE" },
  { commander: "태사자", troop: "ARCHER", faction: "강동 순찰대", tier: "L2_WARLORD", role: "PATROL" },
  { commander: "허저", troop: "SHIELD", faction: "호위 치중대", tier: "L1_EMPIRE", role: "ENGINEER_CONVOY" },
  { commander: "안량", troop: "CAVALRY", faction: "하북 원소군", tier: "L2_WARLORD", role: "RIVAL" },
  { commander: "문추", troop: "SPEAR", faction: "하북 수비대", tier: "L2_WARLORD", role: "DEFENSE" },
  { commander: "감녕", troop: "ARCHER", faction: "금범 유격대", tier: "L2_WARLORD", role: "PATROL" },
];

/**
 * 접속 인원(실제 유저 수) 비례 주변 반경 12타일 활성 AI 목표 수량 계산
 * - 1인 기준: 20부대 (전장이 비지 않도록 18~24 범위 중앙값 유지)
 * - 2~10인: 유저 1명 증가당 -1부대 점진 완화 (19 → 11부대)
 * - 11~50인: 점진 감소 (10 → 6부대)
 * - 51인+: 최소 4부대(핵심 기믹·라이벌)만 유지하고 플레이어 간 교전에 공간 양보
 */
export function computeAmbientAiTargetCount(activeHumanUsersRaw: number): number {
  const users = Math.max(1, Math.floor(activeHumanUsersRaw));
  if (users <= 1) return 20;
  if (users <= 10) return Math.max(11, 20 - (users - 1));
  if (users <= 50) return Math.max(6, Math.round(11 - ((users - 10) / 40) * 5));
  return 4;
}

function manhattan(aq: number, ar: number, bq: number, br: number): number {
  return Math.abs(aq - bq) + Math.abs(ar - br);
}

/**
 * 플레이어 주변 반경 12타일 내 활성 AI 부대를 결정론적으로 생성하는 전장 생성기
 * - 1인 기준 활성 AI 20부대 유지 (이동 6 + 주둔 14), 접속 인원 증가 시 자동 감축
 * - 낙양(5×5) 반경 5타일 외곽 회피 + AI 주둔 거점 간 최소 3타일 이격으로 화면 과밀·이름표 쌓임 방지
 * - 4대 역할(수비 · 순찰 · 공병/운송 · 라이벌)을 모든 부대에 부여
 */
export function buildAmbientAiBattlefield(params: {
  readonly seasonId: string;
  readonly centerQ: number;
  readonly centerR: number;
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "terrain" | "cityId" | "ownerPlayerId">>;
  readonly players: ReadonlyArray<Pick<PlayerEntity, "id" | "nickname" | "factionType" | "aiTier">>;
  readonly cities?: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR" | "tier">>;
  readonly nowMs: number;
  readonly radius?: number;
  readonly targetUnitCount?: number;
  readonly activeHumanUsers?: number;
}): AmbientAiBattlefieldSnapshot {
  const radius = Math.max(8, Math.min(14, params.radius ?? 12));
  const detectedHumans =
    params.activeHumanUsers ??
    Math.max(1, params.players.filter((p) => p.factionType !== "AI").length);
  const autoTarget = computeAmbientAiTargetCount(detectedHumans);
  const targetUnits =
    params.targetUnitCount !== undefined
      ? Math.max(4, Math.min(24, params.targetUnitCount))
      : autoTarget;

  const center = new HexCoord(params.centerQ, params.centerR);
  const aiPlayers = params.players.filter((p) => p.factionType === "AI");
  const cities = params.cities ?? [{ centerQ: 20, centerR: 20, tier: 1 }];

  const isOutsideCityExclusion = (q: number, r: number): boolean => {
    for (const c of cities) {
      const minDist =
        c.tier <= 1
          ? AI_BATTLEFIELD_SPACING.LUOYANG_EXCLUSION_RADIUS
          : AI_BATTLEFIELD_SPACING.CITY_EXCLUSION_RADIUS;
      if (manhattan(q, r, c.centerQ, c.centerR) < minDist) {
        return false;
      }
    }
    return true;
  };

  // 반경 4~12타일 내 안전한 육지 타일 후보 수집 (플레이어 본성 + 낙양 중앙 과밀 금지 구역 제외)
  const landTiles = params.tiles.filter((t) => {
    if (t.cityId || t.terrain === "MOUNTAIN" || t.terrain === "RIVER") return false;
    const dist = center.distanceTo(new HexCoord(t.q, t.r));
    if (dist < AI_BATTLEFIELD_SPACING.PLAYER_HOME_MIN_RADIUS || dist > radius) return false;
    return isOutsideCityExclusion(t.q, t.r);
  });

  if (landTiles.length < 6) {
    return {
      activeHumanUsers: detectedHumans,
      targetUnitCount: targetUnits,
      totalActiveAiUnits: 0,
      garrisons: [],
      marches: [],
      marchTroopById: new Map(),
      marchRoleById: new Map(),
      clashes: [],
    };
  }

  // 방위각(8방위) 골고루 분산되도록 각도 버킷 + 결정론적 해시 정렬
  const ranked = [...landTiles].sort((a, b) => {
    const angA = Math.atan2(a.r - params.centerR, a.q - params.centerQ);
    const angB = Math.atan2(b.r - params.centerR, b.q - params.centerQ);
    const sectorA = Math.floor(((angA + Math.PI) / (Math.PI * 2)) * 8);
    const sectorB = Math.floor(((angB + Math.PI) / (Math.PI * 2)) * 8);
    const ha = Math.abs((a.q * 73 + a.r * 137 + 19) % 997);
    const hb = Math.abs((b.q * 73 + b.r * 137 + 19) % 997);
    const rankA = (ha % 13) * 8 + sectorA;
    const rankB = (hb % 13) * 8 + sectorB;
    return rankA - rankB;
  });

  const garrisons: AmbientAiGarrisonUnit[] = [];
  const marches: MarchEntity[] = [];
  const marchTroopById = new Map<string, TroopType>();
  const marchRoleById = new Map<string, AiBattlefieldRole>();
  const clashes: AmbientAiClashSpot[] = [];

  // 1. 주둔 AI 군단 배치 (거점 간 최소 3타일 이격 보장 -> 같은 화면 이름표 쌓임 방지!)
  const marchTarget = Math.min(6, Math.max(2, Math.floor(targetUnits * 0.3)));
  let remainingUnits = Math.max(2, targetUnits - marchTarget);
  const desiredStacks: number[] = [];
  let gIdx = 0;
  while (remainingUnits > 0 && desiredStacks.length < 9) {
    const sc =
      remainingUnits >= 3 && gIdx % 3 === 0
        ? 3
        : remainingUnits >= 2 && gIdx % 2 === 1
          ? 2
          : 1;
    desiredStacks.push(sc);
    remainingUnits -= sc;
    gIdx += 1;
  }
  if (remainingUnits > 0 && desiredStacks.length > 0) {
    desiredStacks[0] = (desiredStacks[0] ?? 1) + remainingUnits;
  }

  const placedGarrisonCoords: Array<{ q: number; r: number }> = [];
  for (const tile of ranked) {
    if (placedGarrisonCoords.length >= desiredStacks.length) break;
    const farEnough = placedGarrisonCoords.every(
      (p) => manhattan(p.q, p.r, tile.q, tile.r) >= AI_BATTLEFIELD_SPACING.MIN_AI_GARRISON_SPACING
    );
    if (!farEnough) continue;
    placedGarrisonCoords.push({ q: tile.q, r: tile.r });
  }

  placedGarrisonCoords.forEach((coord, idx) => {
    const stackCount = desiredStacks[idx] ?? 1;
    const roster = AI_ROSTER[idx % AI_ROSTER.length]!;
    const aiOwner = aiPlayers[idx % Math.max(1, aiPlayers.length)];

    // 1,000 스케일 역할별 전력 기준 (첫 수비 600 · 순찰 700~900 · 공병 550~650 · 라이벌 1,100~1,300)
    const unitPowerByRole =
      roster.role === "RIVAL"
        ? PLAYER_LOOP_NUMBERS.RIVAL_POWER_MIN + ((idx * 73) % (PLAYER_LOOP_NUMBERS.RIVAL_POWER_MAX - PLAYER_LOOP_NUMBERS.RIVAL_POWER_MIN + 1))
        : roster.role === "PATROL"
          ? PLAYER_LOOP_NUMBERS.PATROL_POWER_MIN + ((idx * 61) % (PLAYER_LOOP_NUMBERS.PATROL_POWER_MAX - PLAYER_LOOP_NUMBERS.PATROL_POWER_MIN + 1))
          : roster.role === "ENGINEER_CONVOY"
            ? 550 + ((idx * 37) % 101)
            : PLAYER_LOOP_NUMBERS.FIRST_DEFENSE_POWER;

    garrisons.push({
      id: `ambient-ai-garrison-${idx + 1}`,
      factionName: aiOwner?.nickname ?? roster.faction,
      aiTier: aiOwner?.aiTier ?? roster.tier,
      aiRole: roster.role,
      commanderName: roster.commander,
      troopType: roster.troop,
      q: coord.q,
      r: coord.r,
      troopsCount: unitPowerByRole * stackCount,
      stackCount,
    });
  });

  // 2. 이동(행군·귀환) AI 부대 생성 (순찰·공병/운송·라이벌·수비 역할 골고루, 출발지 이격 보장)
  const marchRoles: ReadonlyArray<AiBattlefieldRole> = [
    "PATROL",
    "ENGINEER_CONVOY",
    "RIVAL",
    "PATROL",
    "ENGINEER_CONVOY",
    "DEFENSE",
  ];
  const marchOriginCoords: Array<{ q: number; r: number }> = [];
  const cycleMs = 24000;

  for (let m = 0; m < marchTarget; m++) {
    const originTile = ranked.find(
      (t) =>
        marchOriginCoords.every(
          (p) => manhattan(p.q, p.r, t.q, t.r) >= AI_BATTLEFIELD_SPACING.MARCH_ANCHOR_MIN_SPACING
        ) &&
        placedGarrisonCoords.every((g) => manhattan(g.q, g.r, t.q, t.r) >= 2)
    );
    if (!originTile) break;
    marchOriginCoords.push({ q: originTile.q, r: originTile.r });

    const destTile =
      ranked.find((t) => {
        const d = manhattan(t.q, t.r, originTile.q, originTile.r);
        return d >= 4 && d <= 7 && (t.q !== originTile.q || t.r !== originTile.r);
      }) ?? ranked[(m * 5 + 3) % ranked.length]!;
    if (originTile.q === destTile.q && originTile.r === destTile.r) continue;

    const roster = AI_ROSTER[(m + 1) % AI_ROSTER.length]!;
    const role = marchRoles[m % marchRoles.length] ?? roster.role;
    const aiOwner = aiPlayers[m % Math.max(1, aiPlayers.length)];

    const phaseOffset = m * 3700;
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
      originQ: isReturnLeg ? destTile.q : originTile.q,
      originR: isReturnLeg ? destTile.r : originTile.r,
      targetQ: isReturnLeg ? originTile.q : destTile.q,
      targetR: isReturnLeg ? originTile.r : destTile.r,
      departedAt: new Date(legStartMs).toISOString(),
      battleEndsAt: new Date(legStartMs).toISOString(),
      arrivesAt: new Date(legEndMs).toISOString(),
      status: "MARCHING",
      battleOutcome: isDefeatReturn ? "DEFEAT" : null,
      commanderName: roster.commander,
      commanderPortraitUrl: null,
      commanderRarity: 5,
    });
    marchTroopById.set(squadId, role === "ENGINEER_CONVOY" ? "SIEGE" : roster.troop);
    marchRoleById.set(squadId, role);
  }

  // 3. 실시간 AI 교전 불꽃 2곳 (이격된 주둔 거점 0, 1에서 5.2초 주기 교전 연출)
  const clashCycleMs = 5200;
  const clashWindowStart = Math.floor(params.nowMs / clashCycleMs) * clashCycleMs;
  for (let c = 0; c < Math.min(2, garrisons.length); c++) {
    const g = garrisons[c]!;
    clashes.push({
      id: `ambient-ai-clash-${c}-${clashWindowStart}`,
      q: g.q,
      r: g.r,
      startMs: clashWindowStart + c * 1100,
      endMs: clashWindowStart + c * 1100 + 3400,
      damageText: `-${(1250 + c * 380).toLocaleString()}`,
      streakText: "AI 교전 중",
    });
  }

  const totalGarrisonUnits = garrisons.reduce((sum, g) => sum + g.stackCount, 0);
  return {
    activeHumanUsers: detectedHumans,
    targetUnitCount: targetUnits,
    totalActiveAiUnits: totalGarrisonUnits + marches.length,
    garrisons,
    marches,
    marchTroopById,
    marchRoleById,
    clashes,
  };
}
