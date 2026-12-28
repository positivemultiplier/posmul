import type {
  BattleOutcome,
  CityEntity,
  GeneralEntity,
  HexTileEntity,
  PlayerEntity,
  SquadEntity,
} from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";
import type { TroopType } from "../value-objects/troop-type";
import { simulateBattleWithV3 } from "./combat-v3-battle-adapter";

type BattleSimResult = ReturnType<typeof simulateBattleWithV3>;
import {
  applyCastleFallLootCooldown,
  calculateExileRestoredReserveTroops,
  findSurroundingTilesToNeutralize,
  resolveCastleFallAndExile,
  type CastleFallExilePlan,
} from "./castle-fall-exile-policy";
import {
  findOccupyingHomeCastle,
  getMainCastleFootprintCoords,
} from "./map-footprint-policy";
import type { FormationType } from "./synergy-and-formation";

/**
 * 정통 SLG 상대 성(주성) 공격 4단계 공식 (단일 진실 공급원 SSOT)
 * 1. 타일 연결 필수: 내 영토 또는 동맹 영토가 상대 성(2×2) 외곽과 직접 맞닿아 있어야 공격 가능
 * 2. 1순위 교전: 상대 성에 주둔 중인 상대 부대 또는 상대의 동맹 지원 부대와 최우선 전투
 * 3. 2순위 교전: 상대의 내성 수비병(성방군)과 전투
 * 4. 3순위 교전: 상대의 성내 대기 1~5부대와 순차 전투
 */

export type EnemyCastleDefenseStage =
  | "GARRISON_OR_ALLY"
  | "INNER_CASTLE_GARRISON"
  | "DEFENDER_SQUADS_1_TO_5";

export interface EnemyCastleDefenderWave {
  readonly id: string;
  readonly stage: EnemyCastleDefenseStage;
  readonly stageNumber: 1 | 2 | 3;
  readonly stageTitle: string;
  readonly defenderName: string;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly troops: number;
  readonly generalLevel: number;
  readonly commanderGeneral: GeneralEntity;
  readonly isAllyReinforcement?: boolean;
  readonly squadSlotIndex?: number;
}

export interface EnemyCastleWaveOutcome {
  readonly waveId: string;
  readonly stage: EnemyCastleDefenseStage;
  readonly stageNumber: 1 | 2 | 3;
  readonly defenderName: string;
  readonly outcome: BattleOutcome;
  readonly attackerStartTroops: number;
  readonly attackerEndTroops: number;
  readonly defenderStartTroops: number;
  readonly defenderEndTroops: number;
  readonly attackerLosses: number;
  readonly defenderLosses: number;
}

export interface EnemyCastleAssaultResult {
  readonly outcome: BattleOutcome;
  readonly battle: BattleSimResult;
  readonly waveOutcomes: ReadonlyArray<EnemyCastleWaveOutcome>;
  readonly hadStage1GarrisonOrAlly: boolean;
  readonly clearedStage1GarrisonOrAlly: boolean;
  readonly clearedStage2InnerGuard: boolean;
  readonly clearedStage3Squads: boolean;
  readonly summaryLine: string;
}

/** 클릭/목표 좌표 (q, r)에 위치한 적(상대 유저 또는 AI) 주성(2×2) 탐색 */
export function findEnemyHomeCastleAtCoord<
  T extends Pick<PlayerEntity, "id" | "homeQ" | "homeR" | "allianceId">,
>(params: {
  readonly q: number;
  readonly r: number;
  readonly players: ReadonlyArray<T>;
  readonly attackerPlayerId: string;
  readonly attackerAllianceId?: string | null;
}): T | null {
  const host = findOccupyingHomeCastle(params.q, params.r, params.players);
  if (!host) return null;
  if (host.id === params.attackerPlayerId) return null;
  if (
    params.attackerAllianceId &&
    host.allianceId &&
    host.allianceId === params.attackerAllianceId
  ) {
    return null;
  }
  return host;
}

/**
 * 규칙 1: 상대 주성(2×2 풋프린트) 외곽과 아군/동맹 영토 타일이 4방향으로 직접 연결(인접)되어 있는지 판정
 */
