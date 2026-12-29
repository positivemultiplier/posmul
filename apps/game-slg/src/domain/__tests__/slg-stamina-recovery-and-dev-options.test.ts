/* eslint-disable no-restricted-imports */
import {
  guestDispatchMarch,
  guestGrantDevResources,
  guestInstantRestoreAllStamina,
  guestTickStaminaRecovery,
} from "@/application/guest-local-engine";
import { applyGuestPreviewSnapshot } from "@/application/guest-preview-snapshot";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { HexTileEntity } from "@/domain/entities/game-models";
import {
  DEFAULT_DEV_TEST_OPTIONS,
  FAST_QA_DEV_TEST_OPTIONS,
  formatActiveDevTestBadge,
  isAnyDevTestOptionActive,
  sanitizeDevTestOptions,
} from "@/domain/services/dev-test-options";

function buildSnapshot(): WorldSnapshotDto {
  const nowIso = new Date().toISOString();
  const tiles: HexTileEntity[] = [];
  for (let q = 1; q <= 20; q++) {
    for (let r = 1; r <= 20; r++) {
      tiles.push({
        seasonId: "season-s1",
        q,
        r,
        terrain: "FARM",
        resourceType: "FOOD",
        resourceLevel: 2,
        ownerPlayerId: null,
        ownerAllianceId: null,
        cityId: null,
        garrisonPower: 500,
        buildingType: "NONE",
      });
    }
  }
  return applyGuestPreviewSnapshot({
    season: {
      id: "season-s1",
      code: "S1",
      name: "시즌 1 · 삼국정립",
      status: "ACTIVE",
      mapSize: 20,
      speedMultiplier: 1,
      holdDurationSeconds: 180,
      nightShieldStartHour: 0,
      nightShieldEndHour: 0,
      newbieShieldHours: 0,
      accumulatedGameSeconds: 0,
      speedChangedAt: nowIso,
      isTestSandbox: true,
    },
    tiles,
    cities: [],
    alliances: [],
    players: [],
    activeMarches: [],
    chatMessages: [],
    allGenerals: [],
    worldBosses: [],
    activeRallies: [],
    myPlayer: null,
    myGenerals: [],
    mySquads: [],
    myEquipments: [],
    myBattleReports: [],
    serverNowIso: nowIso,
  });
}

