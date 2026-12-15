import { HexCoord } from "../value-objects/hex-coord";
import {
  getBuildingUpgradeCost,
  getRecruitTroopsCost,
  ResourceBundle,
} from "../value-objects/resource-bundle";
import { getAptitudeMultiplier, getTroopCounterMultiplier } from "../value-objects/troop-type";
import { computeSyncedResources } from "../services/resource-sync.service";
import {
  calculateMarchDurationSeconds,
  isNightShieldActive,
  validateMarchTarget,
} from "../services/territory-policy";
import { simulateBattle, STATUS_EFFECT_LABELS } from "../services/battle-simulator.service";
import {
  EQUIPMENT_CATALOG,
  getEquipmentByCode,
  sumEquipmentBonuses,
} from "../services/equipment-catalog";
import {
  calculateMarchMorale,
  calculateWoundedRecovery,
  getHealWoundedFoodCost,
  getMoraleCombatMultiplier,
} from "../services/morale-and-wounded";
import {
  canAttackCity,
  formatDonationWinnerLabel,
  getRemainingHoldSeconds,
  isCityHoldReadyToConfirm,
} from "../services/city-siege-policy";
import {
  GACHA_PITY_LIMIT,
  GACHA_RATES,
  rollGachaGenerals,
} from "../services/gacha-policy";
import {
  calculateLevelFromExp,
  getLevelProgress,
} from "../services/general-progression";
import {
  estimateBattleOdds,
  evaluateSquadSynergies,
} from "../services/synergy-and-formation";
import { getFreeSummonCooldownSeconds } from "../services/quest-policy";
import type {
  CityEntity,
  GeneralEntity,
  HexTileEntity,
  PlayerEntity,
  SeasonConfig,
} from "../entities/game-models";

const MOCK_SEASON: SeasonConfig = {
  id: "season-0",
  code: "S0_TEST",
  name: "테스트 시즌 0",
  status: "ACTIVE",
  mapSize: 40,
  speedMultiplier: 10,
  holdDurationSeconds: 900,
  nightShieldStartHour: 0,
  nightShieldEndHour: 8,
  newbieShieldHours: 48,
};

const MOCK_GUAN_YU: GeneralEntity = {
  id: "g-1",
  code: "GUAN_YU",
  name: "관우",
  faction: "SHU",
  rarity: 5,
  might: 97,
  intellect: 79,
  leadership: 93,
  speed: 82,
  aptitudes: { CAVALRY: "S", SHIELD: "A", ARCHER: "B", SPEAR: "S", SIEGE: "B" },
  skillName: "청룡의 위엄",
  skillType: "ACTIVE",
  skillDesc: "광역 무기 피해",
  skillRate: 0.45,
  skillPower: 1.8,
  portraitUrl: null,
};

const MOCK_PLAYER: PlayerEntity = {
  id: "p-1",
  seasonId: "season-0",
  userId: "u-1",
  nickname: "현덕",
  factionType: "USER",
  allianceId: null,
  colorHex: "#2E8B75",
  homeQ: 10,
  homeR: 10,
  resources: { food: 5000, wood: 5000, iron: 4000, stone: 4000, gold: 1500 },
  hourlyRates: { food: 600, wood: 600, iron: 450, stone: 450, gold: 200 },
  storageCap: 30000,
  reserveTroops: 3000,
  maxReserveTroops: 6000,
  woundedTroops: 0,
  fameMaxTiles: 25,
  buildings: {
    hall: 1,
    farm: 1,
    lumber: 1,
    iron_mine: 1,
    quarry: 1,
    warehouse: 1,
    barracks: 1,
    wall: 1,
  },
  gachaPityCount: 0,
  claimedQuests: [],
  lastFreeSummonAt: null,
  policyCode: "FARM_ARMY",
  lastExpeditionAt: null,
  tacticPoints: 600,
  lastSyncedAt: "2026-11-28T00:00:00.000Z",
  newbieShieldUntil: "2026-11-30T00:00:00.000Z",
};

