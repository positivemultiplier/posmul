import {
  computeMarchFormationSlots,
  deriveAiFormationTroops,
  formatTroopFormationIcons,
  resolveGeneralSignatureTroop,
  resolveSquadFormationTroops,
} from "../march-formation-layout";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";

function makePg(id: string, name: string, aptitudes: Record<TroopType, string>): PlayerGeneralEntity {
  return {
    id,
    playerId: "p1",
    generalId: `g-${id}`,
    level: 10,
    exp: 0,
    stamina: 100,
    stars: 0,
    general: {
      id: `g-${id}`,
      code: id,
      name,
      faction: "SHU",
      rarity: 5,
      might: 90,
      intellect: 80,
      leadership: 88,
      speed: 82,
      aptitudes,
      skillName: "테스트",
      skillType: "ACTIVE",
      skillDesc: "테스트",
      skillRate: 40,
      skillPower: 150,
      portraitUrl: null,
    },
  };
}

describe("march-formation-layout (《삼국지: 천하결전》 무장별 3병종 행군 대형)", () => {
  it("무장별 최고 적성 병종을 결정하고 동점 시 부대 대표 병종을 우선한다", () => {
    expect(
      resolveGeneralSignatureTroop(
        { CAVALRY: "A", SPEAR: "S", SHIELD: "B", ARCHER: "C", SIEGE: "C" },
        "CAVALRY"
      )
    ).toBe("SPEAR");

    expect(
      resolveGeneralSignatureTroop(
        { CAVALRY: "S", SPEAR: "S", SHIELD: "A", ARCHER: "B", SIEGE: "C" },
        "SPEAR"
      )
    ).toBe("SPEAR");
  });

  it("3인 편성 부대에서 주장·부장1·부장2 각자의 병종을 추출한다", () => {
    const pgMap = new Map<string, PlayerGeneralEntity>([
      ["pg1", makePg("pg1", "관우", { CAVALRY: "S", SPEAR: "A", SHIELD: "A", ARCHER: "B", SIEGE: "C" })],
      ["pg2", makePg("pg2", "장비", { CAVALRY: "A", SPEAR: "S", SHIELD: "A", ARCHER: "C", SIEGE: "B" })],
      ["pg3", makePg("pg3", "제갈량", { CAVALRY: "B", SPEAR: "A", SHIELD: "A", ARCHER: "S", SIEGE: "A" })],
    ]);
    const troops = resolveSquadFormationTroops(
      {
        troopType: "CAVALRY",
        commanderPgId: "pg1",
        vice1PgId: "pg2",
        vice2PgId: "pg3",
      },
      pgMap
    );
    expect(troops).toEqual(["CAVALRY", "SPEAR", "ARCHER"]);
    expect(formatTroopFormationIcons(troops)).toBe("🐎🔱🏹");
  });

  it("AI 부대는 대표 병종을 선봉으로 3인 혼성 대형을 결정론적으로 생성한다", () => {
    const a = deriveAiFormationTroops("CAVALRY", "march-ai-7");
    const b = deriveAiFormationTroops("CAVALRY", "march-ai-7");
    expect(a).toEqual(b);
    expect(a.length).toBe(3);
    expect(a[0]).toBe("CAVALRY");
  });

  it("3인 행군 V자 쐐기 대형을 계산하고 화면 Y축 뒤→앞 순서로 정렬한다", () => {
    const slots = computeMarchFormationSlots(200, 150, 260, 180, 80, [
      "CAVALRY",
      "SPEAR",
      "ARCHER",
    ]);
    expect(slots.length).toBe(3);
    // Painter's Order (Y 오름차순)
    expect(slots[0].y).toBeLessThanOrEqual(slots[1].y);
    expect(slots[1].y).toBeLessThanOrEqual(slots[2].y);
    // 주장은 진행 방향(+x, +y) 앞쪽에 위치
    const lead = slots.find((s) => s.isLead);
    expect(lead).toBeDefined();
    expect(lead!.x).toBeGreaterThan(200);
    expect(lead!.y).toBeGreaterThan(150);
    expect(lead!.troopType).toBe("CAVALRY");
  });
});
