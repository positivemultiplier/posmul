import type { GeneralEntity } from "../entities/game-models";
import { simulateBattle } from "../services/battle-simulator.service";
import {
  evaluateGeneralTacticBuild,
  getGeneralBuildProfile,
} from "../services/general-build-guide";
import { TACTICS_CATALOG } from "../services/tactics-catalog";

const LU_BU: GeneralEntity = {
  id: "g-lubu",
  code: "LU_BU",
  name: "여포",
  faction: "QUN",
  rarity: 5,
  might: 100,
  intellect: 32,
  leadership: 88,
  speed: 95,
  aptitudes: { CAVALRY: "S", SHIELD: "B", ARCHER: "S", SPEAR: "A", SIEGE: "A" },
  skillName: "천하무쌍",
  skillType: "ACTIVE",
  skillDesc: "적장과 일기토 결투를 벌여 강력한 무력 피해를 가합니다.",
  skillRate: 0.4,
  skillPower: 1.65,
  portraitUrl: null,
};

const ZHUGE: GeneralEntity = {
  id: "g-zhuge",
  code: "ZHUGE_LIANG",
  name: "제갈량",
  faction: "SHU",
  rarity: 5,
  might: 42,
  intellect: 100,
  leadership: 94,
  speed: 78,
  aptitudes: { CAVALRY: "B", SHIELD: "A", ARCHER: "S", SPEAR: "S", SIEGE: "A" },
  skillName: "신기묘산",
  skillType: "COMMAND",
  skillDesc: "적 전법 발동을 간파해 무효화하고 지력 피해를 가합니다.",
  skillRate: 0.48,
  skillPower: 1.55,
  portraitUrl: null,
};

describe("Sprint 7 전법 4대 유형(지휘·추격·액티브·패시브) × 무력/지력 스케일링 × 정답 조합 시너지", () => {
  test("전법 카탈로그 18종이 4대 유형(지휘·추격·액티브·패시브)과 3대 계열(무력·지력·보조)을 모두 포함한다", () => {
    expect(TACTICS_CATALOG.length).toBeGreaterThanOrEqual(18);
    const categories = new Set(TACTICS_CATALOG.map((t) => t.category));
    const scalings = new Set(TACTICS_CATALOG.map((t) => t.scaling));
    expect(categories).toEqual(new Set(["지휘", "추격", "액티브", "패시브"]));
    expect(scalings).toEqual(new Set(["MIGHT", "INTELLECT", "SUPPORT"]));
  });

  test("무장별 정답 조합 장착 시 S+ 시너지(+10% / 발동+5%), 계열 불일치 시 WARN(-12%) 판정", () => {
    const lubuProfile = getGeneralBuildProfile(LU_BU);
    expect(lubuProfile.primaryScaling).toBe("MIGHT");
    expect(lubuProfile.bestTactics).toEqual(["천군돌파", "일기당천"]);

    const sPlus = evaluateGeneralTacticBuild(LU_BU, "천군돌파", "일기당천");
    expect(sPlus.grade).toBe("S+");
    expect(sPlus.offenseMultiplier).toBe(1.1);
    expect(sPlus.skillRateBonus).toBe(0.05);

    const warn = evaluateGeneralTacticBuild(LU_BU, "맹렬한 화염", "황천 뇌법");
    expect(warn.grade).toBe("WARN");
    expect(warn.offenseMultiplier).toBe(0.88);
    expect(warn.mismatchedTactics).toEqual(["맹렬한 화염", "황천 뇌법"]);

    const zhugeBest = evaluateGeneralTacticBuild(ZHUGE, "황천 뇌법", "심연의 잠룡");
    expect(zhugeBest.grade).toBe("S+");
  });

  test("전투 시뮬레이터에서 여포 정답 조합(S+)이 계열 불일치(WARN)보다 확연히 높은 화력을 낸다", () => {
    const bestRun = simulateBattle({
      seed: 2026,
      isCitySiege: false,
      attacker: {
        name: "여포 정석 추격덱",
        troopType: "CAVALRY",
        troops: 1200,
        generals: [{ level: 10, equippedTactics: ["천군돌파", "일기당천"], general: LU_BU }],
      },
      defender: { name: "수비군", troopType: "SHIELD", troops: 4500, generals: [] },
    });
    const wrongRun = simulateBattle({
      seed: 2026,
      isCitySiege: false,
      attacker: {
        name: "여포 지력 불일치덱",
        troopType: "CAVALRY",
        troops: 1200,
        generals: [{ level: 10, equippedTactics: ["맹렬한 화염", "연환 기책"], general: LU_BU }],
      },
      defender: { name: "수비군", troopType: "SHIELD", troops: 4500, generals: [] },
    });

    expect(bestRun.defenderLosses).toBeGreaterThan(wrongRun.defenderLosses);
  });
});