describe("HexCoord (사각 다이아몬드 격자) 값 객체", () => {
  it("4방향(상·하·좌·우) 연지 인접 타일과 맨해튼 거리 계산이 정확해야 한다", () => {
    const center = new HexCoord(20, 20);
    const neighbors = center.neighbors();
    expect(neighbors).toHaveLength(4);
    for (const n of neighbors) {
      expect(center.distanceTo(n)).toBe(1);
      expect(center.isAdjacentTo(n)).toBe(true);
    }
    // 대각선은 영지 인접 제외 (맨해튼 거리 2)
    expect(center.isAdjacentTo(new HexCoord(21, 21))).toBe(false);
    expect(center.distanceTo(new HexCoord(23, 18))).toBe(5);
  });

  it("픽셀↔사각 다이아몬드 좌표 왕복 변환이 오차 없이 일치해야 한다", () => {
    const original = new HexCoord(17, 24);
    const px = original.toPixel(44);
    const roundTrip = HexCoord.fromPixel(px.x, px.y, 44);
    expect(roundTrip.equals(original)).toBe(true);
  });
});

describe("ResourceBundle & 지연 자원 동기화", () => {
  it("경과 시간 × 시즌 배속에 따라 자원이 증가하고 창고 상한(storageCap)을 넘지 않아야 한다", () => {
    const tenHoursLaterMs = new Date("2026-11-28T10:00:00.000Z").getTime();
    const synced = computeSyncedResources(MOCK_PLAYER, 10, tenHoursLaterMs);
    // 10시간 * 10x * 600 = 60,000 증가 -> 창고 상한 30,000으로 캡
    expect(synced.food).toBe(30000);
    expect(synced.wood).toBe(30000);
    // 금화는 창고 상한 비적용 (1500 + 200 * 100 = 21500)
    expect(synced.gold).toBe(21500);
  });

  it("건물 레벨업 및 징병 비용이 정상 계산되고 자원 차감이 동작해야 한다", () => {
    const hallCost = getBuildingUpgradeCost("hall", 1);
    const recruitCost = getRecruitTroopsCost(500);
    const bundle = ResourceBundle.from(MOCK_PLAYER.resources);
    expect(bundle.canAfford(hallCost)).toBe(true);
    expect(recruitCost.food).toBe(1000);
    const after = bundle.subtract(recruitCost);
    expect(after.food).toBe(4000);
  });
});

