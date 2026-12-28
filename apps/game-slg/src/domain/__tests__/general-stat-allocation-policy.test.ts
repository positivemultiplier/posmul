import { recommendGeneralStatAllocation } from "../services/general-stat-allocation-policy";

describe("recommendGeneralStatAllocation", () => {
  it("무력 주력 일반 무장(관우)은 무력 100% 집중 배분을 추천한다", () => {
    const rec = recommendGeneralStatAllocation(
      {
        code: "GUAN_YU",
        name: "관우",
        might: 97,
        intellect: 75,
        leadership: 92,
        speed: 78,
        skillType: "ACTIVE",
      },
      30
    );

    expect(rec.primaryStat).toBe("FORCE");
    expect(rec.secondaryStat).toBeNull();
    expect(rec.recommendedAllocation).toEqual({
      FORCE: 30,
      INTELLIGENCE: 0,
      COMMAND: 0,
      INITIATIVE: 0,
    });
  });

  it("고속 무력 무장(장료, speed>=85)은 무력 80% + 선공 20%를 추천한다", () => {
    const rec = recommendGeneralStatAllocation(
      {
        code: "ZHANG_LIAO",
        name: "장료",
        might: 93,
        intellect: 76,
        leadership: 88,
        speed: 90,
        skillType: "ACTIVE",
      },
      25
    );

    expect(rec.primaryStat).toBe("FORCE");
    expect(rec.secondaryStat).toBe("INITIATIVE");
    expect(rec.recommendedAllocation.FORCE).toBe(20);
    expect(rec.recommendedAllocation.INITIATIVE).toBe(5);
  });

  it("지력 주력 무장(제갈량)은 지력 중심 배분을 추천한다", () => {
    const rec = recommendGeneralStatAllocation(
      {
        code: "ZHUGE_LIANG",
        name: "제갈량",
        might: 45,
        intellect: 100,
        leadership: 92,
        speed: 74,
        skillType: "COMMAND",
      },
      20
    );

    expect(rec.primaryStat).toBe("INTELLIGENCE");
    expect(rec.recommendedAllocation.INTELLIGENCE).toBe(20);
    expect(rec.recommendedAllocation.FORCE).toBe(0);
  });

  it("지원/군주 계열(조조, 통솔 우위)은 통솔 70% + 지력 30%로 합계 불변식을 지킨다", () => {
    const rec = recommendGeneralStatAllocation(
      {
        code: "CAO_CAO",
        name: "조조",
        might: 72,
        intellect: 91,
        leadership: 98,
        speed: 76,
        skillType: "COMMAND",
      },
      17
    );

    const sum =
      rec.recommendedAllocation.FORCE +
      rec.recommendedAllocation.INTELLIGENCE +
      rec.recommendedAllocation.COMMAND +
      rec.recommendedAllocation.INITIATIVE;
    expect(rec.primaryStat).toBe("COMMAND");
    expect(rec.secondaryStat).toBe("INTELLIGENCE");
    expect(sum).toBe(17);
  });

  it("가용 포인트가 0 이하여도 음수 없이 전부 0으로 반환한다", () => {
    const rec = recommendGeneralStatAllocation(
      {
        code: "LU_BU",
        name: "여포",
        might: 100,
        intellect: 30,
        leadership: 85,
        speed: 92,
        skillType: "ACTIVE",
      },
      0
    );

    expect(rec.recommendedAllocation).toEqual({
      FORCE: 0,
      INTELLIGENCE: 0,
      COMMAND: 0,
      INITIATIVE: 0,
    });
  });
});