export function isFriendlyAdjacentToMainCastleFootprint(
  defenderHomeQ: number,
  defenderHomeR: number,
  friendlyTileKeys: ReadonlySet<string>
): boolean {
  const castleCoords = getMainCastleFootprintCoords(defenderHomeQ, defenderHomeR);
  const castleKeySet = new Set(castleCoords.map((pt) => `${pt.q},${pt.r}`));
  for (const pt of castleCoords) {
    const neighbors = new HexCoord(pt.q, pt.r).neighbors();
    for (const n of neighbors) {
      const k = n.key();
      if (!castleKeySet.has(k) && friendlyTileKeys.has(k)) {
        return true;
      }
    }
  }
  return false;
}

/** 상대 성 공격 시 타일 연결 필수 조건 검증 (자동 디딤돌 점프 불가) */
export function validateEnemyCastleAssaultAdjacency(params: {
  readonly defenderPlayer: Pick<PlayerEntity, "nickname" | "homeQ" | "homeR">;
  readonly friendlyTileKeys: ReadonlySet<string>;
}): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  const connected = isFriendlyAdjacentToMainCastleFootprint(
    params.defenderPlayer.homeQ,
    params.defenderPlayer.homeR,
    params.friendlyTileKeys
  );
  if (!connected) {
    return {
      ok: false,
      reason: `상대 성(${params.defenderPlayer.nickname}) 공격 불가: 내 영토 또는 동맹 영토 타일이 상대 성 외곽과 직접 연결되어 있어야 합니다. 먼저 인접 타일까지 길을 이어 점령하세요!`,
    };
  }
  return { ok: true };
}

/** 상대 성 내성 수비병(성방군) 병력 산출 (군왕전·성벽·병영 레벨 기반) */
export function calculateInnerCastleGarrisonTroops(
  defenderPlayer: Pick<PlayerEntity, "buildings" | "aiTier">
): number {
  const hallLv = Math.max(1, defenderPlayer.buildings?.hall ?? 1);
  const wallLv = Math.max(1, defenderPlayer.buildings?.wall ?? 1);
  const barracksLv = Math.max(1, defenderPlayer.buildings?.barracks ?? 1);
  const tierBonus =
    defenderPlayer.aiTier === "L1_EMPIRE"
      ? 1200
      : defenderPlayer.aiTier === "L2_WARLORD"
        ? 600
        : 0;
  return 1000 + hallLv * 350 + wallLv * 350 + barracksLv * 200 + tierBonus;
}

function buildFallbackCastleGeneral(params: {
  readonly id: string;
  readonly name: string;
  readonly rarity: number;
  readonly might: number;
  readonly intellect: number;
  readonly leadership: number;
  readonly speed: number;
  readonly skillName: string;
  readonly troopType: TroopType;
}): GeneralEntity {
  return {
    id: params.id,
    code: params.id.toUpperCase(),
    name: params.name,
    faction: "QUN",
    rarity: params.rarity,
    might: params.might,
    intellect: params.intellect,
    leadership: params.leadership,
    speed: params.speed,
    skillName: params.skillName,
    skillType: "PASSIVE",
    skillRate: 0.38,
    skillPower: 1.2,
    skillDesc: "성채 방어선을 지키며 적 공성 부대의 피해를 경감합니다.",
    portraitUrl: null,
    aptitudes: {
      CAVALRY: params.troopType === "CAVALRY" ? "S" : "A",
      SHIELD: params.troopType === "SHIELD" ? "S" : "A",
      ARCHER: params.troopType === "ARCHER" ? "S" : "A",
      SPEAR: params.troopType === "SPEAR" ? "S" : "A",
      SIEGE: params.troopType === "SIEGE" ? "S" : "B",
    },
  };
}

/**
 * 규칙 2 · 3 · 4: 상대 성 방어 전투 순서 큐 생성 (단일 진실 공급원)
 * - Stage 1 (최우선): 주둔 중인 상대 부대 + 상대의 동맹 지원 부대
 * - Stage 2 (2순위): 상대의 내성 수비병
 * - Stage 3 (3순위): 상대의 성내 대기 1~5부대
 */
