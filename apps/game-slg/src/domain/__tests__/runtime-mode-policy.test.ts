import {
  buildQuickDevTestJoinPayload,
  resolveEffectiveServerSpeedMultiplier,
  resolveRuntimeModeBadge,
  SERVER_DEV_SPEED_PRESETS,
  validateTileRoadToggle,
} from "../services/runtime-mode-policy";

describe("runtime-mode-policy (실서버 단일 엔진 · DEV 배속 · 모드 배지 SSOT)", () => {
  it("정식 라이브 시즌(isTestSandbox=false)은 설정값과 무관하게 항상 1×로 고정된다", () => {
    expect(
      resolveEffectiveServerSpeedMultiplier({ isTestSandbox: false, speedMultiplier: 30 })
    ).toBe(1);
    expect(
      resolveEffectiveServerSpeedMultiplier({ isTestSandbox: false, speedMultiplier: 10 })
    ).toBe(1);
  });

  it("실서버 DEV 테스트 샌드박스(isTestSandbox!==false)는 1~30× 배속을 그대로 반영하고 범위를 안전 클램프한다", () => {
    for (const preset of SERVER_DEV_SPEED_PRESETS) {
      expect(
        resolveEffectiveServerSpeedMultiplier({ isTestSandbox: true, speedMultiplier: preset })
      ).toBe(preset);
    }
    expect(
      resolveEffectiveServerSpeedMultiplier({ isTestSandbox: undefined, speedMultiplier: 10 })
    ).toBe(10);
    expect(
      resolveEffectiveServerSpeedMultiplier({ isTestSandbox: true, speedMultiplier: 999 })
    ).toBe(30);
    expect(
      resolveEffectiveServerSpeedMultiplier({ isTestSandbox: true, speedMultiplier: 0 })
    ).toBe(1);
  });

  it("상단 HUD 모드 배지가 로컬 체험(동결) / 실서버 DEV / 실서버 LIVE를 명확히 구분한다", () => {
    const guest = resolveRuntimeModeBadge({
      isGuestPreview: true,
      isAuthenticated: false,
      isTestSandbox: true,
      speedMultiplier: 10,
    });
    expect(guest.mode).toBe("GUEST_LOCAL");
    expect(guest.label).toContain("로컬 체험");

    const dev = resolveRuntimeModeBadge({
      isGuestPreview: false,
      isAuthenticated: true,
      isTestSandbox: true,
      speedMultiplier: 10,
    });
    expect(dev.mode).toBe("SERVER_DEV");
    expect(dev.label).toBe("실서버 DEV · 10×");

    const live = resolveRuntimeModeBadge({
      isGuestPreview: false,
      isAuthenticated: true,
      isTestSandbox: false,
      speedMultiplier: 10,
    });
    expect(live.mode).toBe("SERVER_LIVE");
    expect(live.label).toBe("실서버 LIVE");
  });

  it("1클릭 실서버 DEV 테스트 진입 페이로드가 유효한 닉네임·진영·직업·스타터 무장을 생성한다", () => {
    const payload = buildQuickDevTestJoinPayload(1700000123456);
    expect(payload.nickname).toBe("DEV군주_3456");
    expect(payload.loungeFaction).toBe("SHU");
    expect(payload.loungeRole).toBe("ENGINEER");
    expect(payload.starterGeneralCode).toBe("ZHAO_YUN");
  });

  it("validateTileRoadToggle이 본인 일반 영토만 도로 전환·해제를 허용하고 본성 2×2·성채·타인 영토를 차단한다", () => {
    expect(
      validateTileRoadToggle({
        tile: { q: 12, r: 10, ownerPlayerId: "p1", cityId: null, isRoad: false },
        playerId: "p1",
        playerHomeQ: 10,
        playerHomeR: 10,
        nextIsRoad: true,
      }).ok
    ).toBe(true);
    expect(
      validateTileRoadToggle({
        tile: { q: 12, r: 10, ownerPlayerId: "p1", cityId: null, isRoad: true },
        playerId: "p1",
        playerHomeQ: 10,
        playerHomeR: 10,
        nextIsRoad: false,
      }).ok
    ).toBe(true);
    expect(
      validateTileRoadToggle({
        tile: { q: 11, r: 11, ownerPlayerId: "p1", cityId: null, isRoad: false },
        playerId: "p1",
        playerHomeQ: 10,
        playerHomeR: 10,
        nextIsRoad: true,
      }).ok
    ).toBe(false);
    expect(
      validateTileRoadToggle({
        tile: { q: 15, r: 15, ownerPlayerId: "p2", cityId: null, isRoad: false },
        playerId: "p1",
        playerHomeQ: 10,
        playerHomeR: 10,
        nextIsRoad: true,
      }).ok
    ).toBe(false);
  });
});