describe("병종 상성 · 연지 규칙 · 야간 보호 정책", () => {
  it("기병>방패병>궁병>창병>기병 상성과 적성 배율이 정확해야 한다", () => {
    expect(getTroopCounterMultiplier("CAVALRY", "SHIELD")).toBeGreaterThan(1);
    expect(getTroopCounterMultiplier("SHIELD", "CAVALRY")).toBeLessThan(1);
    expect(getTroopCounterMultiplier("SPEAR", "CAVALRY")).toBeGreaterThan(1);
    expect(getAptitudeMultiplier("S")).toBe(1.2);
  });

  it("인접하지 않은 타일은 연지 규칙으로 출진이 거부되어야 한다", () => {
    const friendly = new Set<string>(["10,10"]);
    const farTile: HexTileEntity = {
      seasonId: "season-0",
      q: 15,
      r: 15,
      terrain: "FARM",
      resourceType: "FOOD",
      resourceLevel: 2,
      ownerPlayerId: null,
      ownerAllianceId: null,
      cityId: null,
      garrisonPower: 300,
    };
    const res = validateMarchTarget({
      player: MOCK_PLAYER,
      targetTile: farTile,
      friendlyTileKeys: friendly,
      ownedTileCount: 1,
      season: MOCK_SEASON,
      now: new Date("2026-11-28T05:00:00.000Z"), // KST 14:00
    });
    expect(res.ok).toBe(false);
  });

  it("KST 00:00~08:00 야간 보호 판정이 정확하고 정식(1x) 시즌에서 성채 공성을 차단해야 한다", () => {
    // UTC 17:00 = KST 02:00 (야간 보호 구간)
    const nightDate = new Date("2026-11-28T17:00:00.000Z");
    expect(isNightShieldActive(MOCK_SEASON, nightDate)).toBe(true);

    const liveSeason: SeasonConfig = { ...MOCK_SEASON, speedMultiplier: 1 };
    const cityTile: HexTileEntity = {
      seasonId: "season-0",
      q: 11,
      r: 10,
      terrain: "CITY",
      resourceType: "GOLD",
      resourceLevel: 8,
      ownerPlayerId: null,
      ownerAllianceId: null,
      cityId: "city-luoyang",
      garrisonPower: 1600,
    };
    const res = validateMarchTarget({
      player: MOCK_PLAYER,
      targetTile: cityTile,
      friendlyTileKeys: new Set(["10,10"]),
      ownedTileCount: 1,
      season: liveSeason,
      now: nightDate,
    });
    expect(res.ok).toBe(false);
  });

  it("행군 시간은 player-loop-config 단일 기준(일반 8초 · 도로 5초 · 패배 귀환 6초)과 병종·배속을 반영한다", () => {
    const normalSec = calculateMarchDurationSeconds(
      new HexCoord(10, 10),
      new HexCoord(16, 10),
      "INFANTRY" as never,
      1
    );
    const roadSec = calculateMarchDurationSeconds(
      new HexCoord(10, 10),
      new HexCoord(16, 10),
      "INFANTRY" as never,
      1,
      { onRoad: true }
    );
    const defeatReturnSec = calculateMarchDurationSeconds(
      new HexCoord(10, 10),
      new HexCoord(16, 10),
      "INFANTRY" as never,
      1,
      { isDefeatReturn: true }
    );
    expect(normalSec).toBe(48); // 6타일 × 8초
    expect(roadSec).toBe(30); // 6타일 × 5초
    expect(defeatReturnSec).toBe(36); // 6타일 × 6초

    // 10배속 기병도 최소 3초 이상 보장
    const fastCav = calculateMarchDurationSeconds(
      new HexCoord(10, 10),
      new HexCoord(11, 10),
      "CAVALRY",
      10
    );
    expect(fastCav).toBeGreaterThanOrEqual(3);
  });
});

describe("8라운드 턴제 전투 시뮬레이터 & 기부 성채 수성 정책", () => {
  it("동일 시드로 실행하면 완벽하게 동일한 전투 결과(결정론성)를 반환해야 한다", () => {
    const input = {
      seed: 20261128,
      attacker: {
        name: "촉한 선봉대",
        troopType: "SIEGE" as const,
        troops: 2400,
        generals: [{ level: 5, general: MOCK_GUAN_YU }],
      },
      defender: {
        name: "낙양 수비대",
        troopType: "SHIELD" as const,
        troops: 900,
        generals: [],
      },
      isCitySiege: true,
    };
    const r1 = simulateBattle(input);
    const r2 = simulateBattle(input);
    expect(r1).toEqual(r2);
    expect(r1.outcome).toBe("VICTORY");
    expect(r1.siegeDamage).toBeGreaterThan(200);
    expect(r1.rounds.length).toBeGreaterThan(0);
  });

  it("기부 성채 수성 카운트다운 만료 판정 및 [연맹+MVP] 명의 포맷이 정확해야 한다", () => {
    const city: CityEntity = {
      id: "city-luoyang",
      seasonId: "season-0",
      code: "LUOYANG",
      name: "낙양성",
      regionName: "사예",
      tier: 1,
      centerQ: 20,
      centerR: 20,
      maxDurability: 1200,
      currentDurability: 1200,
      garrisonPower: 1000,
      maxGarrisonPower: 1600,
      siegeOpensAt: "2026-11-28T00:00:00.000Z",
      ownerPlayerId: "p-1",
      ownerAllianceId: "a-1",
      occupiedAt: "2026-11-28T01:00:00.000Z",
      holdConfirmedAt: "2026-11-28T01:15:00.000Z",
      status: "HOLDING",
    };

    const beforeEnd = new Date("2026-11-28T01:10:00.000Z").getTime();
    const afterEnd = new Date("2026-11-28T01:16:00.000Z").getTime();

    expect(canAttackCity(city, beforeEnd).ok).toBe(true);
    expect(getRemainingHoldSeconds(city, beforeEnd)).toBe(300);
    expect(isCityHoldReadyToConfirm(city, beforeEnd)).toBe(false);
    expect(isCityHoldReadyToConfirm(city, afterEnd)).toBe(true);
    expect(formatDonationWinnerLabel({ allianceName: "촉한", mvpNickname: "제갈량" })).toBe(
      "[촉한] 제갈량 (공성 MVP)"
    );
  });
});