export function buildEnemyCastleDefenseOrder(params: {
  readonly defenderPlayer: Pick<
    PlayerEntity,
    "id" | "nickname" | "homeQ" | "homeR" | "buildings" | "factionType" | "aiTier"
  >;
  /** 상대 성(2×2)에 주둔 중인 상대 부대 목록 */
  readonly garrisonedDefenderSquads?: ReadonlyArray<
    Pick<SquadEntity, "id" | "name" | "slotIndex" | "troopType" | "formation" | "troopsCount">
  >;
  /** 상대 성(2×2)에 주둔 중인 동맹 지원 부대 목록 */
  readonly alliedGarrisonSquads?: ReadonlyArray<{
    readonly id: string;
    readonly ownerNickname: string;
    readonly name: string;
    readonly troopType: TroopType;
    readonly formation?: FormationType;
    readonly troopsCount: number;
  }>;
  /** 상대 성내 대기 중인 1~5부대 목록 (없으면 AI/기본 방어 편성 1~5부대 자동 구성) */
  readonly defenderHomeSquads?: ReadonlyArray<
    Pick<SquadEntity, "id" | "name" | "slotIndex" | "troopType" | "formation" | "troopsCount" | "status">
  >;
  readonly allGenerals?: ReadonlyArray<GeneralEntity>;
}): ReadonlyArray<EnemyCastleDefenderWave> {
  const {
    defenderPlayer,
    garrisonedDefenderSquads = [],
    alliedGarrisonSquads = [],
    defenderHomeSquads,
    allGenerals = [],
  } = params;

  const waves: EnemyCastleDefenderWave[] = [];
  const castleLv = Math.max(1, defenderPlayer.buildings?.hall ?? 1);
  const pickGeneral = (seedIdx: number, fallbackName: string, troopType: TroopType): GeneralEntity => {
    if (allGenerals.length > 0) {
      const g = allGenerals[Math.abs(seedIdx) % allGenerals.length];
      if (g) return g;
    }
    return buildFallbackCastleGeneral({
      id: `castle-def-${defenderPlayer.id}-${seedIdx}`,
      name: fallbackName,
      rarity: Math.min(5, Math.max(3, Math.ceil(castleLv / 2))),
      might: 66 + Math.min(24, castleLv * 2),
      intellect: 62 + Math.min(20, castleLv * 2),
      leadership: 68 + Math.min(24, castleLv * 2),
      speed: 60 + Math.min(18, castleLv),
      skillName: "철벽 수성진",
      troopType,
    });
  };

  // [Stage 1] 최우선: 상대 성에 주둔 중인 상대 부대 + 동맹 지원 부대
  alliedGarrisonSquads
    .filter((sq) => sq.troopsCount >= 100)
    .forEach((sq, idx) => {
      waves.push({
        id: `stage1-ally-${sq.id}`,
        stage: "GARRISON_OR_ALLY",
        stageNumber: 1,
        stageTitle: "1단계 · 동맹 주둔 지원군",
        defenderName: `[동맹 주둔] ${sq.ownerNickname} · ${sq.name}`,
        troopType: sq.troopType,
        formation: sq.formation ?? "SQUARE_SHIELD",
        troops: Math.max(100, Math.round(sq.troopsCount)),
        generalLevel: Math.max(12, castleLv * 3 + 4),
        commanderGeneral: pickGeneral(idx + 11, `${sq.ownerNickname} 지원장`, sq.troopType),
        isAllyReinforcement: true,
      });
    });

  garrisonedDefenderSquads
    .filter((sq) => sq.troopsCount >= 100)
    .sort((a, b) => a.slotIndex - b.slotIndex)
    .forEach((sq, idx) => {
      waves.push({
        id: `stage1-garrison-${sq.id}`,
        stage: "GARRISON_OR_ALLY",
        stageNumber: 1,
        stageTitle: "1단계 · 상대 주둔군",
        defenderName: `[주둔군] ${defenderPlayer.nickname} · ${sq.name}`,
        troopType: sq.troopType,
        formation: sq.formation ?? "BALANCED",
        troops: Math.max(100, Math.round(sq.troopsCount)),
        generalLevel: Math.max(12, castleLv * 3 + 3),
        commanderGeneral: pickGeneral(idx + 3, `${defenderPlayer.nickname} 주둔장`, sq.troopType),
        squadSlotIndex: sq.slotIndex,
      });
    });

  // [Stage 2] 2순위: 상대의 내성 수비병(성방군)
  const innerGuardTroops = calculateInnerCastleGarrisonTroops(defenderPlayer);
  waves.push({
    id: `stage2-inner-guard-${defenderPlayer.id}`,
    stage: "INNER_CASTLE_GARRISON",
    stageNumber: 2,
    stageTitle: "2단계 · 내성 수비병",
    defenderName: `${defenderPlayer.nickname} 내성 수비병`,
    troopType: "SHIELD",
    formation: "SQUARE_SHIELD",
    troops: innerGuardTroops,
    generalLevel: Math.max(10, castleLv * 3),
    commanderGeneral: buildFallbackCastleGeneral({
      id: `inner-guard-${defenderPlayer.id}`,
      name: `${defenderPlayer.nickname} 성방 도위`,
      rarity: castleLv >= 7 ? 5 : 4,
      might: 68 + Math.min(20, castleLv * 2),
      intellect: 64 + Math.min(18, castleLv * 2),
      leadership: 74 + Math.min(20, castleLv * 2),
      speed: 58,
      skillName: "내성 수비진",
      troopType: "SHIELD",
    }),
  });

  // [Stage 3] 3순위: 상대의 1~5부대 (성내 대기 부대)
  if (defenderHomeSquads !== undefined) {
    defenderHomeSquads
      .filter(
        (sq) =>
          sq.slotIndex >= 1 &&
          sq.slotIndex <= 5 &&
          sq.troopsCount >= 100 &&
          sq.status === "IDLE"
      )
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .forEach((sq) => {
        waves.push({
          id: `stage3-squad-${sq.slotIndex}-${sq.id}`,
          stage: "DEFENDER_SQUADS_1_TO_5",
          stageNumber: 3,
          stageTitle: `3단계 · 상대 ${sq.slotIndex}부대`,
          defenderName: `${defenderPlayer.nickname} ${sq.slotIndex}부대 (${sq.name})`,
          troopType: sq.troopType,
          formation: sq.formation ?? "BALANCED",
          troops: Math.max(100, Math.round(sq.troopsCount)),
          generalLevel: Math.max(10, castleLv * 3 + Math.max(0, 5 - sq.slotIndex)),
          commanderGeneral: pickGeneral(
            sq.slotIndex * 7 + defenderPlayer.homeQ,
            `${defenderPlayer.nickname} ${sq.slotIndex}군 주장`,
            sq.troopType
          ),
          squadSlotIndex: sq.slotIndex,
        });
      });
  } else {
    // AI 군주 등 DB 부대 스냅샷이 없는 경우: 주성 레벨에 따라 1~5부대 성내 방어 편성 결정론적 구성
    const activeSlotCount = Math.min(
      5,
      Math.max(1, defenderPlayer.aiTier === "L1_EMPIRE" ? 5 : defenderPlayer.aiTier === "L2_WARLORD" ? 3 : Math.min(5, Math.ceil(castleLv / 2)))
    );
    const troopCycle: ReadonlyArray<TroopType> = ["CAVALRY", "SPEAR", "SHIELD", "ARCHER", "SIEGE"];
    for (let slot = 1; slot <= activeSlotCount; slot += 1) {
      const troopType = troopCycle[(slot - 1 + defenderPlayer.homeQ) % troopCycle.length] ?? "SHIELD";
      const slotTroops = Math.max(
        400,
        Math.round((900 + castleLv * 320) * (1 - (slot - 1) * 0.12))
      );
      waves.push({
        id: `stage3-ai-squad-${defenderPlayer.id}-${slot}`,
        stage: "DEFENDER_SQUADS_1_TO_5",
        stageNumber: 3,
        stageTitle: `3단계 · 상대 ${slot}부대`,
        defenderName: `${defenderPlayer.nickname} 제${slot}부대`,
        troopType,
        formation: "BALANCED",
        troops: slotTroops,
        generalLevel: Math.max(10, castleLv * 3 + Math.max(0, 4 - slot)),
        commanderGeneral: pickGeneral(
          slot * 13 + defenderPlayer.homeR,
          `${defenderPlayer.nickname} 제${slot}군 장수`,
          troopType
        ),
        squadSlotIndex: slot,
      });
    }
  }

  return waves;
}

