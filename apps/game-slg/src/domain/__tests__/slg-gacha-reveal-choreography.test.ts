import {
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
});
