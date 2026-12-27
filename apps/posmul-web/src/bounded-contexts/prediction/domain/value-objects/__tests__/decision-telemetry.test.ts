import {
  buildMicroMirrorFeedback,
  calculateStakeConvictionRatio,
  clampDeliberationSec,
  computeRevealedConfidence,
  resolveConvictionAmounts,
} from "../decision-telemetry.types";

describe("decision-telemetry pure helpers", () => {
  it("clampDeliberationSec은 0~86400초 범위로 안전하게 변환한다", () => {
    expect(clampDeliberationSec(-500)).toBe(0);
    expect(clampDeliberationSec(45400)).toBe(45);
    expect(clampDeliberationSec(200_000_000)).toBe(86400);
  });

  it("calculateStakeConvictionRatio는 보유 PMP 대비 참여 비율을 0~1 사이로 계산한다", () => {
    expect(calculateStakeConvictionRatio(1000, 10000)).toBe(0.1);
    expect(calculateStakeConvictionRatio(5000, 2000)).toBe(1);
    expect(calculateStakeConvictionRatio(0, 1000)).toBe(0);
  });

  it("computeRevealedConfidence는 참여 비율·숙고시간·열람여부에 따라 0.50~0.95 확신도를 산출한다", () => {
    const low = computeRevealedConfidence({
      stakeConvictionRatio: 0.01,
      deliberationSec: 2,
      viewedBriefing: false,
      viewedAiForecasts: false,
    });
    const high = computeRevealedConfidence({
      stakeConvictionRatio: 0.5,
      deliberationSec: 90,
      viewedBriefing: true,
      viewedAiForecasts: true,
    });

    expect(low).toBeGreaterThanOrEqual(0.5);
    expect(low).toBeLessThan(0.6);
    expect(high).toBe(0.95);
  });

  it("resolveConvictionAmounts는 최소·최대 참여 PMP 한도 내로 3단 확신 칩을 보정한다", () => {
    const defaults = resolveConvictionAmounts(100, 50000);
    expect(defaults.map((p) => p.amount)).toEqual([100, 500, 1500]);

    const highMin = resolveConvictionAmounts(300, 1000);
    expect(highMin.map((p) => p.amount)).toEqual([300, 900, 1000]);
  });

  it("buildMicroMirrorFeedback은 행동 시그널에 맞는 의사결정 DNA 피드백을 반환한다", () => {
    const contrarian = buildMicroMirrorFeedback({
      optionProb: 0.28,
      stakeAmount: 500,
      viewedBriefing: true,
      viewedAiForecasts: true,
      deliberationSec: 40,
    });
    expect(contrarian.badge).toBe("역발상 배짱 DNA");
    expect(contrarian.tone).toBe("purple");

    const crossVerify = buildMicroMirrorFeedback({
      optionProb: 0.62,
      stakeAmount: 500,
      viewedBriefing: true,
      viewedAiForecasts: true,
      deliberationSec: 55,
    });
    expect(crossVerify.badge).toBe("입체 교차검증 DNA");
    expect(crossVerify.tone).toBe("emerald");

    const boldMove = buildMicroMirrorFeedback({
      optionProb: 0.6,
      stakeAmount: 1500,
      minimumStake: 100,
      viewedBriefing: false,
      viewedAiForecasts: false,
      deliberationSec: 25,
    });
    expect(boldMove.badge).toBe("승부처 결단력 DNA");
    expect(boldMove.tone).toBe("amber");

    const quickSnap = buildMicroMirrorFeedback({
      optionProb: 0.58,
      stakeAmount: 100,
      viewedBriefing: false,
      viewedAiForecasts: false,
      deliberationSec: 6,
      isQuickVote: true,
    });
    expect(quickSnap.badge).toBe("직관 스냅샷 DNA");
    expect(quickSnap.tone).toBe("sky");
  });
});
