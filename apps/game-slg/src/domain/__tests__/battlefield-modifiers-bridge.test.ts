import { evaluateCombinedBattlefieldModifiers } from "../services/battlefield-modifiers-bridge";

describe("battlefield-modifiers-bridge", () => {
  const attacker = { id: "p1", allianceId: "ally-1", homeQ: 10, homeR: 10 };
  const nowMs = Date.UTC(2026, 11, 28, 5, 0, 0);

  it("stacks FIRE and FLOOD modifiers onto attacker power and march duration", () => {
    const res = evaluateCombinedBattlefieldModifiers({
      targetQ: 12,
      targetR: 10,
      tiles: [{ q: 12, r: 10, ownerPlayerId: "enemy", ownerAllianceId: null }],
      attackerPlayer: attacker,
      activeTerrainTactics: [
        { key: "12,10", q: 12, r: 10, tactic: "FIRE", casterPlayerId: "p1", expiresAtMs: nowMs + 60_000 },
        { key: "12,10", q: 12, r: 10, tactic: "FLOOD", casterPlayerId: "p1", expiresAtMs: nowMs + 60_000 },
      ],
      nowMs,
    });

    expect(res.attackerPowerMultiplier).toBeCloseTo(1.21, 2);
    expect(res.marchDurationMultiplier).toBeCloseTo(1.35, 2);
    expect(res.activeBadges.length).toBe(2);
  });

  it("applies -20% attacker penalty when fighting on an isolated cut-supply tile", () => {
    const res = evaluateCombinedBattlefieldModifiers({
      targetQ: 15,
      targetR: 10,
      tiles: [
        // 허리 타일이 적 소유 → (15,10) 고립
        { q: 12, r: 10, ownerPlayerId: "enemy", ownerAllianceId: null },
        { q: 15, r: 10, ownerPlayerId: "p1", ownerAllianceId: "ally-1" },
      ],
      attackerPlayer: attacker,
      activeTerrainTactics: [],
      nowMs,
    });

    expect(res.attackerPowerMultiplier).toBeCloseTo(0.8, 2);
    expect(res.activeBadges[0]?.label).toContain("보급선 차단");
  });

  it("boosts defender power by +25% when enemy ambush is active", () => {
    const res = evaluateCombinedBattlefieldModifiers({
      targetQ: 12,
      targetR: 10,
      tiles: [],
      attackerPlayer: attacker,
      activeTerrainTactics: [
        { key: "12,10", q: 12, r: 10, tactic: "AMBUSH", casterPlayerId: "enemy", expiresAtMs: nowMs + 60_000 },
      ],
      nowMs,
    });

    expect(res.defenderPowerMultiplier).toBeCloseTo(1.25, 2);
  });
});
