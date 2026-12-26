import {
  computeUnitCombatContribution,
  parseReadabilityMode,
  resolveBattlefieldShortcut,
  SHORTCUT_LEGEND_ITEMS,
  toggleReadabilityMode,
} from "../domain/services/cheongyeol-endgame-polish";

describe("cheongyeol-endgame-polish (Sprint 37-38)", () => {
  it("전장 단축키가 정상 매핑되고 입력창·조합키·인증 차단 시 안전하게 무시된다", () => {
    expect(
      resolveBattlefieldShortcut({
        key: "c",
        isEditableTarget: false,
        hasModifier: false,
        isAuthBlocking: false,
      })
    ).toBe("OPEN_CASTLE");
    expect(
      resolveBattlefieldShortcut({
        key: "F",
        isEditableTarget: false,
        hasModifier: false,
        isAuthBlocking: false,
      })
    ).toBe("FIND_SMART_RESOURCE");
    expect(
      resolveBattlefieldShortcut({
        key: "s",
        isEditableTarget: false,
        hasModifier: false,
        isAuthBlocking: false,
      })
    ).toBe("OPEN_SIEGE_CAMP");
    expect(
      resolveBattlefieldShortcut({
        key: "c",
        isEditableTarget: true,
        hasModifier: false,
        isAuthBlocking: false,
      })
    ).toBe("NONE");
    expect(
      resolveBattlefieldShortcut({
        key: "r",
        isEditableTarget: false,
        hasModifier: true,
        isAuthBlocking: false,
      })
    ).toBe("NONE");
    expect(
      resolveBattlefieldShortcut({
        key: "Escape",
        isEditableTarget: true,
        hasModifier: false,
        isAuthBlocking: false,
      })
    ).toBe("CLOSE_OVERLAY");
  });

  it("무장별 딜·치유 비중(%), 전법 실발동률(%), 진영 MVP를 정확히 계산한다", () => {
    const metrics = computeUnitCombatContribution(
      [
        {
          unitKey: "atk-1",
          side: "ATTACKER",
          totalDamage: 6000,
          totalHealed: 500,
          tactics: [{ casts: 4 }, { casts: 2 }],
        },
        {
          unitKey: "atk-2",
          side: "ATTACKER",
          totalDamage: 4000,
          totalHealed: 1500,
          tactics: [{ casts: 8 }],
        },
        {
          unitKey: "def-1",
          side: "DEFENDER",
          totalDamage: 3000,
          totalHealed: 0,
          tactics: [{ casts: 2 }],
        },
      ],
      8
    );

    expect(metrics["atk-1"].damageSharePct).toBe(60);
    expect(metrics["atk-1"].healSharePct).toBe(25);
    expect(metrics["atk-1"].tacticTriggerRatesPct).toEqual([50, 25]);
    expect(metrics["atk-1"].isSideMvp).toBe(true);

    expect(metrics["atk-2"].damageSharePct).toBe(40);
    expect(metrics["atk-2"].healSharePct).toBe(75);
    expect(metrics["atk-2"].tacticTriggerRatesPct).toEqual([100]);
    expect(metrics["atk-2"].isSideMvp).toBe(false);

    expect(metrics["def-1"].damageSharePct).toBe(100);
    expect(metrics["def-1"].isSideMvp).toBe(true);
  });

  it("가독성 모드 파싱·토글과 단축키 범례 7종이 정상 동작한다", () => {
    expect(parseReadabilityMode("large")).toBe("large");
    expect(parseReadabilityMode("standard")).toBe("standard");
    expect(parseReadabilityMode(null)).toBe("standard");
    expect(toggleReadabilityMode("standard")).toBe("large");
    expect(toggleReadabilityMode("large")).toBe("standard");
    expect(SHORTCUT_LEGEND_ITEMS).toHaveLength(7);
  });
});
