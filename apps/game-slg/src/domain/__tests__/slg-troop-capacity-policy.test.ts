/* eslint-disable no-restricted-imports */
import {
  guestConfigureSquad,
  guestUpgradeBuilding,
} from "@/application/guest-local-engine";
import { applyGuestPreviewSnapshot } from "@/application/guest-preview-snapshot";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { HexTileEntity } from "@/domain/entities/game-models";
import {
  BARRACKS_RESERVE_TROOPS_PER_LEVEL,
  calculateGeneralMaxTroops,
  calculateSquadMaxTroopsBreakdown,
  computeBatchReserveReplenishPlan,
  MAX_BARRACKS_LEVEL,
  MAX_GENERAL_LEVEL,
  MAX_TROOPS_PER_GENERAL,
  MAX_TROOPS_PER_SQUAD,
  recalculateSquadsMaxTroops,
  TROOPS_PER_BARRACKS_LEVEL,
  TROOPS_PER_GENERAL_LEVEL,
} from "@/domain/services/troop-capacity-policy";
import { BUILDING_METADATA } from "@/domain/value-objects/resource-bundle";
import { CASTLE_SIX_BUILDINGS } from "@/domain/services/castle-buildings-policy";

function buildSnapshot(): WorldSnapshotDto {
  const nowIso = new Date().toISOString();
  const tiles: HexTileEntity[] = [];
  for (let q = 1; q <= 12; q++) {
    for (let r = 1; r <= 12; r++) {
      tiles.push({
        seasonId: "season-s1",
        q,
        r,
        terrain: "FARM",
        resourceType: "FOOD",
        resourceLevel: 2,
        ownerPlayerId: null,
        ownerAllianceId: null,
        cityId: null,
        garrisonPower: 400,
        buildingType: "NONE",
      });
    }
  }
  return applyGuestPreviewSnapshot({
    season: {
      id: "season-s1",
      code: "S1",
      name: "시즌 1 · 삼국정립",
      status: "ACTIVE",
      mapSize: 12,
      speedMultiplier: 1,
      holdDurationSeconds: 180,
      nightShieldStartHour: 0,
      nightShieldEndHour: 0,
      newbieShieldHours: 0,
      accumulatedGameSeconds: 0,
      speedChangedAt: nowIso,
      isTestSandbox: true,
    },
    tiles,
    cities: [],
    alliances: [],
    players: [],
    activeMarches: [],
    chatMessages: [],
    allGenerals: [],
    worldBosses: [],
    activeRallies: [],
    myPlayer: null,
    myGenerals: [],
    mySquads: [],
    myEquipments: [],
    myBattleReports: [],
    serverNowIso: nowIso,
  });
}