describe("소프트 가챠 천장(30회) & 장수 경험치/레벨업", () => {
  it("확률표 합계가 정확히 100%이고 30회째에는 반드시 5★ 장수가 확정 지급되어야 한다", () => {
    const sum = Number((GACHA_RATES.rarity5 + GACHA_RATES.rarity4 + GACHA_RATES.rarity3).toFixed(4));
    expect(sum).toBe(1);

    const mock4: GeneralEntity = { ...MOCK_GUAN_YU, id: "g-4", code: "XU_CHU", name: "허저", rarity: 4 };
    const mock3: GeneralEntity = { ...MOCK_GUAN_YU, id: "g-3", code: "CHEN_GONG", name: "진궁", rarity: 3 };
    const res = rollGachaGenerals({
      pool: [MOCK_GUAN_YU, mock4, mock3],
      rolls: 1,
      currentPityCount: GACHA_PITY_LIMIT - 1,
      seed: 999,
    });
    expect(res.triggeredPity).toBe(true);
    expect(res.pickedGenerals[0]?.rarity).toBe(5);
    expect(res.nextPityCount).toBe(0);
  });

  it("경험치 누적에 따른 레벨업 및 최대 레벨(50) 상한이 정확해야 한다", () => {
    expect(calculateLevelFromExp(0)).toBe(1);
    expect(calculateLevelFromExp(500)).toBe(3);
    expect(calculateLevelFromExp(999999)).toBe(50);
    expect(getLevelProgress(375).progressPercent).toBe(50);
  });

  it("도원결의 + 촉 국가 시너지, 승률 정찰 및 무료 일일 등용 쿨다운이 정확해야 한다", () => {
    const liu: GeneralEntity = { ...MOCK_GUAN_YU, id: "g-liu", code: "LIU_BEI", name: "유비", faction: "SHU" };
    const zhang: GeneralEntity = { ...MOCK_GUAN_YU, id: "g-zf", code: "ZHANG_FEI", name: "장비", faction: "SHU" };
    const synergies = evaluateSquadSynergies([liu, MOCK_GUAN_YU, zhang]);
    expect(synergies.some((s) => s.id === "FACTION_SHU")).toBe(true);
    expect(synergies.some((s) => s.id === "BOND_PEACH_GARDEN")).toBe(true);

    const odds = estimateBattleOdds({
      squad: {
        id: "sq-1",
        playerId: "p-1",
        slotIndex: 1,
        name: "촉한 제1군",
        troopType: "SPEAR",
        formation: "CRANE_WING",
        commanderPgId: "pg-1",
        vice1PgId: null,
        vice2PgId: null,
        troopsCount: 2500,
        maxTroops: 3000,
        status: "IDLE",
        currentQ: 10,
        currentR: 10,
      },
      squadGenerals: [{ id: "pg-1", playerId: "p-1", generalId: "g-1", level: 5, exp: 1000, stamina: 100, stars: 0, general: MOCK_GUAN_YU }],
      targetTile: {
        seasonId: "season-0",
        q: 11,
        r: 10,
        terrain: "FARM",
        resourceType: "FOOD",
        resourceLevel: 2,
        ownerPlayerId: null,
        ownerAllianceId: null,
        cityId: null,
        garrisonPower: 360,
      },
    });
    expect(odds.verdict).toBe("OVERWHELMING");
    expect(getFreeSummonCooldownSeconds(null, 10)).toBe(0);
  });
});

