import {
  auditLiveWorldEngineState,
  createLive30v30WorldLords,
} from "@/domain/services/live-30v30-world-ai";
import { dispatchDongZhuoExpansionMarches } from "@/domain/services/solo-sparring-ai";

describe("본게임 2.5D 월드맵 실시간 30 vs 30 AI 군단 & 실엔진 버그 감시기", () => {
  it("청군 30명 + 적군 30명 총 60명 AI 군주를 120x120 맵 범위 안에 6대 직업으로 균등 배치한다", () => {
    const lords = createLive30v30WorldLords(16, 102, 120);
    expect(lords).toHaveLength(60);

    const blue = lords.filter((l) => l.side === "BLUE");
    const red = lords.filter((l) => l.side === "RED");
    expect(blue).toHaveLength(30);
    expect(red).toHaveLength(30);

    for (const l of lords) {
      expect(l.baseQ).toBeGreaterThanOrEqual(0);
      expect(l.baseQ).toBeLessThan(120);
      expect(l.baseR).toBeGreaterThanOrEqual(0);
      expect(l.baseR).toBeLessThan(120);
      expect(l.classRole).toBeDefined();
    }

    // ★ 성 중복 건설(2×2 겹침) 0건 검증: 플레이어 주성 및 60명 AI 군주 상호 간 체비쇼프 거리 >= 4칸
    const allHomes = [{ q: 16, r: 102 }, ...lords.map((l) => ({ q: l.baseQ, r: l.baseR }))];
    for (let i = 0; i < allHomes.length; i += 1) {
      for (let j = i + 1; j < allHomes.length; j += 1) {
        const cheb = Math.max(
          Math.abs(allHomes[i]!.q - allHomes[j]!.q),
          Math.abs(allHomes[i]!.r - allHomes[j]!.r)
        );
        expect(cheb).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it("60명 라이브 AI 군단에서 실제 거리 비례 행군을 정상 출진시킨다", () => {
    const lords = createLive30v30WorldLords(16, 102, 120);
    const marches = dispatchDongZhuoExpansionMarches({
      lords,
      homeQ: 16,
      homeR: 102,
      playerOwnedKeys: new Set(["16,102"]),
      activeExpansionMarches: [],
      lordsToDispatchCount: 6,
      tickSeq: 1,
      nowMs: 1_000_000,
      speedMultiplier: 1,
      mapSize: 120,
    });
    expect(marches.length).toBe(6);
    expect(marches.filter((m) => m.side === "BLUE")).toHaveLength(3);
    expect(marches.filter((m) => m.side === "RED")).toHaveLength(3);
    for (const m of marches) {
      expect(m.arrivesAtMs).toBeGreaterThan(m.startedAtMs);
      expect(m.side === "BLUE" || m.side === "RED").toBe(true);
    }
  });

  it("실엔진 버그 감시기가 음수 자원·좌표 이탈·미정산 행군을 정확히 탐지한다", () => {
    const lords = createLive30v30WorldLords(16, 102, 120);
    const clean = auditLiveWorldEngineState({
      resources: { food: 10000, wood: 10000, iron: 10000, stone: 10000 },
      mySquads: [{ id: "sq-1", name: "제1군", troopsCount: 800 }],
      activeMarches: [{ id: "m-1", targetQ: 20, targetR: 98, arrivesAtMs: 2_000_000, side: "BLUE" }],
      liveLords: lords,
      nowMs: 1_995_000,
      mapSize: 120,
    });
    expect(clean.status).toBe("HEALTHY");
    expect(clean.anomalies).toHaveLength(0);

    const buggy = auditLiveWorldEngineState({
      resources: { food: 10000, wood: 10000, iron: -500, stone: 10000 },
      mySquads: [{ id: "sq-1", name: "제1군", troopsCount: -10 }],
      activeMarches: [{ id: "m-stuck", targetQ: 125, targetR: 98, arrivesAtMs: 1_000_000, side: "RED" }],
      liveLords: lords,
      nowMs: 1_030_000,
      mapSize: 120,
    });
    expect(buggy.status).toBe("CRITICAL");
    expect(buggy.anomalies.some((a) => a.code === "RESOURCE_NEGATIVE_OR_NAN")).toBe(true);
    expect(buggy.anomalies.some((a) => a.code === "TROOP_NEGATIVE_OR_NAN")).toBe(true);
    expect(buggy.anomalies.some((a) => a.code === "COORD_OUT_OF_BOUNDS")).toBe(true);
    expect(buggy.anomalies.some((a) => a.code === "MARCH_STUCK_OVERDUE")).toBe(true);
  });
});