/**
 * 상대 성 3단계 순차 연전 시뮬레이션 실행:
 * ① 주둔군·동맹군 → ② 내성 수비병 → ③ 상대 1~5부대
 * 어느 단계에서든 공격 부대가 패배하면 즉시 교전 중단!
 */
export function executeEnemyCastleAssaultSequence(params: {
  readonly seed: number;
  readonly attackerName: string;
  readonly attackerTroopType: TroopType;
  readonly attackerFormation: FormationType;
  readonly attackerPolicyCode?: PlayerEntity["policyCode"];
  readonly attackerMorale: number;
  readonly attackerOffenseMult?: number;
  readonly attackerDefenseMult?: number;
  readonly attackerSiegeMult?: number;
  readonly attackerInitialTroops: number;
  readonly attackerGenerals: Parameters<typeof simulateBattleWithV3>[0]["attacker"]["generals"];
  readonly defenderDefenseMult?: number;
  readonly waves: ReadonlyArray<EnemyCastleDefenderWave>;
}): EnemyCastleAssaultResult {
  const {
    seed,
    attackerName,
    attackerTroopType,
    attackerFormation,
    attackerPolicyCode,
    attackerMorale,
    attackerOffenseMult = 1,
    attackerDefenseMult = 1,
    attackerSiegeMult = 1,
    attackerInitialTroops,
    attackerGenerals,
    defenderDefenseMult = 1,
    waves,
  } = params;

  const hadStage1 = waves.some((w) => w.stage === "GARRISON_OR_ALLY");
  const waveOutcomes: EnemyCastleWaveOutcome[] = [];
  const allRounds: BattleSimResult["rounds"][number][] = [];

  let currentAttackerTroops = Math.max(1, Math.round(attackerInitialTroops));
  let totalAttackerLosses = 0;
  let totalDefenderLosses = 0;
  let totalSiegeDamage = 0;
  let totalMerit = 0;
  let finalOutcome: BattleOutcome = "VICTORY";
  let lastSim: BattleSimResult | null = null;
  let firstSim: BattleSimResult | null = null;

  for (let i = 0; i < waves.length; i += 1) {
    const wave = waves[i]!;
    if (currentAttackerTroops <= 0) {
      finalOutcome = "DEFEAT";
      break;
    }

    const waveSim = simulateBattleWithV3({
      seed: seed + i * 7919,
      isCitySiege: wave.stage === "INNER_CASTLE_GARRISON",
      isEarlySession: true,
      attacker: {
        name: attackerName,
        troopType: attackerTroopType,
        formation: attackerFormation,
        policyCode: attackerPolicyCode,
        morale: attackerMorale,
        externalOffenseMult: attackerOffenseMult,
        externalDefenseMult: attackerDefenseMult,
        externalSiegeMult: attackerSiegeMult,
        troops: currentAttackerTroops,
        generals: attackerGenerals,
      },
      defender: {
        name: wave.defenderName,
        troopType: wave.troopType,
        formation: wave.formation,
        morale: 100,
        externalDefenseMult: defenderDefenseMult,
        troops: wave.troops,
        generals: [
          {
            level: wave.generalLevel,
            general: wave.commanderGeneral,
          },
        ],
      },
    });

    if (!firstSim) firstSim = waveSim;
    lastSim = waveSim;

    const atkStart = currentAttackerTroops;
    const atkEnd = Math.max(0, waveSim.remainingAttackerTroops);
    const defEnd = Math.max(0, waveSim.remainingDefenderTroops);

    waveOutcomes.push({
      waveId: wave.id,
      stage: wave.stage,
      stageNumber: wave.stageNumber,
      defenderName: wave.defenderName,
      outcome: waveSim.outcome,
      attackerStartTroops: atkStart,
      attackerEndTroops: atkEnd,
      defenderStartTroops: wave.troops,
      defenderEndTroops: defEnd,
      attackerLosses: waveSim.attackerLosses,
      defenderLosses: waveSim.defenderLosses,
    });

    totalAttackerLosses += waveSim.attackerLosses;
    totalDefenderLosses += waveSim.defenderLosses;
    totalSiegeDamage += waveSim.siegeDamage;
    totalMerit += waveSim.telemetry.meritEarned ?? 0;
    allRounds.push(...waveSim.rounds);
    currentAttackerTroops = atkEnd;

    if (waveSim.outcome !== "VICTORY" || currentAttackerTroops <= 0) {
      finalOutcome = waveSim.outcome === "DRAW" ? "DRAW" : "DEFEAT";
      break;
    }
  }

  const stage1Waves = waves.filter((w) => w.stage === "GARRISON_OR_ALLY");
  const stage2Waves = waves.filter((w) => w.stage === "INNER_CASTLE_GARRISON");
  const stage3Waves = waves.filter((w) => w.stage === "DEFENDER_SQUADS_1_TO_5");

  const clearedStage1 =
    stage1Waves.length === 0 ||
    stage1Waves.every((w) =>
      waveOutcomes.some((o) => o.waveId === w.id && o.outcome === "VICTORY")
    );
  const clearedStage2 =
    stage2Waves.length === 0 ||
    stage2Waves.every((w) =>
      waveOutcomes.some((o) => o.waveId === w.id && o.outcome === "VICTORY")
    );
  const clearedStage3 =
    stage3Waves.length === 0 ||
    stage3Waves.every((w) =>
      waveOutcomes.some((o) => o.waveId === w.id && o.outcome === "VICTORY")
    );

  const stageTags: string[] = [];
  if (stage1Waves.length > 0) {
    stageTags.push(
      `①주둔·동맹군(${stage1Waves.length}부대) ${clearedStage1 ? "격파" : "저지됨"}`
    );
  }
  if (clearedStage1 && stage2Waves.length > 0) {
    stageTags.push(
      `②내성 수비병(${stage2Waves[0]!.troops.toLocaleString()}명) ${clearedStage2 ? "격파" : "저지됨"}`
    );
  }
  if (clearedStage1 && clearedStage2 && stage3Waves.length > 0) {
    const beaten3 = waveOutcomes.filter(
      (o) => o.stage === "DEFENDER_SQUADS_1_TO_5" && o.outcome === "VICTORY"
    ).length;
    stageTags.push(
      `③상대 1~${stage3Waves.length}부대(${beaten3}/${stage3Waves.length} 격파)`
    );
  }

  const summaryLine = `[상대 성 공성 순서] ${stageTags.join(" → ")} · 최종 ${
    finalOutcome === "VICTORY" ? "함락 성공" : finalOutcome === "DRAW" ? "교착" : "돌파 실패"
  }`;

  const totalDefenderInitial = waves.reduce((sum, w) => sum + w.troops, 0);
  const fallbackBattle: BattleSimResult = lastSim
    ? {
        ...lastSim,
        outcome: finalOutcome,
        attackerLosses: totalAttackerLosses,
        defenderLosses: totalDefenderLosses,
        remainingAttackerTroops: currentAttackerTroops,
        remainingDefenderTroops: Math.max(0, totalDefenderInitial - totalDefenderLosses),
        siegeDamage: finalOutcome === "VICTORY" ? Math.max(120, totalSiegeDamage) : Math.round(totalSiegeDamage * 0.25),
        rounds: allRounds,
        summary: `${summaryLine} | ${lastSim.summary}`,
        telemetry: {
          ...lastSim.telemetry,
          attacker: {
            ...(firstSim ?? lastSim).telemetry.attacker,
            initialTroops: Math.max(1, Math.round(attackerInitialTroops)),
            remainingTroops: currentAttackerTroops,
          },
          defender: {
            ...(firstSim ?? lastSim).telemetry.defender,
            initialTroops: totalDefenderInitial,
            remainingTroops: Math.max(0, totalDefenderInitial - totalDefenderLosses),
          },
          meritEarned: totalMerit,
        },
      }
    : simulateBattleWithV3({
        seed,
        isCitySiege: true,
        isEarlySession: true,
        attacker: {
          name: attackerName,
          troopType: attackerTroopType,
          formation: attackerFormation,
          policyCode: attackerPolicyCode,
          morale: attackerMorale,
          troops: currentAttackerTroops,
          generals: attackerGenerals,
        },
        defender: {
          name: "상대 성 수비대",
          troopType: "SHIELD",
          morale: 100,
          troops: 1,
          generals: [],
        },
      });

  return {
    outcome: finalOutcome,
    battle: fallbackBattle,
    waveOutcomes,
    hadStage1GarrisonOrAlly: hadStage1,
    clearedStage1GarrisonOrAlly: clearedStage1,
    clearedStage2InnerGuard: clearedStage2,
    clearedStage3Squads: clearedStage3,
    summaryLine,
  };
}

