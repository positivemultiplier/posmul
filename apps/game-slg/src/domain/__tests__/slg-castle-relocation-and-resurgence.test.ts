import type { HexTileEntity } from "@/domain/entities/game-models";
import { buildReservedStructureFootprintKeys } from "@/domain/services/map-footprint-policy";
import {
  cancelRelocationPlot,
  completePlotImmediately,
  createInitialCastleRelocationState,
  executeCastleRelocation,
  executeResurgence,
  formatDurationKorean,
  getReorgPvpDamageMultiplier,
  isPlotReady,
  isReorgActive,
  PLOT_BUILD_COOLDOWN_MS,
  PLOT_BUILD_DURATION_MS,
  RELOCATION_COOLDOWN_MS,
  REORG_PVP_DAMAGE_MULTIPLIER,
  REORG_STATE_DURATION_MS,
  RESURGENCE_COOLDOWN_MS,
  startRelocationPlot,
  validatePlotSite,
  validateResurgence,
} from "@/domain/services/castle-relocation-policy";

function makeTile(overrides: Partial<HexTileEntity> = {}): Pick<HexTileEntity, "q" | "r" | "terrain" | "ownerPlayerId"> {
  return {
    q: 24,
    r: 95,
    terrain: "PLAIN",
    ownerPlayerId: null,
    ...overrides,
  };
}

