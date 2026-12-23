import {
  simulateCombatV3,
  type CombatV3Result,
  type CombatV3SquadInput,
  type ElementalExplosionCode,
  type ReactionTriggerEvent,
} from "@/domain/services/combat-v2-engine";
import {
  LANE_POSITION_COMBAT_BUFFS,
  type StrategicLanePosition,
} from "@/domain/services/faction-lane-buff.service";
import {
  PHASE1_FOUR_DECK_PRESETS,
  type AwakeningBranch,
  type CommonTacticIdV3,
  type Phase1DeckPreset,
} from "@/domain/services/tactics-catalog";
import type { ProtagonistKeystoneCode } from "@/domain/services/equipment-catalog";
import type { TroopType } from "@/domain/value-objects/troop-type";

/** `/battle-lab` UI 상태 모델 및 메타 상수 (외부 의존성 없음, 순수 도메인 어댑터) */

export interface BuilderSlotState {
  readonly generalCode: string;
  readonly isProtagonist: boolean;
  readonly keystone: ProtagonistKeystoneCode;
  readonly awakening: AwakeningBranch;
  readonly itemCodes: readonly string[];
  readonly commonTacticIds: readonly [CommonTacticIdV3 | "", CommonTacticIdV3 | ""];
}

export interface BuilderSquadState {
  readonly name: string;
  readonly troopType: TroopType;
  readonly troops: number;
  readonly lanePosition: StrategicLanePosition;
  readonly initialStreakCount: number;
  readonly slots: readonly [BuilderSlotState, BuilderSlotState, BuilderSlotState];
}

export interface BatchSeriesSummary {
  readonly trials: number;
  readonly attackerWins: number;
  readonly defenderWins: number;
  readonly draws: number;
  readonly avgRounds: number;
  readonly totalExplosions: number;
  readonly explosionsByCode: Readonly<Partial<Record<ElementalExplosionCode, number>>>;
  readonly totalReactions: number;
  readonly shutdownCount: number;
  readonly maxChainDepthObserved: number;
  readonly avgAttackerRemaining: number;
  readonly avgDefenderRemaining: number;
}

export const PRESET_BUTTON_LIST: ReadonlyArray<{
  readonly id: Phase1DeckPreset["id"];
  readonly shortLabel: string;
  readonly roleHint: string;
  readonly accentCls: string;
}> = [
  {
    id: "TOP_IRON_WALL",
    shortLabel: "사마의 철벽",
    roleHint: "탑 · 방패 · 18코",
    accentCls: "border-sky-400/50 bg-sky-950/60 text-sky-200 hover:bg-sky-900/70",
  },
  {
    id: "MID_FIRE_STORM",
    shortLabel: "주유 화염폭풍",
    roleHint: "미드 · 궁병 · 18코",
    accentCls: "border-orange-400/50 bg-orange-950/60 text-orange-200 hover:bg-orange-900/70",
  },
  {
    id: "FLEX1_LUBU_BLITZ",
    shortLabel: "여포 초고속 연참",
    roleHint: "전략1 · 기병 · 16코",
    accentCls: "border-rose-400/50 bg-rose-950/60 text-rose-200 hover:bg-rose-900/70",
  },
  {
    id: "FLEX2_GIANT_SLAYER",
    shortLabel: "관우 거인사냥",
    roleHint: "전략2 · 창병 · 16코",
    accentCls: "border-emerald-400/50 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/70",
  },
];

export const TROOP_OPTIONS: ReadonlyArray<{ readonly code: TroopType; readonly label: string }> = [
  { code: "CAVALRY", label: "기병 (방패↑)" },
  { code: "SHIELD", label: "방패병 (궁병↑)" },
  { code: "ARCHER", label: "궁병 (창병↑)" },
  { code: "SPEAR", label: "창병 (기병↑)" },
];

export const SQUAD_SET_LABELS: Readonly<
  Record<"STREAK_BANNER" | "PLAGUE_CENSER" | "GIANT_HUNTER_MARK", string>
