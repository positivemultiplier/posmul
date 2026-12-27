import {
  mapEquippedTacticToCommonV3Id,
  simulateBattleWithV3,
} from "../services/combat-v3-battle-adapter";
import {
  DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL,
  resolveEffectiveDefenderPower,
  resolveTileGarrisonWaveCount,
} from "../services/player-loop-config";
import { getCityGarrisonStatus } from "../services/city-siege-policy";
import { generateDeterministicGarrisonInfo } from "../services/slg-depth-systems";
import type { CityEntity, GeneralEntity, HexTileEntity } from "../entities/game-models";

const ZHAO_YUN: GeneralEntity = {
  id: "gen-zhaoyun",
  code: "ZHAO_YUN",
  name: "조운",
  faction: "SHU",
  rarity: 5,
  might: 96,
  intellect: 76,
  leadership: 92,
  speed: 95,
  skillName: "일신시담",
  skillDesc: "전투 중 약화 면역 및 창기 돌파",
  skillType: "PASSIVE",
  skillRate: 100,
  skillPower: 180,
  portraitUrl: null,
  aptitudes: { CAVALRY: "S", SHIELD: "A", ARCHER: "B", SPEAR: "S", SIEGE: "C" },
};

const NPC_DEFENDER: GeneralEntity = {
  id: "gen-npc",
  code: "NPC_GARRISON",
  name: "군현 둔전병",
  faction: "QUN",
  rarity: 3,
  might: 65,
  intellect: 55,
  leadership: 62,
  speed: 58,
  skillName: "둔전 방진",
  skillDesc: "표준 수비 반격",
  skillType: "ACTIVE",
  skillRate: 40,
  skillPower: 120,
  portraitUrl: null,
  aptitudes: { CAVALRY: "B", SHIELD: "A", ARCHER: "B", SPEAR: "A", SIEGE: "C" },
};