describe("《삼국지: 천하결전》 무장 레벨 × 100 + 병영 레벨 × 250 병력 상한 설계 (최대 10,000/명 · 30,000/부대)", () => {
  test("1. 무장 1인 병력 공식: Lv.1=+100, Lv.50=+5,000, 병영 Lv.20=+5,000 → 만렙 1무장당 정확히 10,000명", () => {
    expect(MAX_GENERAL_LEVEL).toBe(50);
    expect(TROOPS_PER_GENERAL_LEVEL).toBe(100);
    expect(MAX_BARRACKS_LEVEL).toBe(20);
    expect(TROOPS_PER_BARRACKS_LEVEL).toBe(250);
    expect(MAX_TROOPS_PER_GENERAL).toBe(10_000);
    expect(MAX_TROOPS_PER_SQUAD).toBe(30_000);

    // Lv.1 + 병영 Lv.0 = 100 / Lv.1 + 병영 Lv.1 = 350
    expect(calculateGeneralMaxTroops(1, 0)).toBe(100);
    expect(calculateGeneralMaxTroops(1, 1)).toBe(350);
    // Lv.10 + 병영 Lv.5 = 1,000 + 1,250 = 2,250
    expect(calculateGeneralMaxTroops(10, 5)).toBe(2_250);
    // Lv.50 + 병영 Lv.20 = 5,000 + 5,000 = 10,000
    expect(calculateGeneralMaxTroops(50, 20)).toBe(10_000);
    // 상한 초과 입력도 안전하게 10,000으로 클램프
    expect(calculateGeneralMaxTroops(99, 50)).toBe(10_000);
  });

  test("2. 3무장 만렙(Lv.50×3) + 병영 Lv.20 부대는 정확히 30,000명이 되며, 1~2무장 편성 시 편성 인원만큼만 합산된다", () => {
    const generalsById = new Map([
      ["g1", { id: "g1", level: 50 }],
      ["g2", { id: "g2", level: 50 }],
      ["g3", { id: "g3", level: 50 }],
      ["g4", { id: "g4", level: 10 }],
    ]);

    const full3 = calculateSquadMaxTroopsBreakdown({
      commanderPgId: "g1",
      vice1PgId: "g2",
      vice2PgId: "g3",
      generalsById,
      barracksLevel: 20,
    });
    expect(full3.commanderMax).toBe(10_000);
    expect(full3.vice1Max).toBe(10_000);
    expect(full3.vice2Max).toBe(10_000);
    expect(full3.totalMaxTroops).toBe(30_000);

    const mixed2 = calculateSquadMaxTroopsBreakdown({
      commanderPgId: "g1",
      vice1PgId: "g4",
      vice2PgId: null,
      generalsById,
      barracksLevel: 10,
    });
    // g1: 50*100 + 10*250 = 7,500 / g4: 10*100 + 10*250 = 3,500 → 총 11,000
    expect(mixed2.totalMaxTroops).toBe(11_000);
    expect(mixed2.assignedCount).toBe(2);
  });

  test("3. 병영 메타데이터는 최대 Lv.20이며, 병영 증축 및 부대 편성 시 부대 maxTroops가 즉시 동기화된다", () => {
    expect(BUILDING_METADATA.barracks.maxLevel).toBe(20);
    expect(CASTLE_SIX_BUILDINGS.find((b) => b.key === "barracks")?.maxLevel).toBe(20);

    const base = buildSnapshot();
    const sq1 = base.mySquads[0]!;
    const beforeMax = sq1.maxTroops;
    const beforeReserveCap = base.myPlayer!.maxReserveTroops;

    // 병영 1레벨 증축 → 3무장 부대 maxTroops가 +750(250×3) 즉시 증가 & 예비병 상한 +1,500
    const upg = guestUpgradeBuilding(base, "barracks");
    expect(upg.ok).toBe(true);
    if (!upg.ok) return;

    const afterSq1 = upg.snapshot.mySquads.find((s) => s.id === sq1.id)!;
    expect(afterSq1.maxTroops).toBe(beforeMax + TROOPS_PER_BARRACKS_LEVEL * 3);
    expect(upg.snapshot.myPlayer!.maxReserveTroops).toBe(
      beforeReserveCap + BARRACKS_RESERVE_TROOPS_PER_LEVEL
    );

    // 부대 편성에서 부장 1명을 빼면 2무장 기준으로 maxTroops가 즉시 재계산됨
    const reconf = guestConfigureSquad(upg.snapshot, {
      squadId: sq1.id,
      troopType: afterSq1.troopType,
      formation: afterSq1.formation,
      commanderPgId: afterSq1.commanderPgId,
      vice1PgId: afterSq1.vice1PgId,
      vice2PgId: null,
      assignTroops: 1000,
    });
    expect(reconf.ok).toBe(true);
    if (!reconf.ok) return;
    const twoHeroSq = reconf.snapshot.mySquads.find((s) => s.id === sq1.id)!;
    expect(twoHeroSq.maxTroops).toBeLessThan(afterSq1.maxTroops);

    // 만렙 무장 3명 + 병영 Lv.20 동기화 확인
    const maxGenerals = base.myGenerals.map((g) => ({ ...g, level: 50 }));
    const maxSquads = recalculateSquadsMaxTroops({
      squads: base.mySquads,
      generals: maxGenerals,
      barracksLevel: 20,
    });
    expect(maxSquads[0]!.maxTroops).toBe(30_000);
  });

  test("일괄 보충 계획은 예비병 한도를 초과하지 않고 손실 부대에 순차 분배한다", () => {
    const snap = buildSnapshot();
    const sq1 = { ...snap.mySquads[0]!, commanderPgId: "pg-1", troopsCount: 500, maxTroops: 1000 };
    const sq2 = { ...snap.mySquads[1]!, commanderPgId: "pg-2", troopsCount: 400, maxTroops: 1000 };
    const emptySq = { ...snap.mySquads[2]!, commanderPgId: null, troopsCount: 0, maxTroops: 1000 };

    const plan = computeBatchReserveReplenishPlan([sq1, sq2, emptySq], 650);
    expect(plan.allocations).toHaveLength(2);
    expect(plan.allocations[0]!.added).toBe(500);
    expect(plan.allocations[0]!.targetTroops).toBe(1000);
    expect(plan.allocations[1]!.added).toBe(150);
    expect(plan.allocations[1]!.targetTroops).toBe(550);
    expect(plan.totalAdded).toBe(650);
    expect(plan.remainingReserve).toBe(0);

    const emptyPlan = computeBatchReserveReplenishPlan([sq1, sq2], 0);
    expect(emptyPlan.allocations).toHaveLength(0);
    expect(emptyPlan.totalAdded).toBe(0);
  });
});