> = {
  STREAK_BANNER: "연참의 군기",
  PLAGUE_CENSER: "역병의 향로",
  GIANT_HUNTER_MARK: "거인 사냥꾼의 징표",
};

export const LANE_OPTIONS: ReadonlyArray<{
  readonly code: StrategicLanePosition;
  readonly shortLabel: string;
  readonly description: string;
}> = [
  { code: "TOP", shortLabel: "TOP", description: LANE_POSITION_COMBAT_BUFFS.TOP.description },
  { code: "MID", shortLabel: "MID", description: LANE_POSITION_COMBAT_BUFFS.MID.description },
  { code: "BOT", shortLabel: "BOT", description: LANE_POSITION_COMBAT_BUFFS.BOT.description },
  {
    code: "FLEX_ROAM",
    shortLabel: "전략1(기동)",
    description: LANE_POSITION_COMBAT_BUFFS.FLEX_ROAM.description,
  },
  {
    code: "FLEX_ANTI_META",
    shortLabel: "전략2(지원)",
    description: LANE_POSITION_COMBAT_BUFFS.FLEX_ANTI_META.description,
  },
];

export const EXPLOSION_BADGE_META: Readonly<
  Record<ElementalExplosionCode, { readonly emoji: string; readonly label: string; readonly cls: string }>
> = {
  FIRE_STORM: {
    emoji: "🔥",
    label: "화염폭풍",
    cls: "border-orange-400/70 bg-orange-950/80 text-orange-200",
  },
  CHAIN_LIGHTNING: {
    emoji: "⚡",
    label: "감전연쇄",
    cls: "border-yellow-400/70 bg-yellow-950/80 text-yellow-200",
  },
  ROT_BURST: {
    emoji: "☠️",
    label: "부패폭발",
    cls: "border-lime-400/70 bg-lime-950/80 text-lime-200",
  },
  STEAM_FOG: {
    emoji: "🌫️",
    label: "증발안개",
    cls: "border-cyan-400/70 bg-cyan-950/80 text-cyan-200",
  },
  THUNDER_VORTEX: {
    emoji: "🌪️",
    label: "뇌전소용돌이",
    cls: "border-indigo-400/70 bg-indigo-950/80 text-indigo-200",
  },
  ARMOR_MELT: {
    emoji: "💥",
    label: "갑옷용해",
    cls: "border-red-400/70 bg-red-950/80 text-red-200",
  },
};

export const REACTION_EVENT_LABELS: Readonly<Record<ReactionTriggerEvent, string>> = {
  ON_ENEMY_HEAL: "역치유 반응",
  ON_ENEMY_BUFF_3: "버프 강탈 반응",
  ON_ENEMY_KILL: "사출 대응 반응",
  ON_ENEMY_MULTI_STRIKE: "연타 견제 반응",
  ON_ALLY_EVADE: "회피 반격 반응",
  ON_TAKE_DAMAGE: "피격 인터럽트",
  ON_ENEMY_BURN_HIT: "화상 전이 반응",
  ON_ENEMY_CURSE: "저주 반사 반응",
};

export function createBuilderStateFromPreset(
  presetId: Phase1DeckPreset["id"],
  initialStreakCount = 0,
  troops = 9000
): BuilderSquadState {
  const preset = PHASE1_FOUR_DECK_PRESETS[presetId];
  const m0 = preset.members[0]!;
  const m1 = preset.members[1]!;
  const m2 = preset.members[2]!;

  return {
    name: preset.name,
    troopType: preset.troopType,
    troops,
    lanePosition: preset.lanePosition,
    initialStreakCount,
    slots: [
      {
        generalCode: m0.generalCode,
        isProtagonist: false,
        keystone: "BLOOD_PACT",
        awakening: m0.awakening,
        itemCodes: [...m0.itemCodes],
        commonTacticIds: [m0.commonTacticIds[0], m0.commonTacticIds[1]],
      },
      {
        generalCode: m1.generalCode,
        isProtagonist: false,
        keystone: "BLOOD_PACT",
        awakening: m1.awakening,
        itemCodes: [...m1.itemCodes],
        commonTacticIds: [m1.commonTacticIds[0], m1.commonTacticIds[1]],
      },
      {
        generalCode: m2.generalCode,
        isProtagonist: false,
        keystone: "BLOOD_PACT",
        awakening: m2.awakening,
        itemCodes: [...m2.itemCodes],
        commonTacticIds: [m2.commonTacticIds[0], m2.commonTacticIds[1]],
      },
    ],
  };
}

