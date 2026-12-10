import type {
  BattleReportEntity,
  GeneralEntity,
  PlayerGeneralEntity,
} from "../entities/game-models";
import type { TroopType } from "../value-objects/troop-type";
import { analyzeBattleReport, type BattleReportAnalytics } from "./battle-analytics.service";
import { simulateBattle } from "./battle-simulator.service";
import type { FormationType } from "./synergy-and-formation";

export interface MetaSparOpponent {
  readonly id: string;
  readonly title: string;
  readonly archetype: "FIRE" | "BURST" | "CONTROL" | "SUSTAIN";
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly summary: string;
  readonly counterHint: string;
  readonly members: ReadonlyArray<{
    readonly level: number;
    readonly equippedTactics: readonly string[];
    readonly general: GeneralEntity;
  }>;
}

function mockMetaHero(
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
  skillDesc: string,
  bestTroop: TroopType
): GeneralEntity {
  return {
    id: `meta-${code}`,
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
    skillDesc,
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

/** 4대 정통 삼국지 가위바위보 메타 모의전 강적 프리셋 */
export const META_SPAR_OPPONENTS: ReadonlyArray<MetaSparOpponent> = [
  {
    id: "meta-red-cliff-fire",
    title: "🔥 강동 적벽 화공덱",
    archetype: "FIRE",
    troopType: "ARCHER",
    formation: "CRANE_WING",
    summary: "주유·장각·원소의 연소 중첩 + [적벽 동남풍] 화공 극폭발 지력 덱",
    counterHint: "정화([단기 호주행]·[도원 인덕령]) 또는 고속 기병 선공으로 화공 시동을 끊으세요!",
    members: [
      {
        level: 15,
        equippedTactics: ["적벽 동남풍", "맹렬한 화염"],
        general: mockMetaHero("ZHOU_YU", "주유", "WU", 72, 97, 90, 86, "적벽 화공", "ACTIVE", 0.52, 1.42, "연소 광역 화공", "ARCHER"),
      },
      {
        level: 15,
        equippedTactics: ["황천 뇌법", "사세 화공진"],
        general: mockMetaHero("ZHANG_JIAO", "장각", "QUN", 55, 95, 82, 74, "황천 뇌화", "ACTIVE", 0.48, 1.38, "연소 대상 뇌격 기절", "ARCHER"),
      },
      {
        level: 14,
        equippedTactics: ["사세 화공진", "용맹한 삼군"],
        general: mockMetaHero("YUAN_SHAO", "원소", "QUN", 78, 80, 88, 72, "사세 연합궁", "COMMAND", 0.55, 1.25, "아군 화살비 연소 지원", "ARCHER"),
      },
    ],
  },
  {
    id: "meta-lubu-burst",
    title: "⚡ 천하무쌍 연격 폭딜덱",
    archetype: "BURST",
    troopType: "CAVALRY",
    formation: "FISH_SCALE",
    summary: "여포·장료·손상향의 고속 기병 선공 + [천군돌파]·[일기당천] 초반 폭딜 덱",
    counterHint: "창병 상성(+20%) + 무장해제([청룡 단절참]·[병기 파괴])로 평타 추격을 봉쇄하세요!",
    members: [
      {
        level: 15,
        equippedTactics: ["천군돌파", "일기당천"],
        general: mockMetaHero("LU_BU", "여포", "QUN", 100, 38, 86, 94, "천하무쌍", "ACTIVE", 0.5, 1.5, "방천화극 연격 돌파", "CAVALRY"),
      },
      {
        level: 15,
        equippedTactics: ["합비 돌격진", "결사 돌진"],
        general: mockMetaHero("ZHANG_LIAO", "장료", "WEI", 93, 78, 89, 91, "합비 야습", "ACTIVE", 0.48, 1.36, "적 주장 기습 위협", "CAVALRY"),
      },
      {
        level: 14,
        equippedTactics: ["적시의 행동", "일기당천"],
        general: mockMetaHero("SUN_SHANGXIANG", "손상향", "WU", 88, 72, 76, 90, "궁요희의 선봉", "ACTIVE", 0.46, 1.32, "고속 선제 강궁", "CAVALRY"),
      },
    ],
  },
  {
    id: "meta-zhuge-control",
    title: "🧠 와룡·사마 제어 반격덱",
    archetype: "CONTROL",
    troopType: "SPEAR",
    formation: "BALANCED",
    summary: "제갈량·사마의·초선의 침묵·혼란 제어 + [응시 후발계] 후반 역전 책략 덱",
    counterHint: "패시브/지휘 위주 편성이나 [단기 호주행] 정화로 제어기를 풀면 주도권을 잡습니다!",
    members: [
      {
        level: 15,
        equippedTactics: ["와룡 기문진", "심연의 잠룡"],
        general: mockMetaHero("ZHUGE_LIANG", "제갈량", "SHU", 48, 100, 92, 82, "신기묘산", "COMMAND", 0.55, 1.4, "적 액티브 견제 반격", "SPEAR"),
      },
      {
        level: 15,
        equippedTactics: ["응시 후발계", "끝없는 대응"],
        general: mockMetaHero("SIMA_YI", "사마의", "WEI", 62, 98, 94, 78, "낭고지상", "COMMAND", 0.54, 1.38, "후반 책략 폭발", "SPEAR"),
      },
      {
        level: 14,
        equippedTactics: ["연환 기책", "음양 조화"],
        general: mockMetaHero("DIAO_CHAN", "초선", "QUN", 40, 88, 72, 88, "연환 폐월", "ACTIVE", 0.5, 1.28, "적 2인 혼란·침묵", "SPEAR"),
      },
    ],
  },
  {
    id: "meta-monarchs-sustain",
    title: "🛡️ 삼국 군주 철벽 유지덱",
    archetype: "SUSTAIN",
    troopType: "SHIELD",
    formation: "SQUARE_SHIELD",
    summary: "조조·유비·손권 3군주 영구 코어 + 보호막·지속 치유 철벽 버티기 덱",
    counterHint: "출혈([폭정 철혈령]·[군자의 복수] 치유 -35%) + 파어 관통([장판 파진성])으로 철벽을 뚫으세요!",
    members: [
      {
        level: 15,
        equippedTactics: ["제왕 어영진", "난공불락"],
        general: mockMetaHero("CAO_CAO", "조조", "WEI", 78, 92, 96, 84, "난세의 간웅", "COMMAND", 0.6, 1.32, "아군 피감 + 적 허약", "SHIELD"),
      },
      {
        level: 15,
        equippedTactics: ["도원 인덕령", "음양 조화"],
        general: mockMetaHero("LIU_BEI", "유비", "SHU", 74, 84, 92, 76, "인덕의 깃발", "COMMAND", 0.62, 1.35, "매 턴 부대 회복·정화", "SHIELD"),
      },
      {
        level: 14,
        equippedTactics: ["강동 제형술", "선봉의 사수"],
        general: mockMetaHero("SUN_QUAN", "손권", "WU", 76, 86, 90, 82, "좌단 동남", "COMMAND", 0.58, 1.3, "연격·파어 공수 균형", "SHIELD"),
      },
    ],
  },
];

export interface TacticalSparResult {
  readonly report: BattleReportEntity;
  readonly analytics: BattleReportAnalytics;
  readonly winRate10: number;
  readonly wins10: number;
  readonly draws10: number;
  readonly losses10: number;
  readonly avgComboCount: number;
}

/**
 * 병력 소모 0 · 대기시간 0초 즉시 전술 모의전(1회 리플레이 + 10회 통계 승률) 실행
 */
export function runTacticalSparBattle(params: {
  readonly squadName: string;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly troops: number;
  readonly myMembers: ReadonlyArray<PlayerGeneralEntity>;
  readonly opponent: MetaSparOpponent;
  readonly seed?: number;
}): TacticalSparResult {
  const safeTroops = Math.max(1500, params.troops || 3000);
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

  const runOnce = (seed: number) =>
    simulateBattle({
      seed,
      isCitySiege: false,
      attacker: {
        name: params.squadName,
        troopType: params.troopType,
        formation: params.formation,
        troops: safeTroops,
        generals: attackerGenerals,
      },
      defender: {
        name: params.opponent.title,
        troopType: params.opponent.troopType,
        formation: params.opponent.formation,
        troops: safeTroops,
        generals: params.opponent.members.map((m) => ({
          level: m.level,
          equippedTactics: [...m.equippedTactics],
          general: m.general,
        })),
      },
    });

  const primary = runOnce(baseSeed);
  let wins10 = 0;
  let draws10 = 0;
  let losses10 = 0;
  let totalCombos10 = 0;

  for (let i = 0; i < 10; i++) {
    const res = i === 0 ? primary : runOnce(baseSeed + i * 7919);
    if (res.outcome === "VICTORY") wins10 += 1;
    else if (res.outcome === "DRAW") draws10 += 1;
    else losses10 += 1;
    totalCombos10 += res.rounds.filter(
      (r) => r.actor === "ATTACKER" && Boolean(r.comboLabel || r.isKeyTacticCombo)
    ).length;
  }

  const report: BattleReportEntity = {
    id: `spar-${params.opponent.id}-${baseSeed}`,
    attackerPlayerId: "spar-me",
    defenderPlayerId: params.opponent.id,
    targetQ: 20,
    targetR: 20,
    cityId: null,
    outcome: primary.outcome,
    attackerLosses: primary.attackerLosses,
    defenderLosses: primary.defenderLosses,
    siegeDamage: 0,
    rounds: primary.rounds,
    summary: `[모의전 vs ${params.opponent.title}] ${primary.summary}`,
    telemetry: primary.telemetry,
    createdAt: new Date().toISOString(),
  };

  return {
    report,
    analytics: analyzeBattleReport(report),
    winRate10: Math.round((wins10 / 10) * 100),
    wins10,
    draws10,
    losses10,
    avgComboCount: Number((totalCombos10 / 10).toFixed(1)),
  };
}
