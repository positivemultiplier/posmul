jest.mock("pixi.js", () => ({
  Sprite: class MockSprite {
    texture: unknown;
    visible = true;
    alpha = 1;
    tint = 0xffffff;
    rotation = 0;
    scale = { set: () => {} };
    anchor = { set: () => {} };
    constructor(texture: unknown) {
      this.texture = texture;
    }
    destroy() {}
  },
  Texture: { from: () => ({ destroy: () => {} }) },
}));

import type { HexTileEntity } from "@/domain/entities/game-models";
import {
  beginRenderCrashGuard,
  CRASH_GUARD_STORAGE_KEY,
  detectHardwarePerfTier,
  markRenderStable,
  recordWebGlContextLost,
  resolveEffectivePerfConfig,
  RuntimeFpsMonitor,
  type SimpleStorageLike,
} from "../client-perf-profile";
import { FrameBudgetSpawnQueue } from "../sprite-pool-and-spawner";
import { computeTerritorySignature } from "../territory-lut-layer";
import {
  VIS_ALL,
  VIS_ATMOSPHERE,
  VIS_PARTICLES,
  VIS_TILE_LEVELS,
  VisibilityBitmaskController,
} from "../visibility-bitmask";

function createMemoryStorage(): SimpleStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

function makeTile(q: number, r: number, ownerPlayerId: string | null): HexTileEntity {
  return {
    seasonId: "s1",
    q,
    r,
    terrain: "PLAIN",
    resourceType: null,
    resourceLevel: 1,
    ownerPlayerId,
    ownerAllianceId: ownerPlayerId ? "ally-1" : null,
    cityId: null,
    garrisonPower: 100,
    buildingType: undefined,
    isRoad: false,
  };
}