export function toCombatV3SquadInput(state: BuilderSquadState): CombatV3SquadInput {
  return {
    name: state.name,
    troopType: state.troopType,
    troops: state.troops,
    lanePosition: state.lanePosition,
    initialStreakCount: state.initialStreakCount,
    members: state.slots.map((s) => ({
      generalCode: s.isProtagonist ? "PROTAGONIST" : s.generalCode,
      awakening: s.awakening,
      itemCodes: s.itemCodes,
      commonTacticIds: s.commonTacticIds.filter((id): id is CommonTacticIdV3 => Boolean(id)),
      isProtagonist: s.isProtagonist,
      keystone: s.isProtagonist ? s.keystone : null,
    })),
  };
}

export function runBatchCombatV3(params: {
  readonly attacker: BuilderSquadState;
  readonly defender: BuilderSquadState;
  readonly baseSeed: number;
  readonly isCitySiege: boolean;
  readonly trials?: number;
}): { readonly summary: BatchSeriesSummary; readonly sampleResult: CombatV3Result } {
  const trials = params.trials ?? 20;
  const atkInput = toCombatV3SquadInput(params.attacker);
  const defInput = toCombatV3SquadInput(params.defender);

  let attackerWins = 0;
  let defenderWins = 0;
  let draws = 0;
  let sumRounds = 0;
  let totalExplosions = 0;
  let totalReactions = 0;
  let shutdownCount = 0;
  let maxChainDepthObserved = 0;
  let sumAtkRem = 0;
  let sumDefRem = 0;
  const explosionsByCode: Partial<Record<ElementalExplosionCode, number>> = {};

  let sampleResult: CombatV3Result | null = null;

  for (let i = 0; i < trials; i++) {
    const res = simulateCombatV3({
      seed: params.baseSeed + i * 7919,
      attacker: atkInput,
      defender: defInput,
      isCitySiege: params.isCitySiege,
      maxRounds: 8,
    });
    if (i === 0) sampleResult = res;
    if (res.outcome === "VICTORY") attackerWins += 1;
    else if (res.outcome === "DEFEAT") defenderWins += 1;
    else draws += 1;

    sumRounds += res.roundsPlayed;
    totalExplosions += res.totalExplosions;
    totalReactions += res.reactionsTriggered;
    if (res.shutdownTriggered) shutdownCount += 1;
    maxChainDepthObserved = Math.max(maxChainDepthObserved, res.maxChainDepthReached);
    sumAtkRem += res.remainingAttackerTroops;
    sumDefRem += res.remainingDefenderTroops;

    for (const [k, v] of Object.entries(res.explosionsTriggered)) {
      const code = k as ElementalExplosionCode;
      explosionsByCode[code] = (explosionsByCode[code] ?? 0) + (v ?? 0);
    }
  }

  return {
    summary: {
      trials,
      attackerWins,
      defenderWins,
      draws,
      avgRounds: Math.round((sumRounds / trials) * 10) / 10,
      totalExplosions,
      explosionsByCode,
      totalReactions,
      shutdownCount,
      maxChainDepthObserved,
      avgAttackerRemaining: Math.round(sumAtkRem / trials),
      avgDefenderRemaining: Math.round(sumDefRem / trials),
    },
    sampleResult: sampleResult!,
  };
}