/**
 * 병종별 성벽/주성 공성 철거 배율 (정통 삼국지 SLG: 공성병기 최강 · 기병/궁병 취약)
 */
export function getSiegeDamageMultiplierForTroopType(troopType: TroopType): number {
  switch (troopType) {
    case "SIEGE":
      return 2.4;
    case "SHIELD":
      return 1.15;
    case "SPEAR":
      return 1.0;
    case "CAVALRY":
      return 0.75;
    case "ARCHER":
      return 0.65;
    default:
      return 1.0;
  }
}

/** 상대 주성(2×2) 성벽 최대 내구도 산출 (군왕전·성벽 레벨 + AI 티어) */
export function calculateEnemyCastleMaxDurability(
  defenderPlayer: Pick<PlayerEntity, "buildings" | "aiTier">
): number {
  const hallLv = Math.max(1, defenderPlayer.buildings?.hall ?? 1);
  const wallLv = Math.max(1, defenderPlayer.buildings?.wall ?? 1);
  const tierBonus =
    defenderPlayer.aiTier === "L1_EMPIRE"
      ? 1600
      : defenderPlayer.aiTier === "L2_WARLORD"
        ? 800
        : 0;
  return 1200 + hallLv * 300 + wallLv * 450 + tierBonus;
}

/** 주성 공성 1회 승리 시 예상 성벽 내구도 피해 */
export function estimateEnemyCastleSiegeDamage(params: {
  readonly troopType: TroopType;
  readonly remainingTroops: number;
  readonly siegeBonusMult?: number;
}): number {
  const troops = Math.max(0, Math.round(params.remainingTroops));
  if (troops <= 0) return 0;
  const troopMult = getSiegeDamageMultiplierForTroopType(params.troopType);
  const bonusMult = Math.max(0.5, params.siegeBonusMult ?? 1);
  const baseDamage = 180 + Math.sqrt(troops) * 14.5;
  return Math.max(90, Math.round(baseDamage * troopMult * bonusMult));
}

