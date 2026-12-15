import { describe, expect, it } from "@jest/globals";
import {
  AI_BATTLEFIELD_SPACING,
  buildAmbientAiBattlefield,
  computeAmbientAiTargetCount,
} from "@/domain/services/ai-ambient-battlefield.service";
import {
  LABEL_PRIORITY,
  LabelCollisionRegistry,
  resolveMapLabelLod,
} from "../label-layout";
import {
  CORPS_COLLAPSE_THRESHOLD,
  CORPS_DISPLAY_CAP,
  formatCorpsCountBadge,
} from "../garrison-rematch-overlay";

function buildMockTiles(size = 40) {
  const tiles = [];
  for (let q = 0; q < size; q++) {
    for (let r = 0; r < size; r++) {
      tiles.push({
        q,
        r,
        terrain: "PLAIN" as const,
        cityId: q === 20 && r === 20 ? "city-luoyang" : null,
        ownerPlayerId: null,
      });
    }
  }
  return tiles;
}

describe("Muse 4차 후속: AI 간격·역할·인원비례 및 이름표 우선순위·LOD", () => {
  it("1인 기준 반경 12타일 활성 AI 20부대를 유지하고 접속 인원이 늘면 점진 감소한다", () => {
    expect(computeAmbientAiTargetCount(1)).toBe(20);
    expect(computeAmbientAiTargetCount(5)).toBe(16);
    expect(computeAmbientAiTargetCount(10)).toBe(11);
    expect(computeAmbientAiTargetCount(50)).toBe(6);
    expect(computeAmbientAiTargetCount(200)).toBe(4);
    expect(computeAmbientAiTargetCount(1)).toBeGreaterThan(computeAmbientAiTargetCount(10));
    expect(computeAmbientAiTargetCount(10)).toBeGreaterThan(computeAmbientAiTargetCount(60));
  });

  it("낙양 중심 반경 5타일 회피 및 AI 주둔 거점 간 최소 3타일 이격 + 4대 역할을 모두 배분한다", () => {
    const tiles = buildMockTiles(40);
    const snap = buildAmbientAiBattlefield({
      seasonId: "s-test",
      centerQ: 15,
      centerR: 16,
      tiles,
      players: [
        { id: "u1", nickname: "유저1", factionType: "USER", aiTier: undefined },
        { id: "ai1", nickname: "황건적", factionType: "AI", aiTier: "L1_EMPIRE" },
        { id: "ai2", nickname: "형주 군벌", factionType: "AI", aiTier: "L2_WARLORD" },
      ],
      cities: [{ centerQ: 20, centerR: 20, tier: 1 }],
      nowMs: 1_700_000_000_000,
      radius: 12,
    });

    expect(snap.activeHumanUsers).toBe(1);
    expect(snap.totalActiveAiUnits).toBe(20);

    // 낙양 반경 5타일 회피 검증
    for (const g of snap.garrisons) {
      const distLuoyang = Math.abs(g.q - 20) + Math.abs(g.r - 20);
      expect(distLuoyang).toBeGreaterThanOrEqual(AI_BATTLEFIELD_SPACING.LUOYANG_EXCLUSION_RADIUS);
    }

    // AI 주둔 거점 간 최소 3타일 이격 검증
    for (let i = 0; i < snap.garrisons.length; i++) {
      for (let j = i + 1; j < snap.garrisons.length; j++) {
        const a = snap.garrisons[i]!;
        const b = snap.garrisons[j]!;
        const dist = Math.abs(a.q - b.q) + Math.abs(a.r - b.r);
        expect(dist).toBeGreaterThanOrEqual(AI_BATTLEFIELD_SPACING.MIN_AI_GARRISON_SPACING);
      }
    }

    // 4대 역할 모두 등장 검증
    const roles = new Set([
      ...snap.garrisons.map((g) => g.aiRole),
      ...Array.from(snap.marchRoleById.values()),
    ]);
    expect(roles.has("DEFENSE")).toBe(true);
    expect(roles.has("PATROL")).toBe(true);
    expect(roles.has("ENGINEER_CONVOY")).toBe(true);
    expect(roles.has("RIVAL")).toBe(true);
  });

  it("이름표 우선순위 충돌 시 낮은 우선순위(AI)를 숨기고 3단계 LOD 및 군단 표시 상한을 준수한다", () => {
    const reg = new LabelCollisionRegistry();
    const mine = reg.tryPlace(100, 100, 90, 18, {
      priority: LABEL_PRIORITY.MY_UNIT,
      maxShiftSteps: 2,
      hideOnOverlap: false,
    });
    expect(mine).not.toBeNull();

    // 같은 위치에 AI 라벨을 maxShiftSteps=0으로 두면 숨김(null) 처리
    const aiHidden = reg.tryPlace(100, 100, 90, 18, {
      priority: LABEL_PRIORITY.AI_UNIT,
      maxShiftSteps: 0,
      hideOnOverlap: true,
    });
    expect(aiHidden).toBeNull();

    // 3단계 LOD
    expect(resolveMapLabelLod(0.5)).toBe("STRATEGIC");
    expect(resolveMapLabelLod(1.0)).toBe("DEFAULT");
    expect(resolveMapLabelLod(1.35)).toBe("DETAIL");

    // 군단 통합 임계치(10) 및 표시 상한(99+)
    expect(CORPS_COLLAPSE_THRESHOLD).toBe(10);
    expect(CORPS_DISPLAY_CAP).toBe(99);
    expect(formatCorpsCountBadge(12)).toBe("×12");
    expect(formatCorpsCountBadge(150)).toBe("×99+");
  });
});
