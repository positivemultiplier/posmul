import {
  castProfessionFieldSkill,
  getFieldSkillsForProfession,
  PROFESSION_FIELD_SKILLS,
} from "@/domain/services/profession-field-skills";

describe("천하결전 6대 직업 2.5D 전장 직접 시전 도메인", () => {
  const richResources = { food: 20_000, wood: 20_000, iron: 20_000, stone: 20_000 };

  it("6대 직업 모두 최소 1개 이상의 2.5D 전장 시전 스킬을 가진다", () => {
    const professions = ["ENGINEER", "STRATEGIST", "HEALER", "LOGISTICS", "RANGER", "VANGUARD"] as const;
    for (const p of professions) {
      expect(getFieldSkillsForProfession(p).length).toBeGreaterThanOrEqual(1);
    }
    expect(PROFESSION_FIELD_SKILLS.length).toBe(9);
  });

  it("천공 투석기 설치 시 정철·목재·석재를 차감하고 2.5D CATAPULT 구조물을 생성한다", () => {
    const res = castProfessionFieldSkill({
      professionId: "ENGINEER",
      skillId: "ENGINEER_CATAPULT",
      targetQ: 58,
      targetR: 60,
      resources: richResources,
      nowMs: 1_000_000,
    });
    expect(res.ok).toBe(true);
    expect(res.resourceDelta.iron).toBe(-1200);
    expect(res.spawnedStructure).not.toBeNull();
    expect(res.spawnedStructure?.kind).toBe("CATAPULT");
    expect(res.spawnedStructure?.rangeTiles).toBe(3);
    expect(res.spawnedStructure?.owner).toBe("MINE");
  });

  it("기좌 화공·청낭 치료막사·병참 치중영·신행 기습·진군 선봉기가 각 고유 효과를 반환한다", () => {
    const fire = castProfessionFieldSkill({
      professionId: "STRATEGIST",
      skillId: "STRATEGIST_FIRE_ATTACK",
      targetQ: 40,
      targetR: 50,
      resources: richResources,
      nowMs: 1_000_000,
    });
    expect(fire.ok).toBe(true);
    expect(fire.spawnedStructure?.kind).toBe("FIRE_ZONE");

    const heal = castProfessionFieldSkill({
      professionId: "HEALER",
      skillId: "HEALER_FIELD_TENT",
      targetQ: 22,
      targetR: 95,
      resources: richResources,
      nowMs: 1_000_000,
    });
    expect(heal.ok).toBe(true);
    expect(heal.spawnedStructure?.kind).toBe("HEAL_TENT");
    expect(heal.troopBonus).toBe(300);

    const depot = castProfessionFieldSkill({
      professionId: "LOGISTICS",
      skillId: "LOGISTICS_SUPPLY_DEPOT",
      targetQ: 20,
      targetR: 98,
      resources: richResources,
      nowMs: 1_000_000,
    });
    expect(depot.ok).toBe(true);
    expect(depot.spawnedStructure?.kind).toBe("SUPPLY_DEPOT");
    expect(depot.resourceDelta.food).toBe(1500);

    const stealth = castProfessionFieldSkill({
      professionId: "RANGER",
      skillId: "RANGER_STEALTH_RAID",
      targetQ: 30,
      targetR: 80,
      resources: richResources,
      nowMs: 1_000_000,
    });
    expect(stealth.ok).toBe(true);
    expect(stealth.activateChargeBoost).toBe(true);

    const banner = castProfessionFieldSkill({
      professionId: "VANGUARD",
      skillId: "VANGUARD_BANNER",
      targetQ: 25,
      targetR: 90,
      resources: richResources,
      nowMs: 1_000_000,
    });
    expect(banner.ok).toBe(true);
    expect(banner.spawnedStructure?.kind).toBe("VANGUARD_BANNER");
    expect(banner.troopBonus).toBe(450);
  });

  it("쿨타임 중이거나 자원이 부족하거나 직업이 불일치하면 시전을 차단한다", () => {
    const wrongProf = castProfessionFieldSkill({
      professionId: "HEALER",
      skillId: "ENGINEER_CATAPULT",
      targetQ: 20,
      targetR: 20,
      resources: richResources,
      nowMs: 1_000_000,
    });
    expect(wrongProf.ok).toBe(false);

    const onCooldown = castProfessionFieldSkill({
      professionId: "ENGINEER",
      skillId: "ENGINEER_CATAPULT",
      targetQ: 20,
      targetR: 20,
      resources: richResources,
      lastCastAtMs: 990_000,
      nowMs: 1_000_000,
    });
    expect(onCooldown.ok).toBe(false);

    const poor = castProfessionFieldSkill({
      professionId: "ENGINEER",
      skillId: "ENGINEER_CATAPULT",
      targetQ: 20,
      targetR: 20,
      resources: { food: 0, wood: 0, iron: 100, stone: 0 },
      nowMs: 1_000_000,
    });
    expect(poor.ok).toBe(false);
  });

  it("동일 좌표에 이미 구조물이 있으면 인접 빈 타일로 자동 분산 배치한다", () => {
    const res = castProfessionFieldSkill({
      professionId: "STRATEGIST",
      skillId: "STRATEGIST_FIRE_ATTACK",
      targetQ: 18,
      targetR: 102,
      resources: richResources,
      nowMs: 1_000_000,
      occupiedCoords: new Set(["18,102"]),
    });
    expect(res.ok).toBe(true);
    expect(res.spawnedStructure).not.toBeNull();
    expect(`${res.spawnedStructure?.q},${res.spawnedStructure?.r}`).not.toBe("18,102");
  });
});