describe("실제 기본 체력 자동 회복 & DEV 통합 테스트 옵션", () => {
  test("본성 대기(IDLE) 장수는 실제 1× 속도에서 분당 +30(2초당 +1)으로 소수점 손실 없이 누적 회복하고, 행군(MARCHING) 중에는 회복하지 않는다", () => {
    const base = buildSnapshot();
    const sq1 = base.mySquads[0]!;
    const sq2 = base.mySquads[1]!;

    const prepared: WorldSnapshotDto = {
      ...base,
      mySquads: base.mySquads.map((s) =>
        s.id === sq1.id
          ? { ...s, status: "IDLE" }
          : s.id === sq2.id
            ? { ...s, status: "MARCHING" }
            : s
      ),
      myGenerals: base.myGenerals.map((g) =>
        g.id === sq1.commanderPgId || g.id === sq2.commanderPgId ? { ...g, stamina: 50 } : g
      ),
    };

    // 1초 경과 (0.5 누적 → 아직 정수 +0, carry=0.5 유지)
    const tick1 = guestTickStaminaRecovery({
      snapshot: prepared,
      elapsedSec: 1,
      staminaRecoveryMultiplier: 1,
    });
    expect(tick1.changed).toBe(false);
    expect(tick1.carryByGeneralId[sq1.commanderPgId!]).toBeCloseTo(0.5, 4);

    // 추가 1초 경과 (누적 1.0 → +1 회복! 50 → 51, 행군 중인 sq2는 그대로 50)
    const tick2 = guestTickStaminaRecovery({
      snapshot: tick1.snapshot,
      elapsedSec: 1,
      carryByGeneralId: tick1.carryByGeneralId,
      staminaRecoveryMultiplier: 1,
    });
    expect(tick2.changed).toBe(true);
    expect(tick2.snapshot.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina).toBe(51);
    expect(tick2.snapshot.myGenerals.find((g) => g.id === sq2.commanderPgId)!.stamina).toBe(50);

    // 1분(60초) 경과 → +30 회복 (51 → 81)
    const tick60 = guestTickStaminaRecovery({
      snapshot: tick2.snapshot,
      elapsedSec: 60,
      carryByGeneralId: tick2.carryByGeneralId,
      staminaRecoveryMultiplier: 1,
    });
    expect(tick60.snapshot.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina).toBe(81);
  });

  test("야외 일반 타일 주둔(GARRISONED)은 분당 +10 자연 회복, DEV 20× 배속 시 20배 빠르게 회복하며 최대 100을 넘지 않는다", () => {
    const base = buildSnapshot();
    const sq1 = base.mySquads[0]!;
    const fieldQ = Math.min(20, base.myPlayer!.homeQ + 4);
    const fieldR = base.myPlayer!.homeR;

    const prepared: WorldSnapshotDto = {
      ...base,
      mySquads: base.mySquads.map((s) =>
        s.id === sq1.id ? { ...s, status: "GARRISONED", currentQ: fieldQ, currentR: fieldR } : s
      ),
      myGenerals: base.myGenerals.map((g) => (g.id === sq1.commanderPgId ? { ...g, stamina: 40 } : g)),
    };

    const real60 = guestTickStaminaRecovery({
      snapshot: prepared,
      elapsedSec: 60,
      staminaRecoveryMultiplier: 1,
    });
    expect(real60.snapshot.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina).toBe(50);

    const devBoost = guestTickStaminaRecovery({
      snapshot: real60.snapshot,
      elapsedSec: 30,
      staminaRecoveryMultiplier: 20,
    });
    expect(devBoost.snapshot.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina).toBe(100);
  });

  test("DEV 무한 체력(ignoreStaminaCost) 및 즉시 행군(marchSpeedMultiplierOverride=100) 옵션이 정상 동작하고, 기본값은 실제 규칙을 지킨다", () => {
    const base = buildSnapshot();
    const sq1 = base.mySquads[0]!;
    const targetQ = base.myPlayer!.homeQ + 2;
    const targetR = base.myPlayer!.homeR;

    const zeroStaminaSnap: WorldSnapshotDto = {
      ...base,
      myGenerals: base.myGenerals.map((g) => (g.id === sq1.commanderPgId ? { ...g, stamina: 0 } : g)),
    };

    // 실제 기본(ignoreStaminaCost=false): 체력 0이면 출진 차단
    const blocked = guestDispatchMarch(zeroStaminaSnap, {
      squadId: sq1.id,
      targetQ,
      targetR,
      enforceAdjacencyRule: false,
    });
    expect(blocked.ok).toBe(false);

    // DEV 무한 체력 + 즉시 행군(100×): 체력 0이어도 0.5초 즉시 출진 및 체력 소모 0
    const devMarch = guestDispatchMarch(zeroStaminaSnap, {
      squadId: sq1.id,
      targetQ,
      targetR,
      enforceAdjacencyRule: false,
      ignoreStaminaCost: true,
      marchSpeedMultiplierOverride: 100,
    });
    expect(devMarch.ok).toBe(true);
    if (!devMarch.ok) return;
    expect(devMarch.staminaSpent).toBe(0);
    expect(devMarch.durationSec).toBe(0.5);
  });

  test("DEV 1클릭 체력 100% 회복 · 자원+예비병 지급 · 기본값/배지 헬퍼가 일관되게 동작한다", () => {
    expect(isAnyDevTestOptionActive(DEFAULT_DEV_TEST_OPTIONS)).toBe(false);
    expect(formatActiveDevTestBadge(DEFAULT_DEV_TEST_OPTIONS)).toBeNull();
    expect(isAnyDevTestOptionActive(FAST_QA_DEV_TEST_OPTIONS)).toBe(true);
    expect(formatActiveDevTestBadge(FAST_QA_DEV_TEST_OPTIONS)).toContain("행군즉시");
    expect(formatActiveDevTestBadge(FAST_QA_DEV_TEST_OPTIONS)).toContain("체력∞");
    expect(sanitizeDevTestOptions({ marchSpeedMultiplier: 999, infiniteStamina: true })).toEqual({
      ...DEFAULT_DEV_TEST_OPTIONS,
      infiniteStamina: true,
    });
    expect(
      sanitizeDevTestOptions({
        battleDurationSec: 10,
        minOutboundSec: 5,
        syncReturnSpeed: false,
      })
    ).toEqual({
      ...DEFAULT_DEV_TEST_OPTIONS,
      battleDurationSec: 10,
      minOutboundSec: 5,
      syncReturnSpeed: false,
    });
    expect(
      formatActiveDevTestBadge({
        ...DEFAULT_DEV_TEST_OPTIONS,
        battleDurationSec: 10,
        minOutboundSec: 5,
        syncReturnSpeed: false,
      })
    ).toBe("DEV · 교전10초 · 출진≥5초 · 귀환1×");

    const base = buildSnapshot();
    const lowSnap: WorldSnapshotDto = {
      ...base,
      myGenerals: base.myGenerals.map((g) => ({ ...g, stamina: 12 })),
    };
    const restored = guestInstantRestoreAllStamina(lowSnap);
    expect(restored.restoredCount).toBe(lowSnap.myGenerals.length);
    expect(restored.snapshot.myGenerals.every((g) => g.stamina === 100)).toBe(true);

    const granted = guestGrantDevResources(restored.snapshot, 50000, 5000);
    expect(granted.ok).toBe(true);
    if (!granted.ok) return;
    expect(granted.snapshot.myPlayer!.resources.food).toBeGreaterThanOrEqual(
      restored.snapshot.myPlayer!.resources.food + 50000
    );
  });
});
