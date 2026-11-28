import type {
  AllianceEntity,
  CityEntity,
  HexTileEntity,
  WorldBossEntity,
} from "../entities/game-models";
import {
  evaluateChronicles,
  getChronicleById,
  getRallyEffectiveTroops,
  RALLY_ATTACK_BONUS,
  WORLD_CHRONICLES,
} from "../services/chronicle-and-boss";

function makeOwnedTiles(count: number): HexTileEntity[] {
  return Array.from({ length: count }, (_, idx) => ({
    seasonId: "season-0",
    q: idx % 40,
    r: Math.floor(idx / 40),
    terrain: "PLAIN" as const,
    resourceType: "FOOD" as const,
    resourceLevel: 2,
    ownerPlayerId: "p-1",
    ownerAllianceId: null,
    cityId: null,
    garrisonPower: 200,
  }));
}

function makeCity(overrides: Partial<CityEntity> & { code: string; name: string }): CityEntity {
  return {
    id: `city-${overrides.code.toLowerCase()}`,
    seasonId: "season-0",
    regionName: "중원",
    tier: 2,
    centerQ: 20,
    centerR: 20,
    maxDurability: 1200,
    currentDurability: 1200,
    garrisonPower: 1000,
    maxGarrisonPower: 1600,
    siegeOpensAt: "2026-11-28T00:00:00.000Z",
    ownerPlayerId: null,
    ownerAllianceId: null,
    occupiedAt: null,
    holdConfirmedAt: null,
    status: "OPEN",
    ...overrides,
  };
}

function makeBoss(overrides: Partial<WorldBossEntity> = {}): WorldBossEntity {
  return {
    id: "boss-dongzhuo",
    seasonId: "season-0",
    code: "DONG_ZHUO",
    name: "동탁",
    title: "폭군 상국",
    level: 25,
    q: 18,
    r: 18,
    currentHp: 50000,
    maxHp: 50000,
    rewardItemCode: "FANGTIAN_HALBERD",
    status: "ALIVE",
    respawnAt: null,
    lastKillerName: null,
    ...overrides,
  };
}

const MOCK_ALLIANCE: AllianceEntity = {
  id: "a-1",
  seasonId: "season-0",
  name: "촉한 연합",
  tag: "촉한",
  bannerColor: "#2E8B75",
  leaderPlayerId: "p-1",
  totalDonatedKrw: 0,
  memberCount: 5,
};

describe("Sprint 2 천하대세 5챕터 · 중원 보스 · 연맹 공성 집결 도메인", () => {
  it("천하대세 5챕터 정의·조회 및 연맹 집결 보너스(1.15배)가 정확해야 한다", () => {
    expect(WORLD_CHRONICLES).toHaveLength(5);
    expect(RALLY_ATTACK_BONUS).toBe(1.15);
    expect(getRallyEffectiveTroops(10000)).toBe(11500);

    const ch5 = getChronicleById("CH5_LUOYANG");
    expect(ch5?.order).toBe(5);
    expect(ch5?.rewardGold).toBe(1500);
    expect(ch5?.rewardTacticPoints).toBe(600);
    expect(getChronicleById("UNKNOWN")).toBeNull();

    const initial = evaluateChronicles({
      tiles: makeOwnedTiles(30),
      cities: [makeCity({ code: "LUOYANG", name: "낙양성" })],
      alliances: [],
      bosses: [makeBoss()],
      claimedChronicles: [],
    });

    expect(initial).toHaveLength(5);
    expect(initial.every((c) => !c.completed && !c.claimed && !c.canClaim)).toBe(true);
    expect(initial[0]?.current).toBe(30);
    expect(initial[0]?.target).toBe(110);
  });

  it("제1~3장(황건의 난·반동탁 연합·관도대전) 복합 달성 조건이 정확히 판정되어야 한다", () => {
    // 영토 180칸 달성 + 보스 격파, 단 연맹 0개 -> 제1장·제2장 완료, 제3장은 연맹 미달로 미완료
    const noAllianceEval = evaluateChronicles({
      tiles: makeOwnedTiles(180),
      cities: [makeCity({ code: "XUCHANG", name: "허창성" })],
      alliances: [],
      bosses: [makeBoss({ status: "DEFEATED", currentHp: 0, lastKillerName: "현덕" })],
      claimedChronicles: [],
    });

    expect(noAllianceEval[0]?.completed).toBe(true);
    expect(noAllianceEval[0]?.canClaim).toBe(true);
    expect(noAllianceEval[1]?.completed).toBe(true);
    expect(noAllianceEval[2]?.completed).toBe(false);
    expect(noAllianceEval[2]?.canClaim).toBe(false);

    // 연맹 1개 창설 + 보스 리스폰(ALIVE지만 lastKillerName 기록 존재) -> 제1~3장 모두 완료
    const withAllianceEval = evaluateChronicles({
      tiles: makeOwnedTiles(180),
      cities: [makeCity({ code: "XUCHANG", name: "허창성" })],
      alliances: [MOCK_ALLIANCE],
      bosses: [makeBoss({ status: "ALIVE", lastKillerName: "현덕" })],
      claimedChronicles: [],
    });

    expect(withAllianceEval[1]?.completed).toBe(true);
    expect(withAllianceEval[2]?.completed).toBe(true);
    expect(withAllianceEval[2]?.canClaim).toBe(true);
  });

  it("제4~5장(적벽대전·낙양 쟁패) 완료 판정 및 이미 수령한 챕터의 중복 수령 차단이 동작해야 한다", () => {
    const cities: CityEntity[] = [
      makeCity({ code: "XUCHANG", name: "허창성", ownerPlayerId: "p-1", status: "HOLDING" }),
      makeCity({ code: "LUOYANG", name: "낙양성", ownerAllianceId: "a-1", status: "DONATED" }),
    ];

    const evaluated = evaluateChronicles({
      tiles: makeOwnedTiles(200),
      cities,
      alliances: [MOCK_ALLIANCE],
      bosses: [makeBoss()],
      claimedChronicles: ["CH1_YELLOW_TURBAN", "CH4_RED_CLIFF"],
    });

    const byId = new Map(evaluated.map((e) => [e.spec.id, e]));

    // 5챕터 모두 완료 상태 (제2장도 성채 점령으로 OR 조건 충족)
    expect(evaluated.every((e) => e.completed)).toBe(true);

    // 이미 수령한 CH1, CH4는 claimed=true, canClaim=false로 중복 수령 차단
    expect(byId.get("CH1_YELLOW_TURBAN")?.claimed).toBe(true);
    expect(byId.get("CH1_YELLOW_TURBAN")?.canClaim).toBe(false);
    expect(byId.get("CH4_RED_CLIFF")?.claimed).toBe(true);
    expect(byId.get("CH4_RED_CLIFF")?.canClaim).toBe(false);

    // 미수령 완료 챕터 CH2, CH3, CH5는 canClaim=true
    expect(byId.get("CH2_ANTI_DONGZHUO")?.canClaim).toBe(true);
    expect(byId.get("CH3_GUANDU")?.canClaim).toBe(true);
    expect(byId.get("CH5_LUOYANG")?.current).toBe(1);
    expect(byId.get("CH5_LUOYANG")?.canClaim).toBe(true);
  });
});