describe("주성 이전(부지 건설 → 이전) 및 재기 도메인 정책", () => {
  const BASE_NOW = 1_700_000_000_000;

  it("무귀속/본인 토지에 부지 건설을 시작하고 30분 경과 후 주성 이전 및 24시간 쿨타임이 적용된다", () => {
    const state = createInitialCastleRelocationState({ q: 16, r: 102 });
    const tile = makeTile({ q: 25, r: 94 });
    expect(validatePlotSite({ tile, myPlayerId: "p1", state, nowMs: BASE_NOW })).toEqual({ ok: true });

    const building = startRelocationPlot({ state, q: 25, r: 94, nowMs: BASE_NOW, speedMultiplier: 1 });
    expect(building.activePlot?.completesAtMs).toBe(BASE_NOW + PLOT_BUILD_DURATION_MS);
    expect(isPlotReady(building.activePlot, BASE_NOW + 60_000)).toBe(false);

    // 완공 전 이전 불가
    const tooEarly = executeCastleRelocation({ state: building, nowMs: BASE_NOW + 60_000 });
    expect(tooEarly.ok).toBe(false);

    // 30분 경과 후 이전 성공
    const afterBuildMs = BASE_NOW + PLOT_BUILD_DURATION_MS;
    const relocated = executeCastleRelocation({ state: building, nowMs: afterBuildMs });
    expect(relocated.ok).toBe(true);
    if (!relocated.ok) return;
    expect(relocated.destination).toEqual({ q: 25, r: 94 });
    expect(relocated.nextState.homeCoord).toEqual({ q: 25, r: 94 });
    expect(relocated.nextState.activePlot).toBeNull();

    // 부지 건설 4시간 쿨타임 및 이전 24시간 쿨타임 검증
    const nextTile = makeTile({ q: 26, r: 94 });
    expect(validatePlotSite({ tile: nextTile, myPlayerId: "p1", state: relocated.nextState, nowMs: afterBuildMs }).ok).toBe(false);

    const afterPlotCd = BASE_NOW + PLOT_BUILD_COOLDOWN_MS + 1000;
    const builtAgain = completePlotImmediately(
      startRelocationPlot({ state: relocated.nextState, q: 26, r: 94, nowMs: afterPlotCd }),
      afterPlotCd
    );
    const blockedBy24h = executeCastleRelocation({ state: builtAgain, nowMs: afterPlotCd });
    expect(blockedBy24h.ok).toBe(false);

    const after24h = afterBuildMs + RELOCATION_COOLDOWN_MS + 1000;
    const okAfter24h = executeCastleRelocation({ state: builtAgain, nowMs: after24h });
    expect(okAfter24h.ok).toBe(true);
  });

  it("산맥/강 또는 인접 6칸에 타 군주 토지가 있으면 부지 건설이 차단된다", () => {
    const state = createInitialCastleRelocationState({ q: 16, r: 102 });
    expect(
      validatePlotSite({ tile: makeTile({ terrain: "MOUNTAIN" }), myPlayerId: "p1", state, nowMs: BASE_NOW }).ok
    ).toBe(false);
    expect(
      validatePlotSite({
        tile: makeTile({ q: 24, r: 95 }),
        myPlayerId: "p1",
        state,
        nowMs: BASE_NOW,
        neighborTiles: [makeTile({ q: 25, r: 95, ownerPlayerId: "enemy-1" })],
      }).ok
    ).toBe(false);

    // 건설 중 부지 철거 시 activePlot이 비워진다
    const building = startRelocationPlot({ state, q: 24, r: 95, nowMs: BASE_NOW });
    expect(building.activePlot).not.toBeNull();
    const cancelled = cancelRelocationPlot(building);
    expect(cancelled.activePlot).toBeNull();
  });

  it("본 지역 재기는 정돈 상태 없이 본 지역 안전 좌표로 이동하고 3일 쿨타임이 적용된다", () => {
    const state = createInitialCastleRelocationState({ q: 16, r: 102 });
    const res = executeResurgence({
      state,
      mode: "CURRENT_REGION",
      hasAlliance: true,
      nowMs: BASE_NOW,
      seed: 1,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.enteredReorg).toBe(false);
    expect(isReorgActive(res.nextState, BASE_NOW)).toBe(false);
    expect(res.destination).not.toEqual({ q: 16, r: 102 });

    // 3일 쿨타임 중 재기 불가
    const blocked = validateResurgence({
      state: res.nextState,
      mode: "CURRENT_REGION",
      hasAlliance: true,
      nowMs: BASE_NOW + RESURGENCE_COOLDOWN_MS - 10_000,
    });
    expect(blocked.ok).toBe(false);
  });

  it("지역 선택 재기는 동맹 탈퇴 필수이며, 성공 시 시작 지역 변경 + 36시간 정돈 상태(PvP 피해 -50%)에 진입한다", () => {
    const state = createInitialCastleRelocationState({ q: 16, r: 102 });

    // 동맹 소속 시 차단
    const blockedAlly = executeResurgence({
      state,
      mode: "SELECT_REGION",
      hasAlliance: true,
      targetRegionId: "BLUE_TOP_HOME",
      nowMs: BASE_NOW,
    });
    expect(blockedAlly.ok).toBe(false);

    // 무소속 시 성공 + 36시간 정돈 상태
    const res = executeResurgence({
      state,
      mode: "SELECT_REGION",
      hasAlliance: false,
      targetRegionId: "BLUE_TOP_HOME",
      nowMs: BASE_NOW,
      seed: 0,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.enteredReorg).toBe(true);
    expect(res.nextState.startRegionId).toBe("BLUE_TOP_HOME");
    expect(res.nextState.reorgUntilMs).toBe(BASE_NOW + REORG_STATE_DURATION_MS);
    expect(isReorgActive(res.nextState, BASE_NOW + 1000)).toBe(true);
    expect(getReorgPvpDamageMultiplier(res.nextState, BASE_NOW + 1000)).toBe(REORG_PVP_DAMAGE_MULTIPLIER);
    expect(isReorgActive(res.nextState, BASE_NOW + REORG_STATE_DURATION_MS + 1)).toBe(false);
  });

  it("한국어 시간 포맷터가 일/시간/분/초를 정확히 표기한다", () => {
    expect(formatDurationKorean(RESURGENCE_COOLDOWN_MS)).toBe("3일");
    expect(formatDurationKorean(REORG_STATE_DURATION_MS)).toBe("1일 12시간");
    expect(formatDurationKorean(PLOT_BUILD_DURATION_MS)).toBe("30분");
  });

  it("예약 풋프린트에 2×2 주성 및 2×2 이전 부지 4칸이 모두 포함된다", () => {
    const reserved = buildReservedStructureFootprintKeys({
      cities: [],
      players: [{ homeQ: 16, homeR: 102 }],
      activePlot: { q: 22, r: 98 },
    });
    expect(reserved.castleFootprintKeys.size).toBe(4);
    expect(reserved.plotFootprintKeys.size).toBe(4);
    expect(reserved.allReservedKeys.has("16,102")).toBe(true);
    expect(reserved.allReservedKeys.has("17,103")).toBe(true);
    expect(reserved.allReservedKeys.has("22,98")).toBe(true);
    expect(reserved.allReservedKeys.has("23,99")).toBe(true);
  });
});