/** 상대 주성 함락 시 전리품 약탈 자원 & 보너스 전공 산출 */
export function calculateEnemyCastleFallRewards(
  defenderPlayer: Pick<PlayerEntity, "buildings" | "aiTier">
): {
  readonly food: number;
  readonly wood: number;
  readonly iron: number;
  readonly stone: number;
  readonly merit: number;
} {
  const hallLv = Math.max(1, defenderPlayer.buildings?.hall ?? 1);
  const tierMult =
    defenderPlayer.aiTier === "L1_EMPIRE"
      ? 1.8
      : defenderPlayer.aiTier === "L2_WARLORD"
        ? 1.35
        : 1.0;
  const base = Math.round((1800 + hallLv * 650) * tierMult);
  return {
    food: base,
    wood: base,
    iron: Math.round(base * 0.85),
    stone: Math.round(base * 0.95),
    merit: Math.round((600 + hallLv * 140) * tierMult),
  };
}

export interface EnemyCastleAssaultBriefing {
  readonly maxDurability: number;
  readonly innerGuardTroops: number;
  readonly estimatedStage3SquadCount: number;
  readonly estimatedSiegeDamage: number;
  readonly siegeMultiplier: number;
  readonly estimatedHitsToFall: number;
  readonly fallRewards: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
    readonly merit: number;
  };
  readonly recommendsSiegeUnit: boolean;
}

