import {
  CASTLE_SKIN_CATALOG,
  createDefaultCosmeticsLoadout,
  equipKillStreakForAllSquads,
  equipMarchLineForAllSquads,
  KILL_STREAK_COSMETIC_CATALOG,
  MARCH_FLAG_CATALOG,
  MARCH_LINE_CATALOG,
  resolveCastleSkinAssetUrl,
  resolveKillStreakSpecForSlot,
  resolveMarchFlagSpec,
  resolveMarchLineSpecForSlot,
  sanitizeCosmeticsLoadout,
} from "../services/cosmetics-catalog";
import { computeCastleGatePoint } from "../../presentation/canvas/march-motion-kinematics";
import { HexCoord } from "../value-objects/hex-coord";

describe("MOD-06 외형(치장) 카탈로그 & 기본 행군 통일 규약", () => {
  it("모든 카테고리는 기본(Default)을 첫 항목으로 두고 전투 보너스 0%(P2W 0%)를 보장한다", () => {
    expect(CASTLE_SKIN_CATALOG[0]?.isDefault).toBe(true);
    expect(MARCH_FLAG_CATALOG[0]?.isDefault).toBe(true);
    expect(MARCH_LINE_CATALOG[0]?.isDefault).toBe(true);
    expect(KILL_STREAK_COSMETIC_CATALOG[0]?.isDefault).toBe(true);

    const all = [
      ...CASTLE_SKIN_CATALOG,
      ...MARCH_FLAG_CATALOG,
      ...MARCH_LINE_CATALOG,
      ...KILL_STREAK_COSMETIC_CATALOG,
    ];
    for (const item of all) {
      expect(item.combatBonusPct).toBe(0);
    }
  });

  it("기본 주성 외형은 군주전 Lv.6 이상에서 정예 에셋으로 승급되고, 치장 주성은 고정 에셋을 반환한다", () => {
    expect(resolveCastleSkinAssetUrl("castle-default", 3)).toBe("/assets/hybrid-25d/main-castle.png");
    expect(resolveCastleSkinAssetUrl("castle-default", 6)).toBe("/assets/hybrid-25d/main-castle-lv3.png");
    expect(resolveCastleSkinAssetUrl("castle-imperial-luoyang", 1)).toBe(
      "/assets/cities/city-luoyang-imperial.png"
    );
  });

  it("부대별 개별 장착과 일괄 장착이 slotIndex(1~5) 기준으로 정확히 동작한다", () => {
    const base = createDefaultCosmeticsLoadout();
    const custom = sanitizeCosmeticsLoadout({
      ...base,
      bySquadSlot: { 2: { marchLineId: "line-crimson-flame" } },
    });
    expect(resolveMarchLineSpecForSlot(custom, 1).id).toBe("line-default");
    expect(resolveMarchLineSpecForSlot(custom, 2).id).toBe("line-crimson-flame");

    const allGolden = equipMarchLineForAllSquads(custom, "line-golden-dragon");
    for (let s = 1; s <= 5; s++) {
      expect(resolveMarchLineSpecForSlot(allGolden, s).id).toBe("line-golden-dragon");
    }

    const allAzure = equipKillStreakForAllSquads(allGolden, "streak-azure-dragon");
    expect(resolveKillStreakSpecForSlot(allAzure, 3).id).toBe("streak-azure-dragon");
    expect(resolveMarchFlagSpec("flag-rainbow-sky").emblemText).toBe("天");
  });

  it("미존재 ID나 손상된 입력은 안전하게 기본값으로 폴백한다", () => {
    const sanitized = sanitizeCosmeticsLoadout({
      castleSkinId: "invalid-id" as never,
      marchFlagId: "invalid-flag" as never,
      defaultMarchLineId: "invalid-line" as never,
      defaultKillStreakId: "invalid-streak" as never,
    });
    expect(sanitized.castleSkinId).toBe("castle-default");
    expect(sanitized.marchFlagId).toBe("flag-default");
    expect(sanitized.defaultMarchLineId).toBe("line-default");
    expect(sanitized.defaultKillStreakId).toBe("streak-default");
  });

  it("인접 1칸 타일로 주성에서 출격 시 성문 오프셋이 목표 코앞까지 과도하게 밀리지 않는다", () => {
    const hexSize = 44;
    const homeQ = 20;
    const homeR = 20;
    const p0 = new HexCoord(homeQ, homeR).toPixel(hexSize);
    const p1 = new HexCoord(homeQ + 1, homeR + 1).toPixel(hexSize);
    const castleCenterX = (p0.x + p1.x) * 0.5;
    const castleCenterY = (p0.y + p1.y) * 0.5;
    const targetPx = new HexCoord(homeQ + 2, homeR).toPixel(hexSize);

    const gate = computeCastleGatePoint({
      q: homeQ,
      r: homeR,
      towardPx: targetPx,
      players: [{ homeQ, homeR }],
      hexSize,
    });
    const fullDist = Math.hypot(targetPx.x - castleCenterX, targetPx.y - castleCenterY);
    const gateShift = Math.hypot(gate.x - castleCenterX, gate.y - castleCenterY);
    expect(gate.isCastleGate).toBe(true);
    expect(gateShift).toBeLessThanOrEqual(fullDist * 0.35);
  });
});
