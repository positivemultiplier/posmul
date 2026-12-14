import type {
  BattleOutcome,
  BattleReportEntity,
  GeneralEntity,
  HexTileEntity,
  PlayerGeneralEntity,
} from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";
import type { TroopType } from "../value-objects/troop-type";
import { analyzeBattleReport, type BattleReportAnalytics } from "./battle-analytics.service";
import { simulateBattle } from "./battle-simulator.service";
import { computeSiegeFatigueMultiplier } from "./combat-v2-engine";
import { calculateWoundedRecovery } from "./morale-and-wounded";
import type { FormationType } from "./synergy-and-formation";

/** 타일 위 주둔 큐(Garrison Stack)에 쌓이는 개별 부대 (유저 연맹 부대 & AI 군벌 부대 통합 모델) */
export interface GarrisonStackUnit {
  readonly id: string;
  readonly factionName: string;
  readonly squadName: string;
  readonly commanderName: string;
  readonly commanderCode: string;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly maxTroops: number;
  readonly currentTroops: number;
  readonly level: number;
  readonly equippedTactics: ReadonlyArray<string>;
  readonly general: GeneralEntity;
  readonly viceGenerals?: ReadonlyArray<GeneralEntity>;
  readonly homeQ: number;
  readonly homeR: number;
  readonly status: "GARRISONED" | "SENT_HOME";
}

export interface TileGarrisonStack {
  readonly q: number;
  readonly r: number;
  readonly label: string;
  readonly factionName: string;
  readonly units: ReadonlyArray<GarrisonStackUnit>;
  readonly spawnedAt: string;
}

/** 연참 파밍 방지: 자기 전력(병력) 40% 미만 적 부대 격파는 연참 카운트에서 제외 */
export const MIN_STREAK_POWER_RATIO = 0.4;

/** 무훈 임계치: 이 무훈 이상 달성 시 천하무쌍 연출 발동 */
export const MUSOU_MERIT_THRESHOLD = 3000;

export function isEligibleForKillStreak(attackerTroops: number, enemyTroops: number): boolean {
  if (attackerTroops <= 0 || enemyTroops <= 0) return false;
  return enemyTroops >= attackerTroops * MIN_STREAK_POWER_RATIO;
}

export interface BreakthroughBoutResult {
  readonly boutIndex: number;
  readonly enemyUnitId: string;
  readonly enemySquadName: string;
  readonly enemyCommanderName: string;
  readonly enemyFactionName: string;
  readonly enemyTroopsBefore: number;
  readonly enemyTroopsAfter: number;
  readonly attackerTroopsBefore: number;
  readonly attackerTroopsAfter: number;
  readonly fatigueMultiplier: number;
  readonly outcome: BattleOutcome;
  readonly enemySentHome: boolean;
  readonly streakEligible: boolean;
  readonly report: BattleReportEntity;
  readonly analytics: BattleReportAnalytics;
}

export interface GarrisonBreakthroughResult {
  readonly q: number;
  readonly r: number;
  readonly squadName: string;
  readonly streakCount: number;
  readonly streakTitle: string;
  readonly enemiesSentHomeCount: number;
  readonly remainingEnemyCount: number;
  readonly fullyCleared: boolean;
  readonly initialAttackerTroops: number;
  readonly finalAttackerTroops: number;
  readonly totalAttackerLosses: number;
  readonly woundedRecovered: number;
  readonly totalEnemyKilled: number;
  readonly meritEarned: number;
  readonly bouts: ReadonlyArray<BreakthroughBoutResult>;
  readonly updatedStack: TileGarrisonStack | null;
}

function makeAiGeneral(
  code: string,
  name: string,
  faction: GeneralEntity["faction"],
  might: number,
  intellect: number,
  leadership: number,
  speed: number,
  skillName: string,
  skillType: GeneralEntity["skillType"],
  skillRate: number,
  skillPower: number,
  bestTroop: TroopType
): GeneralEntity {
  return {
    id: `garrison-ai-${code}`,
    code,
    name,
    faction,
    rarity: 5,
    might,
    intellect,
    leadership,
    speed,
    skillName,
    skillType,
    skillRate,
    skillPower,
    skillDesc: `${name}의 전선 주둔 수비 전법`,
    portraitUrl: null,
    aptitudes: {
      CAVALRY: bestTroop === "CAVALRY" ? "S" : "A",
      SHIELD: bestTroop === "SHIELD" ? "S" : "A",
      ARCHER: bestTroop === "ARCHER" ? "S" : "A",
      SPEAR: bestTroop === "SPEAR" ? "S" : "A",
      SIEGE: "B",
    },
  };
}