describe("보조전법 전보 반영 & 토지 레벨별 수비군 천하결전 스케일링", () => {
  it("한글 보조전법 명칭을 V3 공용 전법 ID로 정상 매핑한다", () => {
    expect(mapEquippedTacticToCommonV3Id("맹렬한 화염")).toBe("FIRE_WIND_CHAIN");
    expect(mapEquippedTacticToCommonV3Id("음양 조화")).toBe("BLOOD_SYPHON_CMD");
    expect(mapEquippedTacticToCommonV3Id("난공불락")).toBe("IRON_FORTRESS");
    expect(mapEquippedTacticToCommonV3Id("FIRE_WIND_CHAIN")).toBe("FIRE_WIND_CHAIN");
    expect(mapEquippedTacticToCommonV3Id("")).toBeNull();
  });

  it("무장에 보조전법 2개를 장착해 전투하면 전보 telemetry 3슬롯(INNATE/SUB1/SUB2)에 모두 반영되고 피해 합계가 일치한다", () => {
    const res = simulateBattleWithV3({
      seed: 20261227,
      isCitySiege: false,
      attacker: {
        name: "1군단",
        troopType: "SPEAR",
        formation: "BALANCED",
        morale: 100,
        troops: 4500,
        generals: [
          {
            level: 15,
            tacticLevel: 5,
            equippedTactics: ["맹렬한 화염", "음양 조화"],
            general: ZHAO_YUN,
          },
        ],
      },
      defender: {
        name: "Lv.4 군현 둔전병",
        troopType: "SHIELD",
        formation: "BALANCED",
        morale: 100,
        troops: 2400,
        generals: [{ level: 20, general: NPC_DEFENDER }],
      },
    });

    const atkUnit = res.telemetry?.units.find((u) => u.side === "ATTACKER");
    expect(atkUnit).toBeDefined();
    expect(atkUnit!.tactics.map((t) => t.slot)).toEqual(["INNATE", "SUB1", "SUB2"]);
    expect(atkUnit!.tactics[0]!.name).toBe("일신시담");
    expect(atkUnit!.tactics[1]!.name).toBe("맹렬한 화염");
    expect(atkUnit!.tactics[2]!.name).toBe("음양 조화");
    expect(atkUnit!.tactics[1]!.casts).toBeGreaterThanOrEqual(1);
    expect(atkUnit!.tactics[2]!.casts).toBeGreaterThanOrEqual(1);

    const sumDmg = atkUnit!.tactics.reduce((acc, t) => acc + t.damage, 0);
    const sumHeal = atkUnit!.tactics.reduce((acc, t) => acc + t.healed, 0);
    expect(sumDmg).toBe(atkUnit!.totalDamage);
    expect(sumHeal).toBe(atkUnit!.totalHealed);
  });

  it("토지 레벨 1~10 수비군 병력이 30,000 부대 곡선에 맞게 단계적으로 상승하고 3,000 초과 병력이 축소되지 않는다", () => {
    expect(DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[1]).toBe(300);
    expect(DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[3]).toBe(1200);
    expect(DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[5]).toBe(4500);
    expect(DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[6]).toBe(6500);
    expect(DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[8]).toBe(12000);
    expect(DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[10]).toBe(21000);

    for (let lv = 2; lv <= 10; lv += 1) {
      expect(DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[lv]!).toBeGreaterThan(
        DEFAULT_TILE_DEFENDER_POWER_BY_LEVEL[lv - 1]!
      );
    }

    // 3,000 초과 토지/성채 병력이 레거시 1/9 축소 없이 그대로 유지되는지 검증
    expect(
      resolveEffectiveDefenderPower({ resourceLevel: 5, garrisonPower: 4500, cityId: null }, null)
    ).toBe(4500);
    expect(
      resolveEffectiveDefenderPower({ resourceLevel: 10, garrisonPower: 21000, cityId: null }, null)
    ).toBe(21000);
    expect(resolveTileGarrisonWaveCount({ resourceLevel: 5, cityId: null }, null)).toBe(1);
    expect(resolveTileGarrisonWaveCount({ resourceLevel: 6, cityId: null }, null)).toBe(2);
  });

  it("지도·인스펙터·전투 수비군 병력이 난이도 계수(쉬움/보통/어려움)까지 100% 단일화된다", () => {
    const sampleTile = {
      q: 14,
      r: 22,
      resourceLevel: 3,
      resourceType: "FOOD",
      terrain: "PLAIN",
      garrisonPower: 1200,
      cityId: null,
    } as HexTileEntity;
    const basePower = resolveEffectiveDefenderPower(sampleTile, null);
    const info = generateDeterministicGarrisonInfo({
      seasonId: "s1",
      tile: { ...sampleTile, garrisonPower: basePower },
    });
    expect(info.garrisonPower).toBeGreaterThanOrEqual(1056);
    expect(info.garrisonPower).toBeLessThanOrEqual(1380);
  });

  it("성채 2단계 공성 상태가 수비군 잔존(①) → 수비군 0명(② 성벽 파괴)으로 정확히 전환된다", () => {
    const baseCity = {
      id: "city-gate-1",
      code: "S1_LV3_GATE",
      name: "호로관",
      regionName: "중원",
      tier: 3,
      centerQ: 30,
      centerR: 30,
      maxDurability: 5000,
      currentDurability: 5000,
      garrisonPower: 2100,
      status: "NEUTRAL",
    } as unknown as CityEntity;

    const phase1 = getCityGarrisonStatus({ city: { ...baseCity, garrisonPower: 1200 } });
    expect(phase1.phase).toBe("GARRISON_FIGHT");
    expect(phase1.currentTroops).toBe(1200);
    expect(phase1.aliveSquads).toBeGreaterThan(0);

    const phase2 = getCityGarrisonStatus({ city: { ...baseCity, garrisonPower: 0 } });
    expect(phase2.phase).toBe("WALL_BREACHING");
    expect(phase2.currentTroops).toBe(0);
    expect(phase2.aliveSquads).toBe(0);
  });
});
