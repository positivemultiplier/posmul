import {
  buildGeneralSkillCutin,
  buildSurroundingBanditPatrols,
  resolveBanditRaidOutcome,
  sampleBanditPatrolPosition,
} from "@/presentation/canvas3d/hybrid-bandit-patrol";

describe("hybrid-bandit-patrol", () => {
  test("spawns 6 stationary bandit camps on free tiles around player home castle", () => {
    const blocked = new Set(["516,509"]); // default first offset (512+4, 512-3)
    const patrols = buildSurroundingBanditPatrols(512, 512, (gx, gz) => !blocked.has(`${gx},${gz}`));
    expect(patrols).toHaveLength(6);
    expect(patrols[0]?.name).toBe("황건 척후대");
    expect(`${patrols[0]?.anchorGx},${patrols[0]?.anchorGz}`).not.toBe("516,509");

    const posA = sampleBanditPatrolPosition(patrols[0]!, 0);
    const posB = sampleBanditPatrolPosition(patrols[0]!, 3500);
    expect(posA.gx).toBe(posB.gx);
    expect(posA.gz).toBe(posB.gz);
  });

  test("resolves signature general skill cutin and troop fallback skill", () => {
    const guanyu = buildGeneralSkillCutin({
      id: "c1",
      commanderName: "관우",
      troopType: "CAVALRY",
      damageAmount: 540,
      nowMs: 1000,
    });
    expect(guanyu.skillName).toBe("청룡언월참");
    expect(guanyu.damageText).toBe("적군 -540");

    const generic = buildGeneralSkillCutin({
      id: "c2",
      commanderName: "신규 장수",
      troopType: "ARCHER",
      damageAmount: 310,
      nowMs: 1000,
    });
    expect(generic.skillName).toBe("만시 제사");
  });

  test("rewards victory with counter-troop + supply bonus and denies reward on defeat", () => {
    const patrols = buildSurroundingBanditPatrols(512, 512);
    const spearBandit = patrols[0]!; // Lv.2 SPEAR 450

    const win = resolveBanditRaidOutcome(
      { troopType: "ARCHER", troopsCount: 500 },
      spearBandit,
      4 // inside supply radius (+15%) + counter (+20%)
    );
    expect(win.victory).toBe(true);
    expect(win.reward).not.toBeNull();
    expect(win.reward?.generalExp).toBe(150);

    const lose = resolveBanditRaidOutcome(
      { troopType: "CAVALRY", troopsCount: 200 },
      spearBandit,
      18 // overextended (-12%) + counter disadvantage (-15%)
    );
    expect(lose.victory).toBe(false);
    expect(lose.reward).toBeNull();
  });
});