/** UI·엔진 공용 상대 주성 공성 브리핑 SSOT */
export function getEnemyCastleAssaultBriefing(params: {
  readonly defenderPlayer: Pick<PlayerEntity, "buildings" | "aiTier">;
  readonly activeSquadTroopType?: TroopType;
  readonly activeSquadTroops?: number;
  readonly siegeBonusMult?: number;
}): EnemyCastleAssaultBriefing {
  const maxDurability = calculateEnemyCastleMaxDurability(params.defenderPlayer);
  const innerGuardTroops = calculateInnerCastleGarrisonTroops(params.defenderPlayer);
  const hallLv = Math.max(1, params.defenderPlayer.buildings?.hall ?? 1);
  const estimatedStage3SquadCount = Math.min(
    5,
    Math.max(
      1,
      params.defenderPlayer.aiTier === "L1_EMPIRE"
        ? 5
        : params.defenderPlayer.aiTier === "L2_WARLORD"
          ? 3
          : Math.min(5, Math.ceil(hallLv / 2))
    )
  );
  const troopType = params.activeSquadTroopType ?? "SHIELD";
  const troops = params.activeSquadTroops ?? 3000;
  const siegeMultiplier = getSiegeDamageMultiplierForTroopType(troopType);
  const estimatedSiegeDamage = estimateEnemyCastleSiegeDamage({
    troopType,
    remainingTroops: troops,
    siegeBonusMult: params.siegeBonusMult,
  });
  const estimatedHitsToFall =
    estimatedSiegeDamage > 0 ? Math.max(1, Math.ceil(maxDurability / estimatedSiegeDamage)) : 99;
  const fallRewards = calculateEnemyCastleFallRewards(params.defenderPlayer);

  return {
    maxDurability,
    innerGuardTroops,
    estimatedStage3SquadCount,
    estimatedSiegeDamage,
    siegeMultiplier,
    estimatedHitsToFall,
    fallRewards,
    recommendsSiegeUnit: troopType !== "SIEGE" && estimatedHitsToFall >= 2,
  };
}

