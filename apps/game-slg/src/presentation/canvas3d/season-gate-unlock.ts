import { SEASON1_ACTIVE_BOUNDS } from "./continent-pathfinder";

export type GateSiegeStatus = "LOCKED" | "CONTESTED" | "UNLOCKED";
export type GateLaneId = "TOP" | "MID" | "BOT";
export type GateFactionSide = "BLUE" | "RED" | "NEUTRAL";

export interface SeasonGateState {
  readonly id: string;
  readonly name: string;
  readonly kind: "GATE" | "BRIDGE";
  readonly lane: GateLaneId;
  readonly gx: number;
  readonly gz: number;
  readonly maxDurability: number;
  readonly currentDurability: number;
  readonly status: GateSiegeStatus;
  readonly ownerSide: GateFactionSide;
  readonly unlockZoneName: string;
  readonly unlockBuffLabel: string;
  readonly marchSpeedBonusPct: number;
  readonly siegeDamageBonusPct: number;
  readonly removesRiverPenalty: boolean;
}

export interface SeasonGateSiegeResult {
  readonly nextStates: ReadonlyArray<SeasonGateState>;
  readonly updatedGate: SeasonGateState;
  readonly newlyUnlocked: boolean;
  readonly damageDealt: number;
}

export interface UnlockedZoneSummary {
  readonly unlockedCount: number;
  readonly totalCount: number;
  readonly marchSpeedBonusPct: number;
  readonly siegeDamageBonusPct: number;
  readonly riverPenaltyRemoved: boolean;
  readonly coreSiegeRouteOpen: boolean;
  readonly unlockedZoneNames: ReadonlyArray<string>;
}

/**
 * Returns sampled perimeter points (gx, gz) tracing the Season 1 256x256 active battleground
 * boundary (384..639) for 2.5D projection overlays.
 */
export function getSeason1BorderPoints(segmentsPerEdge = 16): ReadonlyArray<readonly [number, number]> {
  const steps = Math.max(2, Math.floor(segmentsPerEdge));
  const { minGx, maxGx, minGz, maxGz } = SEASON1_ACTIVE_BOUNDS;
  const pts: Array<readonly [number, number]> = [];

  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    pts.push([minGx + (maxGx - minGx) * t, minGz]);
  }
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    pts.push([maxGx, minGz + (maxGz - minGz) * t]);
  }
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    pts.push([maxGx - (maxGx - minGx) * t, maxGz]);
  }
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([minGx, maxGz - (maxGz - minGz) * t]);
  }
  return pts;
}

/**
 * Creates the 4 strategic Season 1 gates & river bridge positioned inside the 256x256
 * active battleground. Breaking any gate unlocks its regional buff and opens a direct
 * march corridor toward the enemy core capital for the 3-day hegemony siege.
 */
export function createInitialSeasonGateStates(): ReadonlyArray<SeasonGateState> {
  return [
    {
      id: "gate-top-qishan",
      name: "기산관 (북로)",
      kind: "GATE",
      lane: "TOP",
      gx: 512,
      gz: 398,
      maxDurability: 5000,
      currentDurability: 5000,
      status: "LOCKED",
      ownerSide: "NEUTRAL",
      unlockZoneName: "북로 관중 회랑",
      unlockBuffLabel: "행군 속도 +12%",
      marchSpeedBonusPct: 12,
      siegeDamageBonusPct: 0,
      removesRiverPenalty: false,
    },
    {
      id: "gate-mid-tongguan",
      name: "동관 (중로 서)",
      kind: "GATE",
      lane: "MID",
      gx: 452,
      gz: 508,
      maxDurability: 6000,
      currentDurability: 6000,
      status: "LOCKED",
      ownerSide: "NEUTRAL",
      unlockZoneName: "서중원 보급로",
      unlockBuffLabel: "공성 피해 +10%",
      marchSpeedBonusPct: 0,
      siegeDamageBonusPct: 10,
      removesRiverPenalty: false,
    },
    {
      id: "gate-mid-hulao",
      name: "호로관 (중로 동)",
      kind: "GATE",
      lane: "MID",
      gx: 572,
      gz: 515,
      maxDurability: 6000,
      currentDurability: 6000,
      status: "LOCKED",
      ownerSide: "NEUTRAL",
      unlockZoneName: "동중원 황실가도",
      unlockBuffLabel: "공성 피해 +15%",
      marchSpeedBonusPct: 0,
      siegeDamageBonusPct: 15,
      removesRiverPenalty: false,
    },
    {
      id: "bridge-bot-xiangyang",
      name: "양양 대교 (남로)",
      kind: "BRIDGE",
      lane: "BOT",
      gx: 512,
      gz: 626,
      maxDurability: 5500,
      currentDurability: 5500,
      status: "LOCKED",
      ownerSide: "NEUTRAL",
      unlockZoneName: "형주 남로 도하구",
      unlockBuffLabel: "도하 페널티 해제",
      marchSpeedBonusPct: 6,
      siegeDamageBonusPct: 0,
      removesRiverPenalty: true,
    },
  ];
}

/**
 * Applies siege damage to a Season 1 gate/bridge and unlocks its zone when durability hits 0.
 */
export function applyGateSiegeDamage(
  states: ReadonlyArray<SeasonGateState>,
  gateId: string,
  rawDamage: number,
  attackerSide: Exclude<GateFactionSide, "NEUTRAL"> = "BLUE"
): SeasonGateSiegeResult | null {
  const target = states.find((g) => g.id === gateId);
  if (!target) return null;

  const damage = Math.max(0, Math.round(rawDamage));
  if (target.status === "UNLOCKED" || damage === 0) {
    return {
      nextStates: states,
      updatedGate: target,
      newlyUnlocked: false,
      damageDealt: 0,
    };
  }

  const nextDurability = Math.max(0, target.currentDurability - damage);
  const actualDamage = target.currentDurability - nextDurability;
  const newlyUnlocked = nextDurability === 0;

  const updatedGate: SeasonGateState = {
    ...target,
    currentDurability: nextDurability,
    status: newlyUnlocked ? "UNLOCKED" : "CONTESTED",
    ownerSide: newlyUnlocked ? attackerSide : target.ownerSide,
  };

  const nextStates = states.map((g) => (g.id === gateId ? updatedGate : g));
  return {
    nextStates,
    updatedGate,
    newlyUnlocked,
    damageDealt: actualDamage,
  };
}

/**
 * Aggregates unlocked zone buffs and checks whether at least one strategic gate/bridge
 * has been breached to open the core-capital siege corridor.
 */
export function computeUnlockedZoneSummary(
  states: ReadonlyArray<SeasonGateState>
): UnlockedZoneSummary {
  const unlocked = states.filter((g) => g.status === "UNLOCKED");
  return {
    unlockedCount: unlocked.length,
    totalCount: states.length,
    marchSpeedBonusPct: unlocked.reduce((acc, g) => acc + g.marchSpeedBonusPct, 0),
    siegeDamageBonusPct: unlocked.reduce((acc, g) => acc + g.siegeDamageBonusPct, 0),
    riverPenaltyRemoved: unlocked.some((g) => g.removesRiverPenalty),
    coreSiegeRouteOpen: unlocked.length > 0,
    unlockedZoneNames: unlocked.map((g) => g.unlockZoneName),
  };
}
