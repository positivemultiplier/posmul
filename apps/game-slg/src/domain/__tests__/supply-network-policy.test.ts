import {
  computeSupplyNetwork,
  evaluateTileSupplyStatus,
  SUPPLY_CUT_ATTACK_MULTIPLIER,
  SUPPLY_CUT_MORALE_PENALTY,
} from "../services/supply-network-policy";

describe("supply-network-policy (sanguo-slg BFS cut-supply port)", () => {
  const player = {
    id: "p1",
    allianceId: "ally-1",
    homeQ: 10,
    homeR: 10,
  };

  it("marks tiles connected through a continuous owned chain as in-supply", () => {
    const tiles = [
      { q: 10, r: 10, ownerPlayerId: "p1", ownerAllianceId: "ally-1" },
      { q: 12, r: 10, ownerPlayerId: "p1", ownerAllianceId: "ally-1" },
      { q: 13, r: 10, ownerPlayerId: "p1", ownerAllianceId: "ally-1" },
    ];
    const net = computeSupplyNetwork({ tiles, player });
    expect(net.connectedKeys.has("12,10")).toBe(true);
    expect(net.connectedKeys.has("13,10")).toBe(true);
    expect(net.isolatedOwnedCount).toBe(0);

    const status = evaluateTileSupplyStatus(13, 10, net);
    expect(status.connected).toBe(true);
    expect(status.attackMultiplier).toBe(1.0);
  });

  it("detects cut supply when a middle bridge tile is lost to an enemy", () => {
    const tiles = [
      { q: 12, r: 10, ownerPlayerId: "enemy", ownerAllianceId: "enemy-ally" }, // 허리 타일 끊김!
      { q: 13, r: 10, ownerPlayerId: "p1", ownerAllianceId: "ally-1" },
      { q: 14, r: 10, ownerPlayerId: "p1", ownerAllianceId: "ally-1" },
    ];
    const net = computeSupplyNetwork({ tiles, player });
    expect(net.isolatedKeys.has("13,10")).toBe(true);
    expect(net.isolatedKeys.has("14,10")).toBe(true);
    expect(net.isolatedOwnedCount).toBe(2);

    const cut = evaluateTileSupplyStatus(13, 10, net);
    expect(cut.connected).toBe(false);
    expect(cut.attackMultiplier).toBe(SUPPLY_CUT_ATTACK_MULTIPLIER);
    expect(cut.moralePenalty).toBe(SUPPLY_CUT_MORALE_PENALTY);
  });

  it("allows alliance tiles to bridge the supply line", () => {
    const tiles = [
      { q: 12, r: 10, ownerPlayerId: "ally-member", ownerAllianceId: "ally-1" },
      { q: 13, r: 10, ownerPlayerId: "p1", ownerAllianceId: "ally-1" },
    ];
    const net = computeSupplyNetwork({ tiles, player });
    expect(net.connectedKeys.has("13,10")).toBe(true);
    expect(net.isolatedOwnedCount).toBe(0);
  });
});
