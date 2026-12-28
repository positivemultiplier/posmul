import {
  collectRiverShorelineEdgeIndices,
  resolveMountainPropVariant,
  resolveProvinceBiomeTint,
} from "../biome-and-shoreline-policy";

describe("biome-and-shoreline-policy", () => {
  it("고립된 1타일 강물은 4면 모두 호안 경계로 판정한다", () => {
    const riverSet = new Set(["10,10"]);
    expect(collectRiverShorelineEdgeIndices(10, 10, riverSet)).toEqual([0, 1, 2, 3]);
  });

  it("사방이 강물로 둘러싸인 중앙 수면 타일은 내부 경계선이 0개다", () => {
    const riverSet = new Set(["10,10", "11,10", "10,11", "9,10", "10,9"]);
    expect(collectRiverShorelineEdgeIndices(10, 10, riverSet)).toEqual([]);
  });

  it("인접한 2타일 수로는 서로 맞닿은 변만 제외하고 외곽 3면만 호안으로 반환한다", () => {
    // SQUARE_DIRECTIONS[0] = (+1, 0), [2] = (-1, 0)
    const riverSet = new Set(["10,10", "11,10"]);
    expect(collectRiverShorelineEdgeIndices(10, 10, riverSet)).toEqual([1, 2, 3]);
    expect(collectRiverShorelineEdgeIndices(11, 10, riverSet)).toEqual([0, 1, 3]);
  });

  it("10주 주요 권역(유주·량주·사예·양주)은 서로 구분되는 바이옴 색조를 가진다", () => {
    const youzhou = resolveProvinceBiomeTint("youzhou");
    const liangzhou = resolveProvinceBiomeTint("liangzhou");
    const sili = resolveProvinceBiomeTint("sili");
    const yangzhou = resolveProvinceBiomeTint("yangzhou");

    expect(youzhou).not.toBeNull();
    expect(liangzhou).not.toBeNull();
    expect(sili).not.toBeNull();
    expect(yangzhou).not.toBeNull();
    expect(new Set([youzhou!.color, liangzhou!.color, sili!.color, yangzhou!.color]).size).toBe(4);
    expect(resolveProvinceBiomeTint("jizhou")).toBeNull();
  });

  it("산맥 프롭 변형은 좌표에 따라 좌우 반전과 스케일이 결정론적으로 분산된다", () => {
    const flips = new Set<boolean>();
    for (let q = 0; q < 6; q++) {
      for (let r = 0; r < 6; r++) {
        const v = resolveMountainPropVariant(q, r);
        flips.add(v.flipX);
        expect(v.widthMult).toBeGreaterThanOrEqual(0.9);
        expect(v.widthMult).toBeLessThanOrEqual(1.15);
        expect(v.groundOffsetRatio).toBeGreaterThanOrEqual(0.28);
        expect(v.groundOffsetRatio).toBeLessThanOrEqual(0.37);
      }
    }
    expect(flips.size).toBe(2);
    expect(resolveMountainPropVariant(14, 29)).toEqual(resolveMountainPropVariant(14, 29));
  });
});