describe("Sprint 1 전투 v2 · 보물 15종 · 사기 · 부상병", () => {
  it("명품 보물 15종 카탈로그 구성 및 3슬롯 스탯 합산이 정확해야 한다", () => {
    expect(EQUIPMENT_CATALOG).toHaveLength(15);
    expect(EQUIPMENT_CATALOG.filter((i) => i.slot === "WEAPON")).toHaveLength(5);
    expect(EQUIPMENT_CATALOG.filter((i) => i.slot === "MOUNT")).toHaveLength(5);
    expect(EQUIPMENT_CATALOG.filter((i) => i.slot === "BOOK")).toHaveLength(5);
    expect(getEquipmentByCode("QINGLONG_BLADE")?.name).toBe("청룡언월도");
    expect(getEquipmentByCode("RED_HARE")?.rarity).toBe(5);
    expect(getEquipmentByCode("ART_OF_WAR")?.slot).toBe("BOOK");
    expect(getEquipmentByCode("UNKNOWN_ITEM")).toBeNull();

    // 3슬롯(무기+명마+병서) 합산 + 동일 슬롯 중복 코드 무시 검증
    expect(sumEquipmentBonuses(["QINGLONG_BLADE", "FANGTIAN_HALBERD", "RED_HARE", "ART_OF_WAR"])).toEqual({
      mightBonus: 18,
      intellectBonus: 8,
      leadershipBonus: 15,
      speedBonus: 18,
    });
  });

  it("출진 거리 기반 사기 감쇄, 전진 요새(FORT) 보급 100% 유지 및 전투 배율이 정확해야 한다", () => {
    expect(calculateMarchMorale(1, false)).toBe(100);
    expect(calculateMarchMorale(4, false)).toBe(88);
    expect(calculateMarchMorale(20, false)).toBe(60);
    expect(calculateMarchMorale(20, true)).toBe(100);
    expect(getMoraleCombatMultiplier(100)).toBeCloseTo(1.0, 5);
    expect(getMoraleCombatMultiplier(60)).toBeCloseTo(0.88, 5);
    expect(getMoraleCombatMultiplier(20)).toBeCloseTo(0.88, 5);
    expect(getMoraleCombatMultiplier(150)).toBeCloseTo(1.0, 5);
  });

  it("전투 손실 병력의 50% 부상병 회수 및 식량 치료 비용(1:1)이 정확해야 한다", () => {
    expect(calculateWoundedRecovery(500)).toBe(250);
    expect(calculateWoundedRecovery(101)).toBe(50);
    expect(calculateWoundedRecovery(-10)).toBe(0);
    expect(getHealWoundedFoodCost(250)).toBe(250);
    expect(getHealWoundedFoodCost(-5)).toBe(0);
  });

  it("전투 v2에서 보물·사기 우위가 승패/손실 상한(승 5~20% · 패 25~40%)에 반영되고 결정론성과 부상병 회수가 일치해야 한다", () => {
    const caoCao: GeneralEntity = { ...MOCK_GUAN_YU, id: "g-cao", code: "CAO_CAO", name: "조조", faction: "WEI" };
    const defender = { name: "위군 정예대", troopType: "SPEAR" as const, morale: 100, troops: 1100, generals: [{ level: 10, general: caoCao }] };

    const weakMarch = simulateBattle({
      seed: 77777,
      attacker: { name: "피로한 원정군", troopType: "SPEAR", morale: 60, troops: 1000, generals: [{ level: 10, general: MOCK_GUAN_YU }] },
      defender,
      isCitySiege: false,
    });
    const buffedInput = {
      seed: 77777,
      attacker: {
        name: "보물 풀장착 정예군",
        troopType: "SPEAR" as const,
        morale: 100,
        troops: 1000,
        generals: [{ level: 10, equipmentCodes: ["QINGLONG_BLADE", "RED_HARE", "ART_OF_WAR"], general: MOCK_GUAN_YU }],
      },
      defender,
      isCitySiege: false,
    };

    const r1 = simulateBattle(buffedInput);
    const r2 = simulateBattle(buffedInput);
    expect(r1).toEqual(r2);
    expect(r1.woundedRecovered).toBe(calculateWoundedRecovery(r1.attackerLosses));
    expect(r1.defenderLosses).toBeGreaterThanOrEqual(weakMarch.defenderLosses);
    expect(r1.remainingAttackerTroops).toBeGreaterThanOrEqual(weakMarch.remainingAttackerTroops);
    // 초반 보호 손실 상한 검증 (전멸 0%)
    expect(weakMarch.remainingAttackerTroops).toBeGreaterThanOrEqual(600);
  });

  it("고유·보조 전법 발동 시 상태이상 6종이 한글 라벨과 함께 기록되고 실전 적용되어야 한다", () => {
    const mk = (code: string, name: string, skillName: string): GeneralEntity => ({
      ...MOCK_GUAN_YU, id: `g-${code}`, code, name, skillName, skillRate: 0.95, skillPower: 1.35,
    });

    const b1 = simulateBattle({
      seed: 4242,
      attacker: { name: "동오 화공대", troopType: "ARCHER", troops: 2200, generals: [{ level: 10, equippedTactics: ["맹렬한 화염"], general: mk("ZHOU_YU", "주유", "적벽 화공") }] },
      defender: { name: "촉한 치유대", troopType: "SHIELD", troops: 2200, generals: [{ level: 10, equippedTactics: ["음양 조화"], general: mk("LIU_BEI", "유비", "인덕의 치유") }] },
      isCitySiege: false,
    });
    const b2 = simulateBattle({
      seed: 5151,
      attacker: { name: "제갈 책략대", troopType: "ARCHER", troops: 2200, generals: [{ level: 10, general: mk("ZHUGE_LIANG", "제갈량", "팔진도") }] },
      defender: { name: "조운 호위대", troopType: "SPEAR", troops: 2200, generals: [{ level: 10, general: mk("ZHAO_YUN", "조운", "단기구주") }] },
      isCitySiege: false,
    });
    const b3 = simulateBattle({
      seed: 6262,
      attacker: { name: "관우 돌격대", troopType: "CAVALRY", troops: 2200, generals: [{ level: 10, general: mk("GUAN_YU", "관우", "청룡의 위엄") }] },
      defender: { name: "조조 패왕대", troopType: "CAVALRY", troops: 2200, generals: [{ level: 10, general: mk("CAO_CAO", "조조", "난세의 간웅") }] },
      isCitySiege: false,
    });

    const allRounds = [...b1.rounds, ...b2.rounds, ...b3.rounds];
    for (const code of ["BURN", "REGEN", "CONFUSE", "SHIELD", "DISARM", "WEAKEN"] as const) {
      const hit = allRounds.find((r) => r.statusApplied === code);
      expect(hit?.statusLabel).toBe(STATUS_EFFECT_LABELS[code]);
    }
    expect(b1.rounds.some((r) => r.note.includes("화상 -"))).toBe(true);
    expect(b1.rounds.some((r) => r.note.includes("재생 +"))).toBe(true);
  });
});
