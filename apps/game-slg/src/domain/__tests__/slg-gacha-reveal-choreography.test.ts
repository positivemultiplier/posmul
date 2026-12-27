import {
  buildBatch20RevealPlan,
  buildGachaAutoFlipSchedule,
  resolveCardBeatTiming,
  resolveFlipImpactLevel,
  resolvePullAgainLabel,
} from "@/domain/services/gacha-reveal-choreography";

describe("Gacha Reveal Auto-Flip Choreography (뽑기 자동 순차 뒤집기)", () => {
  it("schedules 5-pull cards sequentially with longer tension beats for 4★ and 5★", () => {
    const schedule = buildGachaAutoFlipSchedule([3, 3, 4, 5, 3]);
    expect(schedule).toHaveLength(5);
    expect(schedule[0]!.delayMs).toBe(300);
    // 3★ -> 3★ gap (165ms) < 3★ -> 4★ gap (250ms) < 4★ -> 5★ gap (440ms)
    const gap01 = schedule[1]!.delayMs - schedule[0]!.delayMs;
    const gap12 = schedule[2]!.delayMs - schedule[1]!.delayMs;
    const gap23 = schedule[3]!.delayMs - schedule[2]!.delayMs;
    expect(gap01).toBe(165);
    expect(gap12).toBe(250);
    expect(gap23).toBe(440);
    expect(schedule[3]!.impact).toBe("LEGENDARY");
    expect(schedule[2]!.impact).toBe("EPIC");
    expect(schedule[0]!.impact).toBe("COMMON");
  });

  it("compresses cadence for 20-pull batches and fastMode so reveals stay snappy", () => {
    const rarities20 = Array.from({ length: 20 }, (_, i) => (i === 19 ? 5 : i % 5 === 0 ? 4 : 3));
    const normal20 = buildGachaAutoFlipSchedule(rarities20);
    const fast20 = buildGachaAutoFlipSchedule(rarities20, { fastMode: true });
    expect(normal20[19]!.delayMs).toBeLessThan(2600);
    expect(fast20[19]!.delayMs).toBeLessThan(normal20[19]!.delayMs);
    expect(resolveFlipImpactLevel(5)).toBe("LEGENDARY");
  });

  it("formats pull-again button labels for 1-pull, 5-pull, and 20-pull", () => {
    expect(resolvePullAgainLabel(1)).toBe("다시 뽑기");
    expect(resolvePullAgainLabel(5)).toBe("5연속 재도전 🔥");
    expect(resolvePullAgainLabel(20)).toBe("20연속 재도전 🔥");
  });

  it("computes tabletop charge, flash, and cut-in interrupt timings by rarity and duplicate status", () => {
    const t3 = resolveCardBeatTiming({ rarity: 3, isDuplicate: false });
    const t4 = resolveCardBeatTiming({ rarity: 4, isDuplicate: false });
    const t5New = resolveCardBeatTiming({ rarity: 5, isDuplicate: false });
    const t5Dup = resolveCardBeatTiming({ rarity: 5, isDuplicate: true });
    const t5Fast = resolveCardBeatTiming({ rarity: 5, isDuplicate: false, fastMode: true });

    expect(t3.chargeMs).toBe(0);
    expect(t3.flashMs).toBe(0);
    expect(t3.interruptForCutin).toBe(false);

    expect(t4.chargeMs).toBeGreaterThan(0);
    expect(t4.flashMs).toBeGreaterThan(0);
    expect(t4.interruptForCutin).toBe(false);

    expect(t5New.chargeMs).toBeGreaterThan(t4.chargeMs);
    expect(t5New.flashMs).toBeGreaterThan(t4.flashMs);
    expect(t5New.interruptForCutin).toBe(true);

    expect(t5Dup.interruptForCutin).toBe(false);
    expect(t5Fast.interruptForCutin).toBe(false);
    expect(t5Fast.chargeMs).toBeLessThan(t5New.chargeMs);
  });

  it("builds 20-pull highlight plan: highlights only NEW 5★ in live mode and sorts grid 5★→4★→3★", () => {
    const items = [
      { id: "c1", rarity: 3, isDuplicate: true },
      { id: "e1", rarity: 4, isDuplicate: false },
      { id: "l-dup", rarity: 5, isDuplicate: true },
      { id: "c2", rarity: 3, isDuplicate: false },
      { id: "l-new1", rarity: 5, isDuplicate: false },
      { id: "e2", rarity: 4, isDuplicate: true },
      { id: "c3", rarity: 3, isDuplicate: true },
      { id: "c4", rarity: 3, isDuplicate: false },
      { id: "l-new2", rarity: 5, isDuplicate: false },
      { id: "c5", rarity: 3, isDuplicate: true },
    ];

    const plan = buildBatch20RevealPlan(items, (it) => ({ rarity: it.rarity, isDuplicate: it.isDuplicate }), {
      fastMode: false,
      isSimulation: false,
      settings: { autoDismantle3Star: true, autoDismantle4Star: false, autoPromoteDuplicates: true },
    });

    expect(plan.isBatchHighlightMode).toBe(true);
    // 실전 모드에서는 신규 5★ 2명(인덱스 4, 8)만 강림 컷인 하이라이트
    expect(plan.highlightIndices).toEqual([4, 8]);
    // 결과 그리드는 5★ 신규 → 5★ 중복 → 4★ 신규 → 4★ 중복 → 3★ 순 정렬
    expect(plan.sortedEntries.slice(0, 4).map((e) => e.item.id)).toEqual([
      "l-new1",
      "l-new2",
      "l-dup",
      "e1",
    ]);
    // 3★ 자동 분해(5장 × 15) + 중복 5★ 돌파(60) + 중복 4★ 돌파(25) = 160 전법점
    expect(plan.summary.fiveStarCount).toBe(3);
    expect(plan.summary.newFiveStarCount).toBe(2);
    expect(plan.summary.autoDismantledCount).toBe(5);
    expect(plan.summary.totalTacticPoints).toBe(160);

    // fastMode에서는 컷인 하이라이트 없이 바로 결과판 직행
    const fastPlan = buildBatch20RevealPlan(items, (it) => ({ rarity: it.rarity, isDuplicate: it.isDuplicate }), {
      fastMode: true,
    });
    expect(fastPlan.highlightIndices).toEqual([]);
  });
});
