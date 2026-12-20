import type { GeneralEntity, PlayerGeneralEntity } from "../entities/game-models";
import {
  evaluateMetaSharePenalty,
  recommendStrategistDecks,
  SEASON_META_COUNTER_CATALOG,
} from "../services/ai-strategist.service";
import {
  buildDefaultPlayerArenaDecks,
  calculateVanguardScoutRating,
  canPlaceArenaPrediction,
  computeBlindDeckHash,
  createDailyArenaOpponents,
  resolveGateArenaBonus,
  runArenaSeriesMatch,
  validateArenaDeckSet,
} from "../services/arena-tournament.service";

function makeGeneral(
  code: string,
  name: string,
  faction: GeneralEntity["faction"],
  might: number,
  intellect: number,
  leadership: number,
  speed: number,
  bestTroop: keyof GeneralEntity["aptitudes"]
): GeneralEntity {
  return {
    id: `gen-${code}`,
    code,
    name,
    faction,
    rarity: 5,
    might,
    intellect,
    leadership,
    speed,
    skillName: `${name} 비기`,
    skillType: "ACTIVE",
    skillRate: 0.45,
    skillPower: 1.35,
    skillDesc: `${name} 고유 전법`,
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

const SAMPLE_GENERALS: ReadonlyArray<GeneralEntity> = [
  makeGeneral("GUAN_YU", "관우", "SHU", 97, 79, 95, 86, "SPEAR"),
  makeGeneral("ZHANG_FEI", "장비", "SHU", 98, 45, 88, 84, "SPEAR"),
  makeGeneral("ZHUGE_LIANG", "제갈량", "SHU", 48, 100, 92, 82, "SPEAR"),
  makeGeneral("CAO_CAO", "조조", "WEI", 78, 92, 96, 84, "SHIELD"),
  makeGeneral("ZHOU_YU", "주유", "WU", 72, 97, 90, 86, "ARCHER"),
  makeGeneral("LU_BU", "여포", "QUN", 100, 38, 86, 94, "CAVALRY"),
  makeGeneral("ZHANG_LIAO", "장료", "WEI", 93, 78, 89, 91, "CAVALRY"),
  makeGeneral("SUN_SHANGXIANG", "손상향", "WU", 88, 72, 76, 90, "CAVALRY"),
];

const SAMPLE_OWNED: ReadonlyArray<PlayerGeneralEntity> = SAMPLE_GENERALS.slice(0, 6).map(
  (g, idx) => ({
    id: `pg-${idx + 1}`,
    playerId: "player-blue-1",
    generalId: g.id,
    level: 25,
    exp: 0,
    stars: 2,
    stamina: 100,
    maxStamina: 100,
    bonusMight: 0,
    bonusIntellect: 0,
    bonusLeadership: 0,
    bonusSpeed: 0,
    equippedTactics: [],
    general: g,
  })
);

describe("Phase A: AI 군사 3안 추천 & 인기 덱 대응 보정", () => {
  it("보유 무장 기반 정석(META)·개성(SIGNATURE)·카운터(COUNTER) 3안을 약점/카운터와 함께 추천한다", () => {
    const recs = recommendStrategistDecks({
      allGenerals: SAMPLE_GENERALS,
      myGenerals: SAMPLE_OWNED,
      style: "BLITZ",
    });

    expect(recs).toHaveLength(3);
    expect(recs.map((r) => r.kind)).toEqual(["META", "SIGNATURE", "COUNTER"]);
    for (const rec of recs) {
      expect(rec.members).toHaveLength(3);
      expect(rec.estimatedPower).toBeGreaterThan(500);
      expect(rec.weakStatusLabel.length).toBeGreaterThan(0);
      expect(rec.recommendedCounterDeck.length).toBeGreaterThan(0);
    }
    // 1위 인기 덱(기병)을 저격하는 실험·카운터 덱은 창병(SPEAR) + 카운터 보너스(+5%)
    expect(recs[2].troopType).toBe("SPEAR");
    expect(recs[2].metaPenalty.counterAttackBonusRate).toBe(0.05);
    expect(SEASON_META_COUNTER_CATALOG).toHaveLength(4);
  });

  it("서버 점유율 20% 초과 인기 조합(여포·장료·손상향)에는 받는 피해 증가 보정이 자동 적용된다", () => {
    const penalty = evaluateMetaSharePenalty({
      generalCodes: ["SUN_SHANGXIANG", "LU_BU", "ZHANG_LIAO"], // 순서 무관
      troopType: "CAVALRY",
    });
    expect(penalty.isOverrepresented).toBe(true);
    expect(penalty.extraDamageTakenRate).toBeGreaterThanOrEqual(0.03);
    expect(penalty.extraDamageTakenRate).toBeLessThanOrEqual(0.05);
  });
});

describe("Phase A: 1일 연무전(Bo3 블라인드 덱 · 3분 예측 마켓 · 관문전 연계)", () => {
  it("블라인드 덱 해시가 결정론적으로 생성되고 중복 무장 편성을 차단한다", () => {
    const decks = buildDefaultPlayerArenaDecks({
      allGenerals: SAMPLE_GENERALS,
      myGenerals: SAMPLE_OWNED,
    });
    expect(validateArenaDeckSet(decks).ok).toBe(true);

    const h1 = computeBlindDeckHash({
      matchId: "m-1",
      playerId: "p-1",
      side: "BLUE",
      decks: decks.map((d) => ({
        troopType: d.troopType,
        generalIds: [d.generals[0].id, d.generals[1].id, d.generals[2].id],
      })),
    });
    const h2 = computeBlindDeckHash({
      matchId: "m-1",
      playerId: "p-1",
      side: "BLUE",
      decks: decks.map((d) => ({
        troopType: d.troopType,
        generalIds: [d.generals[0].id, d.generals[1].id, d.generals[2].id],
      })),
    });
    expect(h1).toBe(h2);

    const dupDeck = {
      ...decks[0]!,
      generals: [SAMPLE_GENERALS[0]!, SAMPLE_GENERALS[0]!, SAMPLE_GENERALS[1]!] as const,
    };
    expect(validateArenaDeckSet([dupDeck]).ok).toBe(false);
  });

  it("경기 전 3분 예측 마켓은 마감 후 차단 및 참가자 역베팅을 원천 차단한다", () => {
    const now = Date.now();
    const openCloseIso = new Date(now + 120_000).toISOString();
    const expiredCloseIso = new Date(now - 5_000).toISOString();

    // 본인 진영(BLUE) 예측 허용
    expect(
      canPlaceArenaPrediction({
        nowMs: now,
        predictionClosesAtIso: openCloseIso,
        predictorPlayerId: "player-blue-1",
        bluePlayerId: "player-blue-1",
        redPlayerId: "arena-op-vanguard",
        pickedSide: "BLUE",
        stakePmp: 100,
      }).ok
    ).toBe(true);

    // 본인 출전 경기에서 상대 진영(RED) 역베팅 차단!
    const reverseCheck = canPlaceArenaPrediction({
      nowMs: now,
      predictionClosesAtIso: openCloseIso,
      predictorPlayerId: "player-blue-1",
      bluePlayerId: "player-blue-1",
      redPlayerId: "arena-op-vanguard",
      pickedSide: "RED",
      stakePmp: 100,
    });
    expect(reverseCheck.ok).toBe(false);
    expect(reverseCheck.reason).toContain("역베팅");

    // 마감 후 참여 차단!
    expect(
      canPlaceArenaPrediction({
        nowMs: now,
        predictionClosesAtIso: expiredCloseIso,
        predictorPlayerId: "spectator-1",
        bluePlayerId: "player-blue-1",
        redPlayerId: "arena-op-vanguard",
        pickedSide: "RED",
        stakePmp: 100,
      }).ok
    ).toBe(false);
  });

  it("Bo3 8라운드 실전 시뮬레이션과 관문전 연계 버프·선봉장 스카우트 평점을 산출한다", () => {
    const blueDecks = buildDefaultPlayerArenaDecks({
      allGenerals: SAMPLE_GENERALS,
      myGenerals: SAMPLE_OWNED,
    });
    const opponent = createDailyArenaOpponents()[0]!;

    const result = runArenaSeriesMatch({
      matchId: "arena-test-bo3",
      format: "BO3",
      seed: 20261221,
      blueName: "청진영 선봉",
      redName: opponent.name,
      blueDecks,
      redDecks: opponent.decks,
      prediction: {
        matchId: "arena-test-bo3",
        predictorPlayerId: "player-blue-1",
        pickedSide: "BLUE",
        stakePmp: 100,
        placedAtIso: new Date().toISOString(),
        predictionClosesAtIso: new Date(Date.now() + 60_000).toISOString(),
        rewardChannel: "PREDICTION_MARKET_PMC_HOOK",
      },
    });

    expect(result.sets.length).toBeGreaterThanOrEqual(2);
    expect(result.sets.length).toBeLessThanOrEqual(3);
    expect(result.sets[0]!.report.rounds.length).toBeGreaterThan(0);
    expect(result.scoutRating.score).toBeGreaterThanOrEqual(52);
    expect(result.predictionSettlement.settled).toBe(true);

    const gateWin = resolveGateArenaBonus("BLUE");
    expect(gateWin.winnerMoraleBonusPct).toBe(15);
    expect(gateWin.winnerSiegeDamageBonusPct).toBe(10);
    expect(gateWin.loserStaminaPenalty).toBe(15);

    const ratingS = calculateVanguardScoutRating({ wins: 3, losses: 0, counterBonusHits: 2 });
    expect(ratingS.grade).toBe("S");
  });
});
