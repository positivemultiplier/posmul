import type { HexTileEntity, SquadEntity } from "@/domain/entities/game-models";
import {
  applyHybridMetaToHexTile,
  evaluateSupplyLineEffect,
  evaluateTroopCounterRelation,
  HYBRID_OVEREXTENDED_RADIUS,
  HYBRID_SUPPLY_RADIUS,
  rankSquadsForTarget,
  resolveLowLevelDefenderBrief,
} from "@/presentation/canvas3d/hybrid-tactical-policy";

function makeBaseTile(overrides: Partial<HexTileEntity> = {}): HexTileEntity {
  return {
    seasonId: "season-1",
    q: 40,
    r: 40,
    terrain: "PLAIN",
    resourceType: null,
    resourceLevel: 1,
    ownerPlayerId: null,
    ownerAllianceId: null,
    cityId: null,
    garrisonPower: 180,
    buildingType: undefined,
    isRoad: false,
    ...overrides,
  };
}

function makeSquad(overrides: Partial<SquadEntity> = {}): SquadEntity {
  return {
    id: "sq-1",
    playerId: "p-1",
    slotIndex: 0,
    name: "제1부대",
    troopType: "CAVALRY",
    formation: "BALANCED",
    commanderPgId: "gen-1",
    vice1PgId: null,
    vice2PgId: null,
    troopsCount: 2000,
    maxTroops: 3000,
    status: "IDLE",
    currentQ: 40,
    currentR: 40,
    ...overrides,
  };
}

describe("hybrid-tactical-policy", () => {
  test("syncs 2.5D visual resource kind and level into HexTileEntity", () => {
    const synced = applyHybridMetaToHexTile(makeBaseTile(), {
      gx: 420,
      gz: 420,
      resourceKind: "IRON",
      resourceLevel: 5,
      inSupplyRange: true,
      supplyDistance: 3,
    });

    expect(synced.terrain).toBe("IRON");
    expect(synced.resourceType).toBe("IRON");
    expect(synced.resourceLevel).toBe(5);
    expect(synced.garrisonPower).toBe(3400);
  });

  test("preserves city tiles without overwriting them with resource metadata", () => {
    const cityTile = makeBaseTile({ terrain: "CITY", cityId: "core-red", garrisonPower: 50000 });
    const synced = applyHybridMetaToHexTile(cityTile, {
      gx: 512,
      gz: 512,
      resourceKind: "GRAIN",
      resourceLevel: 8,
      inSupplyRange: false,
      supplyDistance: 20,
    });

    expect(synced.terrain).toBe("CITY");
    expect(synced.cityId).toBe("core-red");
    expect(synced.garrisonPower).toBe(50000);
  });

  test("evaluates supply-line morale buff inside radius and fatigue beyond overextended radius", () => {
    const inSupply = evaluateSupplyLineEffect(HYBRID_SUPPLY_RADIUS);
    expect(inSupply.status).toBe("IN_SUPPLY");
    expect(inSupply.powerMultiplier).toBe(1.15);
    expect(inSupply.moraleBonusPct).toBe(15);

    const standard = evaluateSupplyLineEffect(HYBRID_SUPPLY_RADIUS + 3);
    expect(standard.status).toBe("STANDARD");
    expect(standard.powerMultiplier).toBe(1.0);

    const far = evaluateSupplyLineEffect(HYBRID_OVEREXTENDED_RADIUS + 2);
    expect(far.status).toBe("OVEREXTENDED");
    expect(far.powerMultiplier).toBe(0.88);
    expect(far.moraleBonusPct).toBe(-12);
  });

  test("ranks counter-troop squad ahead of equal-sized non-counter squad", () => {
    expect(evaluateTroopCounterRelation("ARCHER", "SPEAR").status).toBe("ADVANTAGE");
    expect(evaluateTroopCounterRelation("CAVALRY", "SPEAR").status).toBe("DISADVANTAGE");

    const cav = makeSquad({ id: "sq-cav", name: "기병대", troopType: "CAVALRY", troopsCount: 2100 });
    const arc = makeSquad({ id: "sq-arc", name: "궁병대", troopType: "ARCHER", troopsCount: 2000 });
    const ranked = rankSquadsForTarget([cav, arc], "SPEAR");

    expect(ranked[0]?.squad.id).toBe("sq-arc");
    expect(ranked[0]?.isRecommended).toBe(true);
    expect(ranked[0]?.counter.status).toBe("ADVANTAGE");
    expect(ranked[1]?.squad.id).toBe("sq-cav");
    expect(ranked[1]?.counter.status).toBe("DISADVANTAGE");
  });

  test("resolves deterministic defender brief for Lv.1-3 tiles with counter weakness", () => {
    const brief = resolveLowLevelDefenderBrief(42, 38, 2);
    expect(brief.unitName).toContain("Lv.2");
    expect(evaluateTroopCounterRelation(brief.weakAgainst, brief.troopType).status).toBe("ADVANTAGE");
  });
});