/**
 * 솔로 테스트 & 인원 보정 AI용 정통 5부대 주둔 방어선 생성기
 * - 선봉(약) → 중군(중) → 핵심 주력(강) 순서로 5부대가 쌓여,
 *   내 정예 1부대가 2~5연참으로 적 부대를 줄줄이 본성으로 돌려보내는 SLG 핵심 손맛을 제공!
 */
export function createAiGarrisonDefenseStack(params: {
  readonly q: number;
  readonly r: number;
  readonly difficulty?: "STANDARD" | "ELITE";
  readonly factionName?: string;
}): TileGarrisonStack {
  const isElite = params.difficulty === "ELITE";
  const mult = isElite ? 1.35 : 1.0;
  const factionName = params.factionName ?? (isElite ? "조조 · 중원 정예 주둔군" : "AI 위·오 연합 주둔 방어선");

  const specs: ReadonlyArray<{
    readonly squadName: string;
    readonly faction: string;
    readonly troopType: TroopType;
    readonly formation: FormationType;
    readonly troops: number;
    readonly level: number;
    readonly tactics: readonly string[];
    readonly general: GeneralEntity;
    readonly viceGenerals: readonly GeneralEntity[];
    readonly homeQ: number;
    readonly homeR: number;
  }> = [
    {
      squadName: "제1선봉 척후대",
      faction: "AI 위군",
      troopType: "SPEAR",
      formation: "BALANCED",
      troops: Math.round(920 * mult),
      level: isElite ? 13 : 8,
      tactics: ["결사 돌진"],
      general: makeAiGeneral("XIAHOU_DUN", "하후돈", "WEI", 82, 56, 80, 72, "강열 반격", "PASSIVE", 0.34, 1.18, "SPEAR"),
      viceGenerals: [
        makeAiGeneral("XU_CHU", "허저", "WEI", 80, 38, 76, 65, "호치 돌격", "ACTIVE", 0.3, 1.15, "SPEAR"),
        makeAiGeneral("CAO_REN", "조인", "WEI", 74, 62, 82, 62, "팔문 철벽", "COMMAND", 0.32, 1.12, "SPEAR"),
      ],
      homeQ: 24,
      homeR: 12,
    },
    {
      squadName: "제2수비 기병대",
      faction: "AI 위군",
      troopType: "CAVALRY",
      formation: "FISH_SCALE",
      troops: Math.round(1100 * mult),
      level: isElite ? 14 : 9,
      tactics: ["합비 돌격진"],
      general: makeAiGeneral("ZHANG_LIAO", "장료", "WEI", 86, 70, 82, 83, "합비 야습", "ACTIVE", 0.38, 1.22, "CAVALRY"),
      viceGenerals: [
        makeAiGeneral("GUO_JIA", "곽가", "WEI", 42, 86, 70, 76, "십승십패", "COMMAND", 0.34, 1.15, "CAVALRY"),
        makeAiGeneral("DIAN_WEI", "전위", "WEI", 84, 34, 78, 70, "고지 악래", "PASSIVE", 0.32, 1.16, "CAVALRY"),
      ],
      homeQ: 24,
      homeR: 12,
    },
    {
      squadName: "제3화공 궁병대",
      faction: "AI 오군",
      troopType: "ARCHER",
      formation: "CRANE_WING",
      troops: Math.round(1250 * mult),
      level: isElite ? 15 : 10,
      tactics: ["적벽 동남풍"],
      general: makeAiGeneral("ZHOU_YU", "주유", "WU", 68, 89, 84, 80, "적벽 화공", "ACTIVE", 0.4, 1.25, "ARCHER"),
      viceGenerals: [
        makeAiGeneral("LU_XUN", "육손", "WU", 64, 88, 80, 78, "이릉 연화", "ACTIVE", 0.36, 1.2, "ARCHER"),
        makeAiGeneral("HUANG_GAI", "황개", "WU", 78, 62, 80, 70, "고육 화선", "ACTIVE", 0.34, 1.16, "ARCHER"),
      ],
      homeQ: 28,
      homeR: 28,
    },
    {
      squadName: "제4철벽 방패진",
      faction: "AI 위군",
      troopType: "SHIELD",
      formation: "SQUARE_SHIELD",
      troops: Math.round(1400 * mult),
      level: isElite ? 16 : 11,
      tactics: ["제왕 어영진"],
      general: makeAiGeneral("CAO_CAO", "조조", "WEI", 74, 86, 90, 78, "난세의 간웅", "COMMAND", 0.42, 1.22, "SHIELD"),
      viceGenerals: [
        makeAiGeneral("SIMA_YI", "사마의", "WEI", 60, 90, 84, 75, "응시 낭고", "PASSIVE", 0.38, 1.2, "SHIELD"),
        makeAiGeneral("CAO_REN", "조인", "WEI", 76, 64, 84, 66, "팔문 철벽", "COMMAND", 0.34, 1.14, "SHIELD"),
      ],
      homeQ: 24,
      homeR: 12,
    },
    {
      squadName: "제5결전 비장군",
      faction: "AI 군웅",
      troopType: "CAVALRY",
      formation: "FISH_SCALE",
      troops: Math.round(1580 * mult),
      level: isElite ? 17 : 12,
      tactics: ["천군돌파", "일기당천"],
      general: makeAiGeneral("LU_BU", "여포", "QUN", 94, 36, 82, 90, "천하무쌍", "ACTIVE", 0.44, 1.32, "CAVALRY"),
      viceGenerals: [
        makeAiGeneral("DIAO_CHAN", "초선", "QUN", 40, 82, 68, 84, "폐월 연환", "ACTIVE", 0.36, 1.15, "CAVALRY"),
        makeAiGeneral("CHEN_GONG", "진궁", "QUN", 50, 84, 74, 76, "지모 보좌", "COMMAND", 0.34, 1.14, "CAVALRY"),
      ],
      homeQ: 20,
      homeR: 15,
    },
  ];

  return {
    q: params.q,
    r: params.r,
    label: isElite ? "정예 5부대 주둔 방어선" : "적 5부대 주둔 방어선",
    factionName,
    spawnedAt: new Date().toISOString(),
    units: specs.map((s, idx) => ({
      id: `gstk-${params.q}-${params.r}-${idx + 1}-${s.general.code}`,
      factionName: s.faction,
      squadName: s.squadName,
      commanderName: s.general.name,
      commanderCode: s.general.code,
      troopType: s.troopType,
      formation: s.formation,
      maxTroops: s.troops,
      currentTroops: s.troops,
      level: s.level,
      equippedTactics: s.tactics,
      general: s.general,
      viceGenerals: s.viceGenerals,
      homeQ: s.homeQ,
      homeR: s.homeR,
      status: "GARRISONED",
    })),
  };
}

