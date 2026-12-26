import {
  appraiseHorse,
  breedHorses,
  canEquipGearAtLevel,
  EXCLUSIVE_GEAR_SKILLS,
  GEAR_EFFECTS,
  GENERAL_GEAR_SKILLS,
  getCarryoverWarehouseCapacity,
  getHorseMasterOdds,
  polishGearTraits,
  refineGearBaseStat,
  ROLE_GEAR_MOUNT_PRESETS,
  type ForgedGearItem,
} from "@/domain/services/cheongyeol-equipment-horses";

describe("cheongyeol-equipment-horses (공식 1189번 장비·제련·연마·상마·번식)", () => {
  it("무장 Lv.15 장비 장착 및 일반 특기 15종 / 이펙트 19종 카탈로그 검증", () => {
    expect(canEquipGearAtLevel(14)).toBe(false);
    expect(canEquipGearAtLevel(15)).toBe(true);
    expect(EXCLUSIVE_GEAR_SKILLS).toHaveLength(3);
    expect(GENERAL_GEAR_SKILLS).toHaveLength(15);
    expect(GEAR_EFFECTS).toHaveLength(19);
    expect(getCarryoverWarehouseCapacity(false)).toBe(2);
    expect(getCarryoverWarehouseCapacity(true)).toBe(4);
  });

  it("전설 장비 제련(철영사) 및 연마(연마석) — 전용 특기 보호 & 이월 장비 차단", () => {
    const guanyuBlade: ForgedGearItem = {
      id: "gear-qinglong",
      name: "청룡언월도",
      slot: "WEAPON",
      rarity: "PEERLESS",
      baseStatLabel: "무력",
      baseStatValue: 20,
      specialSkill: EXCLUSIVE_GEAR_SKILLS[1]!, // 무성 (전용 특기)
      effect: GEAR_EFFECTS[0]!,
      isCarryover: false,
    };

    const refined = refineGearBaseStat({ item: guanyuBlade, ironSandCount: 3, seed: "s1" });
    expect(refined.ok).toBe(true);
    if (refined.ok) {
      expect(refined.ironSandLeft).toBe(2);
      expect(refined.updated.baseStatValue).toBeGreaterThanOrEqual(18);
    }

    const polished = polishGearTraits({ item: guanyuBlade, polishStoneCount: 2, seed: "s2" });
    expect(polished.ok).toBe(true);
    if (polished.ok) {
      // 전용 특기 '무성'은 연마로 덮어쓰지 않고 보존되어야 함
      expect(polished.updated.specialSkill?.name).toBe("무성");
      expect(polished.polishStoneLeft).toBe(1);
    }

    const carryoverBlocked = refineGearBaseStat({
      item: { ...guanyuBlade, isCarryover: true },
      ironSandCount: 5,
      seed: "s3",
    });
    expect(carryoverBlocked.ok).toBe(false);
  });

  it("상마사 1~10급 확률표 및 영웅/전설 말 번식 검증", () => {
    expect(getHorseMasterOdds(1)).toEqual({ masterLevel: 1, rarePct: 80, epicPct: 20, legendaryPct: 0 });
    expect(getHorseMasterOdds(5)).toEqual({ masterLevel: 5, rarePct: 40, epicPct: 45, legendaryPct: 15 });
    expect(getHorseMasterOdds(10)).toEqual({ masterLevel: 10, rarePct: 0, epicPct: 74, legendaryPct: 26 });

    const resA = appraiseHorse({ masterLevel: 10, horseTokenCount: 2, seed: "horse-a" });
    const resB = appraiseHorse({ masterLevel: 10, horseTokenCount: 1, seed: "horse-b" });
    expect(resA.ok).toBe(true);
    expect(resB.ok).toBe(true);

    if (resA.ok && resB.ok) {
      const bred = breedHorses({ parentA: resA.horse, parentB: resB.horse, seed: "breed-1" });
      expect(bred.ok).toBe(true);
      if (bred.ok) {
        expect(bred.offspring.slot).toBe("HORSE");
        expect(["EPIC", "LEGENDARY"]).toContain(bred.offspring.rarity);
      }
    }
  });

  it("#5281 역할군별 장비·탈것 추천 세팅 5종 및 장비 공유 가이드 제공", () => {
    expect(ROLE_GEAR_MOUNT_PRESETS).toHaveLength(5);
    expect(ROLE_GEAR_MOUNT_PRESETS.some((p) => p.exampleGenerals.includes("여포"))).toBe(true);
    expect(ROLE_GEAR_MOUNT_PRESETS.some((p) => p.shareNote.includes("황보숭"))).toBe(true);
  });
});
