import { buildSurroundingTacticalStructures, CITY_BURN_DURATION_MS } from "../battlefield-structures";
import {
  applyServerStateToTacticalStructures,
  CITY_BURN_REVIVE_MERIT_REWARD,
  CITY_BURN_REVIVE_RESERVE_REWARD,
  createDefaultCityBurnAndStructuresState,
  evaluateCityBurnCapture,
  evaluateCityBurnDeclare,
  evaluateTacticalStructureResolution,
  hydrateCityBurnAndStructuresState,
} from "../cheonha-city-burn-and-structures-policy";

describe("MOD-35 cheonha-city-burn-and-structures-policy", () => {
  it("persists keypoint capture and tower destruction idempotently and projects onto structures", () => {
    const base = buildSurroundingTacticalStructures(60, 60, 0, 120);
    const kp = base.find((s) => s.kind === "KEYPOINT")!;
    const tower = base.find((s) => s.kind === "ARROW_TOWER")!;

    let state = createDefaultCityBurnAndStructuresState();
    const res1 = evaluateTacticalStructureResolution({
      state,
      structureId: kp.id,
      kind: kp.kind,
      name: kp.name,
      rewardAmount: kp.rewardAmount,
    });
    expect(res1.ok).toBe(true);
    if (!res1.ok) return;
    expect(res1.foodGain).toBe(kp.rewardAmount);
    expect(res1.heatDelta).toBe(1_500_000);
    state = res1.nextState;

    // 중복 점령 방지
    const dup = evaluateTacticalStructureResolution({
      state,
      structureId: kp.id,
      kind: kp.kind,
      name: kp.name,
      rewardAmount: kp.rewardAmount,
    });
    expect(dup.ok).toBe(false);

    // 적 화살탑 파괴
    const res2 = evaluateTacticalStructureResolution({
      state,
      structureId: tower.id,
      kind: tower.kind,
      name: tower.name,
      rewardAmount: tower.rewardAmount,
    });
    expect(res2.ok).toBe(true);
    if (!res2.ok) return;
    expect(res2.woodGain).toBe(tower.rewardAmount);
    expect(res2.foodGain).toBe(0);
    state = hydrateCityBurnAndStructuresState(res2.nextState);

    const projected = applyServerStateToTacticalStructures(base, state);
    expect(projected.find((s) => s.id === kp.id)?.owner).toBe("MINE");
    expect(projected.find((s) => s.id === tower.id)).toBeUndefined();
  });

  it("grants [부흥의 시작] buff and rewards when captured within 30-minute burn window", () => {
    const t0 = 1_800_000_000_000;
    const decl = evaluateCityBurnDeclare({
      state: createDefaultCityBurnAndStructuresState(),
      cityId: "city-luoyang",
      cityName: "낙양",
      nowMs: t0,
    });
    expect(decl.ok).toBe(true);
    if (!decl.ok) return;
    expect(decl.status.phase).toBe("BURNING");

    const cap = evaluateCityBurnCapture({
      state: decl.nextState,
      cityId: "city-luoyang",
      cityName: "낙양",
      nowMs: t0 + 10 * 60 * 1000,
    });
    expect(cap.ok).toBe(true);
    if (!cap.ok) return;
    expect(cap.status.phase).toBe("REVIVED");
    expect(cap.status.recruitSpeedBonusPct).toBe(20);
    expect(cap.status.mobilizeSpeedBonusPct).toBe(40);
    expect(cap.meritGain).toBe(CITY_BURN_REVIVE_MERIT_REWARD);
    expect(cap.reserveTroopsGain).toBe(CITY_BURN_REVIVE_RESERVE_REWARD);
  });

  it("marks city as RUINED with zero bonus if captured after 30-minute burn deadline", () => {
    const t0 = 1_800_000_000_000;
    const decl = evaluateCityBurnDeclare({
      state: createDefaultCityBurnAndStructuresState(),
      cityId: "city-xuchang",
      cityName: "허창",
      nowMs: t0,
    });
    expect(decl.ok).toBe(true);
    if (!decl.ok) return;

    const expired = evaluateCityBurnCapture({
      state: decl.nextState,
      cityId: "city-xuchang",
      cityName: "허창",
      nowMs: t0 + CITY_BURN_DURATION_MS + 1000,
    });
    expect(expired.ok).toBe(true);
    if (!expired.ok) return;
    expect(expired.status.phase).toBe("RUINED");
    expect(expired.meritGain).toBe(0);
    expect(expired.reserveTroopsGain).toBe(0);
  });
});