/** 내 본성/영토 근처에서 적 주둔 방어선(5부대)을 배치할 최적의 전선 요충지 타일 탐색 */
export function findBestFrontlineGarrisonCoord(params: {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly myPlayerId: string;
  readonly homeQ: number;
  readonly homeR: number;
}): { readonly q: number; readonly r: number } | null {
  const home = new HexCoord(params.homeQ, params.homeR);
  const myKeys = new Set(
    params.tiles.filter((t) => t.ownerPlayerId === params.myPlayerId).map((t) => `${t.q},${t.r}`)
  );

  // 1순위: 내 영토 바로 바깥에 맞닿아 있는 비-산맥·비-강·비-성채 타일 (즉시 돌격 가능!)
  const candidates: Array<{ q: number; r: number; dist: number }> = [];
  for (const t of params.tiles) {
    if (t.ownerPlayerId === params.myPlayerId) continue;
    if (t.terrain === "MOUNTAIN" || t.terrain === "RIVER" || t.terrain === "CITY" || t.cityId) continue;
    const coord = new HexCoord(t.q, t.r);
    const dist = home.distanceTo(coord);
    if (dist < 2 || dist > 9) continue;
    const adjacentToMe = coord.neighbors().some((n) => myKeys.has(n.key()));
    if (adjacentToMe) {
      candidates.push({ q: t.q, r: t.r, dist });
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);
  if (candidates[0]) return { q: candidates[0].q, r: candidates[0].r };

  // 2순위: 본성 반경 2~4칸 내 일반 평야/자원지
  for (const t of params.tiles) {
    if (t.terrain === "MOUNTAIN" || t.terrain === "RIVER" || t.terrain === "CITY" || t.cityId) continue;
    const dist = home.distanceTo(new HexCoord(t.q, t.r));
    if (dist >= 2 && dist <= 4) return { q: t.q, r: t.r };
  }
  return null;
}

export function getStreakTitle(streak: number, fullyCleared: boolean): string {
  if (fullyCleared && streak >= 5) return "🔥 천하무쌍 올킬! (5연참 완파)";
  if (streak >= 5) return "🔥 천하무쌍! 5연참 돌파";
  if (streak === 4) return "⚡ 파죽지세! 4연참 돌파";
  if (streak === 3) return "⚔️ 일기당천! 3연참 돌파";
  if (streak === 2) return "💥 연전연승! 2연참 돌파";
  if (streak === 1) return "✓ 선봉 1부대 격파 · 본성 귀환!";
  return "전선 교착 · 후속 부대 투입 필요";
}

/**
 * 정통 SLG 주둔 스택 연참 돌파(Multi-Chain Breakthrough) 시뮬레이터
 * - 내 1부대가 잔여 병력 그대로 + 연전 피로도를 안고 적 주둔 부대들과 연속 교전!
 * - 격파된 적 부대는 즉시 'SENT_HOME (본성 강제 귀환)' 처리, 남은 적 부대는 깎인 병력 그대로 타일에 잔존!
 */
export function simulateGarrisonBreakthrough(params: {
  readonly stack: TileGarrisonStack;
  readonly squadName: string;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly troops: number;
  readonly myMembers: ReadonlyArray<PlayerGeneralEntity>;
  readonly seed?: number;
}): GarrisonBreakthroughResult {
  const initialTroops = Math.max(200, Math.floor(params.troops));
  let curAttackerTroops = initialTroops;
  let consecutiveWins = 0;
  let totalEnemyKilled = 0;
  let enemiesSentHomeCount = 0;
  const baseSeed = params.seed ?? (Date.now() & 0xfffffff);

  const attackerGenerals = params.myMembers.map((pg) => ({
    level: pg.level,
    bonusMight: pg.bonusMight,
    bonusIntellect: pg.bonusIntellect,
    bonusLeadership: pg.bonusLeadership,
    bonusSpeed: pg.bonusSpeed,
    isAwakened: pg.isAwakened,
    tacticLevel: pg.tacticLevel,
    equippedTactics: [pg.equippedTactic1, pg.equippedTactic2].filter(
      (t): t is string => Boolean(t)
    ),
    equipmentCodes: [pg.weaponCode, pg.mountCode, pg.bookCode].filter(
      (c): c is string => Boolean(c)
    ),
    general: pg.general,
  }));

  const bouts: BreakthroughBoutResult[] = [];
  const nextUnits: GarrisonStackUnit[] = params.stack.units.map((u) => ({ ...u }));

  for (let i = 0; i < nextUnits.length; i++) {
    const enemy = nextUnits[i]!;
    if (enemy.status !== "GARRISONED" || enemy.currentTroops <= 0) continue;
    if (curAttackerTroops < 100) break;

    const fatigueMult = computeSiegeFatigueMultiplier(consecutiveWins);
    const atkBefore = curAttackerTroops;
    const defBefore = enemy.currentTroops;

    const sim = simulateBattle({
      seed: baseSeed + i * 3571,
      isCitySiege: false,
      attacker: {
        name: params.squadName,
        troopType: params.troopType,
        formation: params.formation,
        externalOffenseMult: fatigueMult,
        externalDefenseMult: fatigueMult,
        troops: atkBefore,
        generals: attackerGenerals,
      },
      defender: {
        name: `${enemy.factionName} ${enemy.squadName}`,
        troopType: enemy.troopType,
        formation: enemy.formation,
        troops: defBefore,
        generals: [
          {
            level: enemy.level,
            equippedTactics: enemy.equippedTactics,
            general: enemy.general,
          },
          ...(enemy.viceGenerals ?? []).map((vg) => ({
            level: Math.max(1, enemy.level - 2),
            general: vg,
          })),
        ],
      },
    });

    const sentHome = sim.outcome === "VICTORY" || sim.remainingDefenderTroops < 80;
    const enemyAfter = sentHome ? 0 : Math.max(0, sim.remainingDefenderTroops);
    const streakEligible = isEligibleForKillStreak(atkBefore, defBefore);
    curAttackerTroops = Math.max(0, sim.remainingAttackerTroops);
    totalEnemyKilled += Math.max(0, defBefore - enemyAfter);

    if (sentHome) {
      if (streakEligible) {
        consecutiveWins += 1;
      }
      enemiesSentHomeCount += 1;
      nextUnits[i] = { ...enemy, currentTroops: 0, status: "SENT_HOME" };
    } else {
      nextUnits[i] = { ...enemy, currentTroops: enemyAfter, status: "GARRISONED" };
    }

    const report: BattleReportEntity = {
      id: `brk-${params.stack.q}-${params.stack.r}-${i + 1}-${baseSeed}`,
      attackerPlayerId: "me",
      defenderPlayerId: enemy.id,
      targetQ: params.stack.q,
      targetR: params.stack.r,
      cityId: null,
      outcome: sentHome ? "VICTORY" : sim.outcome,
      attackerLosses: Math.max(0, atkBefore - curAttackerTroops),
      defenderLosses: Math.max(0, defBefore - enemyAfter),
      siegeDamage: 0,
      rounds: sim.rounds,
      summary: `[${i + 1}차전 vs ${enemy.commanderName}] ${sentHome ? "격파! 본성 강제 귀환!" : sim.summary}`,
      telemetry: sim.telemetry,
      createdAt: new Date().toISOString(),
    };

    bouts.push({
      boutIndex: bouts.length + 1,
      enemyUnitId: enemy.id,
      enemySquadName: enemy.squadName,
      enemyCommanderName: enemy.commanderName,
      enemyFactionName: enemy.factionName,
      enemyTroopsBefore: defBefore,
      enemyTroopsAfter: enemyAfter,
      attackerTroopsBefore: atkBefore,
      attackerTroopsAfter: curAttackerTroops,
      fatigueMultiplier: fatigueMult,
      outcome: sentHome ? "VICTORY" : sim.outcome,
      enemySentHome: sentHome,
      streakEligible,
      report,
      analytics: analyzeBattleReport(report),
    });

    // 패배하거나 무승부(적을 집으로 못 보냄)면 연참 종료!
    if (!sentHome || curAttackerTroops < 100) {
      break;
    }
  }

  const remainingEnemyCount = nextUnits.filter(
    (u) => u.status === "GARRISONED" && u.currentTroops > 0
  ).length;
  const fullyCleared = remainingEnemyCount === 0;
  const totalAttackerLosses = Math.max(0, initialTroops - curAttackerTroops);
  const woundedRecovered = calculateWoundedRecovery(totalAttackerLosses);
  const meritEarned = enemiesSentHomeCount * 350 + Math.round(totalEnemyKilled * 0.25) + (fullyCleared ? 1000 : 0);

  return {
    q: params.stack.q,
    r: params.stack.r,
    squadName: params.squadName,
    streakCount: consecutiveWins,
    streakTitle: getStreakTitle(consecutiveWins, fullyCleared),
    enemiesSentHomeCount,
    remainingEnemyCount,
    fullyCleared,
    initialAttackerTroops: initialTroops,
    finalAttackerTroops: curAttackerTroops,
    totalAttackerLosses,
    woundedRecovered,
    totalEnemyKilled,
    meritEarned,
    bouts,
    updatedStack: fullyCleared ? null : { ...params.stack, units: nextUnits },
  };
}