describe("AAA SLG 클라이언트 성능 · 풀링 · LUT · 비트마스크 P0 검증", () => {
  test("1. render_crash_guard: 정상 종료 해제 vs 직전 크래시 시 SAFE_LOW 자동 복구", () => {
    const store = createMemoryStorage();
    expect(beginRenderCrashGuard(store).recoveredFromCrash).toBe(false);
    expect(store.getItem(CRASH_GUARD_STORAGE_KEY)).toBe("1");

    // 12프레임 안정화 완료 시 0으로 해제
    markRenderStable(store);
    expect(store.getItem(CRASH_GUARD_STORAGE_KEY)).toBe("0");
    expect(beginRenderCrashGuard(store).recoveredFromCrash).toBe(false);

    // 안정화 전에 비정상 종료(또는 WebGL 컨텍스트 손실) 발생 시 다음 부팅에서 자동 복구
    recordWebGlContextLost(store);
    const nextBoot = beginRenderCrashGuard(store);
    expect(nextBoot.recoveredFromCrash).toBe(true);

    const resolved = resolveEffectivePerfConfig({
      preference: "AUTO",
      hardwareTier: "HIGH",
      recoveredFromCrash: nextBoot.recoveredFromCrash,
    });
    expect(resolved.tier).toBe("SAFE_LOW");
    expect(resolved.targetFps).toBe(30);
    expect(resolved.enableParticles).toBe(false);
  });

  test("2. detectHardwarePerfTier: GPU 렌더러 · 코어 · RAM별 정확한 성능 등급 판정", () => {
    expect(
      detectHardwarePerfTier({
        rendererString: "Google SwiftShader",
        hardwareConcurrency: 8,
        deviceMemoryGb: 8,
        recoveredFromCrash: false,
      })
    ).toBe("SAFE_LOW");

    expect(
      detectHardwarePerfTier({
        rendererString: "ARM Mali-G52 MC2",
        hardwareConcurrency: 8,
        deviceMemoryGb: 4,
        recoveredFromCrash: false,
      })
    ).toBe("BALANCED");

    expect(
      detectHardwarePerfTier({
        rendererString: "ANGLE (NVIDIA GeForce RTX 4070)",
        hardwareConcurrency: 12,
        deviceMemoryGb: 16,
        recoveredFromCrash: false,
      })
    ).toBe("HIGH");
  });

  test("3. RuntimeFpsMonitor: 3초 연속 저프레임(<22fps) 감지 시 자동 1단계 하향", () => {
    const monitor = new RuntimeFpsMonitor();
    let now = 10_000;
    let downgraded: string | null = null;

    // 3.5초 동안 15fps (66ms 간격) 시뮬레이션
    for (let i = 0; i < 60; i += 1) {
      const res = monitor.recordRenderedFrame(now, "HIGH");
      if (res.downgradeTo) {
        downgraded = res.downgradeTo;
        break;
      }
      now += 66;
    }
    expect(downgraded).toBe("BALANCED");
  });

  test("4. FrameBudgetSpawnQueue: IN_GAME 프레임 예산(4ms / maxItems) 도달 시 break 후 다음 프레임 완결", () => {
    const queue = new FrameBudgetSpawnQueue<number>();
    queue.replaceQueue(Array.from({ length: 20 }, (_, i) => i + 1));

    const spawnedOrder: number[] = [];
    let fakeClock = 0;
    const nowFn = () => fakeClock;

    // 1프레임: 1개당 1.5ms 소비 → 3개(4.5ms >= 4ms)에서 즉시 break
    const r1 = queue.processBudget({
      budgetMs: 4,
      maxItems: 12,
      nowFn,
      spawnOne: (id) => {
        spawnedOrder.push(id);
        fakeClock += 1.5;
      },
    });
    expect(r1.spawned).toBe(3);
    expect(r1.remaining).toBe(17);

    // 이후 maxItems=8 제한으로 나머지 모두 소진
    while (queue.pendingCount() > 0) {
      queue.processBudget({
        budgetMs: 100,
        maxItems: 8,
        nowFn: () => 0,
        spawnOne: (id) => spawnedOrder.push(id),
      });
    }
    expect(spawnedOrder).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(queue.pendingCount()).toBe(0);
  });

  test("5. VisibilityBitmaskController: 다중 원인 중첩 및 개별 해제 시 가시성 원복", () => {
    const ctrl = new VisibilityBitmaskController();
    expect(ctrl.getEffectiveMask()).toBe(VIS_ALL);

    ctrl.setReason("LOW_PERF_TIER", VIS_PARTICLES | VIS_ATMOSPHERE);
    ctrl.setReason("USER_HIDE_LEVELS", VIS_TILE_LEVELS);
    expect(ctrl.isVisible(VIS_PARTICLES)).toBe(false);
    expect(ctrl.isVisible(VIS_ATMOSPHERE)).toBe(false);
    expect(ctrl.isVisible(VIS_TILE_LEVELS)).toBe(false);

    // 저사양 모드만 해제해도 유저가 끈 토지 레벨 숨김은 그대로 유지
    ctrl.clearReason("LOW_PERF_TIER");
    expect(ctrl.isVisible(VIS_PARTICLES)).toBe(true);
    expect(ctrl.isVisible(VIS_ATMOSPHERE)).toBe(true);
    expect(ctrl.isVisible(VIS_TILE_LEVELS)).toBe(false);

    ctrl.clearReason("USER_HIDE_LEVELS");
    expect(ctrl.getEffectiveMask()).toBe(VIS_ALL);
  });

  test("6. computeTerritorySignature: 영토 불변 시 동일 시그니처, 점령 변경 시 무효화", () => {
    const tilesA = [makeTile(10, 10, "p1"), makeTile(10, 11, null)];
    const tilesSame = [makeTile(10, 10, "p1"), makeTile(10, 11, null)];
    const tilesCaptured = [makeTile(10, 10, "p1"), makeTile(10, 11, "p1")];

    const sigA = computeTerritorySignature({
      tiles: tilesA,
      myPlayerId: "p1",
      myAllianceId: "ally-1",
      showSupplyRange: true,
    });
    const sigSame = computeTerritorySignature({
      tiles: tilesSame,
      myPlayerId: "p1",
      myAllianceId: "ally-1",
      showSupplyRange: true,
    });
    const sigCaptured = computeTerritorySignature({
      tiles: tilesCaptured,
      myPlayerId: "p1",
      myAllianceId: "ally-1",
      showSupplyRange: true,
    });

    expect(sigA).toBe(sigSame);
    expect(sigCaptured).not.toBe(sigA);
  });
});
