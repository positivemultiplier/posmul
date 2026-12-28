import { shouldThrottleTelemetryEvent } from "../client-error-reporter";

describe("client-error-reporter throttling", () => {
  it("동일 시그니처 이벤트는 쿨다운(10초) 동안 중복 전송을 차단한다", () => {
    const map = new Map<string, number>();
    expect(shouldThrottleTelemetryEvent(map, "FRAME_FREEZE:world", 1000, 10_000)).toBe(false);
    expect(shouldThrottleTelemetryEvent(map, "FRAME_FREEZE:world", 5000, 10_000)).toBe(true);
    expect(shouldThrottleTelemetryEvent(map, "FRAME_FREEZE:world", 11_000, 10_000)).toBe(false);
  });

  it("서로 다른 시그니처 이벤트는 독립적으로 즉시 허용한다", () => {
    const map = new Map<string, number>();
    expect(shouldThrottleTelemetryEvent(map, "JS_ERROR:a", 1000, 10_000)).toBe(false);
    expect(shouldThrottleTelemetryEvent(map, "CANVAS_RENDER_ERROR:b", 1200, 10_000)).toBe(false);
  });
});
