import {
  computeCastleGatePoint,
  computeDynamicMarchArrowSegment,
  computeGateExitEmergence,
  computeTroopStrideKinematics,
  formatCountdownMMSS,
  getTileProtectionRemainingMs,
  resolveEightWayHeading,
} from "../march-motion-kinematics";
import { HexCoord } from "../../../domain/value-objects/hex-coord";

describe("march-motion-kinematics", () => {
  it("resolves all 8 directional headings accurately", () => {
    expect(resolveEightWayHeading(10, 0)).toBe("E");
    expect(resolveEightWayHeading(10, 10)).toBe("SE");
    expect(resolveEightWayHeading(0, 10)).toBe("S");
    expect(resolveEightWayHeading(-10, 10)).toBe("SW");
    expect(resolveEightWayHeading(-10, 0)).toBe("W");
    expect(resolveEightWayHeading(-10, -10)).toBe("NW");
    expect(resolveEightWayHeading(0, -10)).toBe("N");
    expect(resolveEightWayHeading(10, -10)).toBe("NE");
  });

  it("projects 2x2 home castle origin onto the castle gate perimeter facing target", () => {
    const hexSize = 44;
    const players = [{ homeQ: 10, homeR: 10 }];
    const targetPx = new HexCoord(15, 10).toPixel(hexSize);
    const gate = computeCastleGatePoint({
      q: 10,
      r: 10,
      towardPx: targetPx,
      players,
      hexSize,
    });

    const p0 = new HexCoord(10, 10).toPixel(hexSize);
    const p1 = new HexCoord(11, 11).toPixel(hexSize);
    const center = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };

    expect(gate.isCastleGate).toBe(true);
    // 성문 좌표는 주성 중앙에서 목표(targetPx) 방향으로 전진해 있어야 함
    const distFromCenterToTarget = Math.hypot(targetPx.x - center.x, targetPx.y - center.y);
    const distFromGateToTarget = Math.hypot(targetPx.x - gate.x, targetPx.y - gate.y);
    expect(distFromGateToTarget).toBeLessThan(distFromCenterToTarget);
  });

  it("returns raw tile pixel for non-castle coordinates", () => {
    const hexSize = 44;
    const targetPx = new HexCoord(8, 8).toPixel(hexSize);
    const pt = computeCastleGatePoint({
      q: 5,
      r: 5,
      towardPx: targetPx,
      players: [{ homeQ: 20, homeR: 20 }],
      hexSize,
    });
    const raw = new HexCoord(5, 5).toPixel(hexSize);
    expect(pt.isCastleGate).toBe(false);
    expect(pt.x).toBeCloseTo(raw.x, 4);
    expect(pt.y).toBeCloseTo(raw.y, 4);
  });

  it("shrinks the march arrow dynamically from current unit position toward target and hides on arrival", () => {
    const mid = computeDynamicMarchArrowSegment({
      curX: 100,
      curY: 100,
      targetX: 200,
      targetY: 100,
      leadOffsetPx: 12,
    });
    expect(mid.shouldDraw).toBe(true);
    expect(mid.startX).toBeCloseTo(112, 2);
    expect(mid.remainingLength).toBeCloseTo(88, 2);
    expect(mid.fadeAlpha).toBe(1);

    const near = computeDynamicMarchArrowSegment({
      curX: 182,
      curY: 100,
      targetX: 200,
      targetY: 100,
      leadOffsetPx: 12,
    });
    expect(near.shouldDraw).toBe(true);
    expect(near.fadeAlpha).toBeLessThan(1);

    const arrived = computeDynamicMarchArrowSegment({
      curX: 195,
      curY: 100,
      targetX: 200,
      targetY: 100,
    });
    expect(arrived.shouldDraw).toBe(false);
  });

  it("ramps gate exit emergence smoothly during initial castle exit", () => {
    const start = computeGateExitEmergence(0.02, true);
    const mid = computeGateExitEmergence(0.07, true);
    const done = computeGateExitEmergence(0.2, true);
    expect(start.scale).toBeLessThan(mid.scale);
    expect(mid.dustBurstAlpha).toBeGreaterThan(0.5);
    expect(done.scale).toBe(1);
    expect(done.dustBurstAlpha).toBe(0);
  });

  it("produces cavalry speedLines and directional stride kinematics", () => {
    const cav = computeTroopStrideKinematics({
      troopType: "CAVALRY",
      dx: -40,
      dy: -40,
      nowMs: 1000,
    });
    expect(cav.heading).toBe("NW");
    expect(cav.facingLeft).toBe(true);
    expect(cav.speedLines).toBe(true);
    expect(cav.scaleY).toBeLessThan(1);
  });

  it("computes war-free tile protection remaining ms and MM:SS label", () => {
    const now = Date.UTC(2026, 11, 28, 4, 0, 0);
    const future = new Date(now + 125_000).toISOString();
    const past = new Date(now - 5_000).toISOString();
    expect(getTileProtectionRemainingMs(future, now)).toBe(125_000);
    expect(getTileProtectionRemainingMs(past, now)).toBe(0);
    expect(formatCountdownMMSS(125_000)).toBe("02:05");
  });
});
