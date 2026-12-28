import {
  drawAtmosphereLighting,
  drawBattlefieldParticles,
} from "@/presentation/canvas/world-atmosphere-overlay";
import type {
  CityEntity,
  HexTileEntity,
  MarchEntity,
} from "@/domain/entities/game-models";

function createMockCtx() {
  return {
    save: jest.fn(),
    restore: jest.fn(),
    fillRect: jest.fn(),
    beginPath: jest.fn(),
    ellipse: jest.fn(),
    stroke: jest.fn(),
    arc: jest.fn(),
    fill: jest.fn(),
    createRadialGradient: jest.fn(),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    globalCompositeOperation: "source-over",
  };
}

describe("world-atmosphere-overlay (게임성 우선 초경량 모드)", () => {
  const fortTiles = [
    { q: 10, r: 10, terrain: "FORT", level: 1 },
  ] as unknown as HexTileEntity[];

  const baseCamera = { x: 0, y: 0, zoom: 1 };

  it("DAY 모드에서는 그라데이션·공기입자·비네팅 없이 0회 드로우로 즉시 반환한다", () => {
    const ctx = createMockCtx();
    drawAtmosphereLighting({
      ctx: ctx as unknown as CanvasRenderingContext2D,
      width: 1280,
      height: 720,
      hexSize: 44,
      isoY: 0.5,
      camera: baseCamera,
      atmosphere: "DAY",
      seasonDay: 3,
      tiles: fortTiles,
      cities: [],
      players: [],
      nowMs: 123456,
    });

    expect(ctx.fillRect).not.toHaveBeenCalled();
    expect(ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(ctx.arc).not.toHaveBeenCalled();
  });

  it("DUSK 및 NIGHT 모드에서는 야전 횃불 스캔이나 그라데이션 없이 단색 fillRect 1회만 호출한다", () => {
    for (const mode of ["DUSK", "NIGHT"] as const) {
      const ctx = createMockCtx();
      drawAtmosphereLighting({
        ctx: ctx as unknown as CanvasRenderingContext2D,
        width: 1280,
        height: 720,
        hexSize: 44,
        isoY: 0.5,
        camera: baseCamera,
        atmosphere: mode,
        seasonDay: 3,
        tiles: fortTiles,
        cities: [],
        players: [],
        nowMs: 123456,
      });

      expect(ctx.fillRect).toHaveBeenCalledTimes(1);
      expect(ctx.createRadialGradient).not.toHaveBeenCalled();
      expect(ctx.arc).not.toHaveBeenCalled();
    }
  });

  it("공성·행군 시에도 화염/연기/말발굽 먼지 파티클·그라데이션 없이 공성 경고 링 1개만 그린다", () => {
    const ctx = createMockCtx();
    const besiegedCity = {
      id: "city-luoyang",
      name: "낙양",
      tier: 1,
      centerQ: 0,
      centerR: 0,
      currentDurability: 450,
      maxDurability: 1000,
      garrisonPower: 3000,
      status: "NEUTRAL",
      ownerFaction: "NPC",
      ownerAllianceId: null,
      holdTargetAt: null,
    } as unknown as CityEntity;

    const activeMarches = [
      {
        id: "m-1",
        status: "MARCHING",
        actionType: "ATTACK",
        fromQ: 0,
        fromR: 0,
        targetQ: 0,
        targetR: 0,
        departedAt: new Date(1000).toISOString(),
        arrivesAt: new Date(10000).toISOString(),
      },
    ] as unknown as MarchEntity[];

    drawBattlefieldParticles({
      ctx: ctx as unknown as CanvasRenderingContext2D,
      hexSize: 44,
      cities: [besiegedCity],
      activeMarches,
      minX: -1000,
      maxX: 1000,
      minY: -1000,
      maxY: 1000,
      nowMs: 5000,
    });

    expect(ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(ctx.arc).not.toHaveBeenCalled();
    expect(ctx.ellipse).toHaveBeenCalledTimes(1);
    expect(ctx.stroke).toHaveBeenCalledTimes(1);
  });
});
