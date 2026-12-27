import { analyzeBroadcastTelemetry } from "../broadcast-chart-telemetry";

describe("analyzeBroadcastTelemetry", () => {
  it("시계열 후반부에 1위가 바뀌면 골든크로스 역전 상태를 반환한다", () => {
    const result = analyzeBroadcastTelemetry(
      [
        { id: "a", label: "찬성", pct: 56, color: "#10b981" },
        { id: "b", label: "반대", pct: 44, color: "#f43f5e" },
      ],
      [
        { time: "09:00", a: 42, b: 58 },
        { time: "12:00", a: 48, b: 52 },
        { time: "15:00", a: 56, b: 44 },
      ]
    );

    expect(result.badge).toContain("골든크로스");
    expect(result.tone).toBe("amber");
    expect(result.crossoverIndex).toBe(2);
    expect(result.deltasByOptionId.a).toBe(14);
  });

  it("격차가 6%p 이하이면 초접전 살얼음판 상태를 반환한다", () => {
    const result = analyzeBroadcastTelemetry(
      [
        { id: "a", label: "동결", pct: 52, color: "#10b981" },
        { id: "b", label: "인하", pct: 48, color: "#f43f5e" },
      ],
      [
        { time: "어제", a: 53, b: 47 },
        { time: "현재", a: 52, b: 48 },
      ]
    );

    expect(result.badge).toContain("초접전");
    expect(result.tone).toBe("rose");
    expect(result.gapPct).toBe(4);
  });

  it("격차가 24%p 이상이면 1위 굳히기 상태를 반환한다", () => {
    const result = analyzeBroadcastTelemetry([
      { id: "a", label: "삼성전자", pct: 68, color: "#38bdf8" },
      { id: "b", label: "SK하이닉스", pct: 32, color: "#f59e0b" },
    ]);

    expect(result.badge).toContain("굳히기");
    expect(result.tone).toBe("emerald");
    expect(result.gapPct).toBe(36);
  });
});