export interface ServerCastleFallMutationPlan {
  readonly fallenFootprintCoords: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly neutralizedSurroundingCoords: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly exilePlan: CastleFallExilePlan;
  readonly exileFootprintCoords: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly ruinUntilIso: string;
  readonly lootBlockedByCooldown: boolean;
  readonly defenderRestoredReserveTroops: number;
  readonly fallRewards: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
    readonly merit: number;
  };
  readonly reportSummarySuffix: string;
}

/**
 * 서버·게스트 공용 상대 주성(2×2) 함락 영속화 계획 SSOT
 * - 함락 2×2 풋프린트 공격자 귀속(15분 폐허·승리 깃발) + 반경 3칸 패배자 영토 중립화
 * - 패배 군주 외곽 안전지대 자동 천도 + 60분 보호막 + 예비병 50% 복구(내성·장수·원거리 자원지 보존)
 * - 동일 대상 24시간 약탈/전공 어뷰징 제한
 */
export function buildServerCastleFallMutationPlan(params: {
  readonly defender: Pick<PlayerEntity, "id" | "nickname" | "homeQ" | "homeR" | "buildings" | "aiTier"> & {
    readonly reserveTroops?: number;
  };
  readonly attackerPlayerId: string;
  readonly attackerAllianceId: string | null;
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "terrain" | "ownerPlayerId" | "cityId">>;
  readonly cities: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR">>;
  readonly players: ReadonlyArray<Pick<PlayerEntity, "id" | "homeQ" | "homeR">>;
  readonly lastLootedAtMs?: number | null;
  readonly nowMs: number;
}): ServerCastleFallMutationPlan {
  const {
    defender,
    attackerPlayerId,
    attackerAllianceId,
    tiles,
    cities,
    players,
    lastLootedAtMs = null,
    nowMs,
  } = params;
  const fallenFootprintCoords = getMainCastleFootprintCoords(defender.homeQ, defender.homeR);
  const neutralizedSurroundingCoords = findSurroundingTilesToNeutralize({
    oldHomeQ: defender.homeQ,
    oldHomeR: defender.homeR,
    defenderId: defender.id,
    tiles,
  });
  const baseRewards = calculateEnemyCastleFallRewards(defender);
  const { rewards: fallRewards, lootBlockedByCooldown } = applyCastleFallLootCooldown({
    baseRewards,
    lastLootedAtMs,
    nowMs,
  });
  const exilePlan = resolveCastleFallAndExile({
    defender: {
      id: defender.id,
      nickname: defender.nickname,
      homeQ: defender.homeQ,
      homeR: defender.homeR,
      mainHallLevel: defender.buildings?.hall ?? 1,
    },
    attackerPlayerId,
    attackerAllianceId,
    tiles,
    cities,
    players,
    nowMs,
  });
  const exileFootprintCoords =
    exilePlan.status === "CAPTIVE_AND_EXILED" && exilePlan.exileCoord
      ? getMainCastleFootprintCoords(exilePlan.exileCoord.q, exilePlan.exileCoord.r)
      : [];
  const defenderRestoredReserveTroops = calculateExileRestoredReserveTroops({
    currentReserveTroops: defender.reserveTroops,
  });

  const neutralizeTag =
    neutralizedSurroundingCoords.length > 0
      ? ` · 주변 영토 ${neutralizedSurroundingCoords.length}칸 중립화`
      : "";
  const rewardTag = lootBlockedByCooldown
    ? "동일 대상 24시간 약탈 쿨타임 적용(전술 점령만 반영)"
    : `전리품 식/목+${fallRewards.food.toLocaleString()}·철+${fallRewards.iron.toLocaleString()}·석+${fallRewards.stone.toLocaleString()}·전공+${fallRewards.merit.toLocaleString()}`;
  const reportSummarySuffix = ` | [주성 함락] ${exilePlan.summary}${neutralizeTag} | ${rewardTag}`;

  return {
    fallenFootprintCoords,
    neutralizedSurroundingCoords,
    exilePlan,
    exileFootprintCoords,
    ruinUntilIso: exilePlan.ruinUntilIso,
    lootBlockedByCooldown,
    defenderRestoredReserveTroops,
    fallRewards,
    reportSummarySuffix,
  };
}
