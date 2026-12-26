import {
  computeUnitCombatContribution,
  parseReadabilityMode,
  resolveBattlefieldShortcut,
  SHORTCUT_LEGEND_ITEMS,
  toggleReadabilityMode,
} from "../domain/services/cheongyeol-endgame-polish";
import {
  getTileProsperityBonus,
  resolveAnyTileGarrisonProfile,
} from "../domain/services/tile-defender-tiers";
import { generateDeterministicGarrisonInfo } from "../domain/services/slg-depth-systems";
import {
  CASTLE_INNER_LAND_PLOTS,
  getInnerLandGarrisonSpec,
} from "../domain/services/castle-inner-land-policy";
import {
  CAFE_CONVENIENCE_RULES,
  CAFE_RECOMMENDED_DECKS,
  matchCafeDecksForRoster,
} from "../domain/services/cheongyeol-cafe-decks";
import { continuousRefineGear, type ForgedGearItem } from "../domain/services/cheongyeol-equipment-horses";
import { rollOfficialHegemonyPack } from "../domain/services/cheongyeol-gacha-packs";
import {
  COMBAT_STATUS_GLOSSARY,
  evaluateTwoStageNightPhase,
  RECOMMENDED_GENERAL_LEVEL_BY_TILE,
  TACTIC_TRIGGER_ORDER,
} from "../domain/services/cheongyeol-combat-glossary";
import {
  getYanwuMatchScorePoints,
  resolveYanwuPrediction,
  YANWU_BROCADE_OPTIONS,
  YANWU_INITIAL_PREDICTION_COINS,
} from "../domain/services/cheongyeol-arena-merit-weather";
import {
  dispatchSwornAllySquad,
  evaluateGateSealLayer,
  evaluateLandDevelopmentEligibility,
  evaluateNationFoundingEligibility,
  getCityHegemonyRewardSpec,
  getSwornLevelBenefits,
} from "../domain/services/cheongyeol-alliance-buildings";
import {
  doesZeroTurnDebuffTriggerForAttacker,
  evaluateTroopPromotionEligibility,
  FIELD_MOVEMENT_AND_RECRUIT_TIPS,
  OFFICIAL_ADVANCED_TROOPS,
  OFFICIAL_COMMON_MASTERIES,
} from "../domain/services/cheongyeol-advanced-troops";
import type { HexTileEntity, PlayerGeneralEntity } from "../domain/entities/game-models";

describe("cheongyeol-endgame-polish (Sprint 37-40)", () => {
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

  it("Sprint 40: 월드 토지(Lv.1~10)와 내성 토지(8필지)가 토지별로 상이한 수비군 난이도·병력 배율을 가진다", () => {
    const lowDiffs = new Set<string>();
    for (let q = 1; q <= 20; q++) {
      lowDiffs.add(resolveAnyTileGarrisonProfile({ q, r: q + 3, resourceLevel: 2 }).difficulty);
    }
    expect(lowDiffs.size).toBeGreaterThanOrEqual(2);

    const innerDiffs = new Set<string>();
    const innerTroops = new Set<number>();
    for (const plot of CASTLE_INNER_LAND_PLOTS) {
      const spec = getInnerLandGarrisonSpec(plot, 2);
      innerDiffs.add(spec.difficulty);
      innerTroops.add(spec.troops);
    }
    expect(innerDiffs.size).toBe(3);
    expect(innerTroops.size).toBe(3);
  });

  it("Sprint 41: 공식 카페 #1352/#4556 토지 난이도 배율이 실제 전투 수비군 전력과 번영도에 반영된다", () => {
    expect(getTileProsperityBonus(0)).toBe(50);
    expect(getTileProsperityBonus(5)).toBe(500);
    expect(getTileProsperityBonus(12)).toBe(1200);

    const powers = new Set<number>();
    for (let q = 1; q <= 25; q++) {
      const tile = {
        id: `t-${q}`,
        seasonId: "s1",
        q,
        r: q + 5,
        terrain: "FARM",
        resourceLevel: 5,
        ownerPlayerId: null,
        cityId: null,
        garrisonPower: 1000,
        isRoad: false,
      } as unknown as HexTileEntity;
      const info = generateDeterministicGarrisonInfo({ seasonId: "s1", tile });
      const profile = resolveAnyTileGarrisonProfile({ q, r: q + 5, resourceLevel: 5 });
      expect(info.garrisonPower).toBe(Math.round(1000 * profile.powerModifier));
      expect(profile.recommendedDeck.length).toBeGreaterThan(0);
      expect(profile.recommendedLevel.length).toBeGreaterThan(0);
      powers.add(info.garrisonPower);
    }
    expect(powers.size).toBe(3);
  });

  it("Sprint 42: Lv.9~12 카페 #4578 난이도표와 #3433/#5012 보유 장수 기반 덱 매칭·대체 후보가 정상 동작한다", () => {
    const lv10Profile = resolveAnyTileGarrisonProfile({ q: 12, r: 19, resourceLevel: 10 });
    expect(lv10Profile.recommendedDeck).toContain("강유");
    expect(CAFE_CONVENIENCE_RULES.length).toBeGreaterThanOrEqual(4);

    const mockRoster = ["손책", "대교", "관우", "조운"].map((name, idx) => ({
      id: `pg-${idx}`,
      level: 20 - idx,
      general: {
        id: `g-${idx}`,
        name,
        rarity: 5,
        might: 90,
        intellect: 80,
        leadership: 85,
        speed: 82,
      },
    })) as unknown as PlayerGeneralEntity[];

    const matched = matchCafeDecksForRoster(mockRoster, "PIONEER");
    expect(matched[0]!.blueprint.id).toBe("pioneer-sondaeseong");
    expect(matched[0]!.confidence).toBe("CONFIRMED");
    expect(matched[0]!.matchedCount).toBe(2);
    expect(matched[0]!.substituteNames).toHaveLength(1);
    expect(matched[0]!.canApply).toBe(true);
  });

  it("Sprint 43: 카페 #1189 연속 제련(자동 유지/포기)과 #5651 가챠 장수/전법 제외(밴)가 정상 동작한다", () => {
    const baseGear: ForgedGearItem = {
      id: "eq-test-1",
      name: "청룡언월도",
      slot: "WEAPON",
      rarity: "PEERLESS",
      baseStatLabel: "무력",
      baseStatValue: 18,
      specialSkill: null,
      effect: null,
      isCarryover: false,
    };
    const ref = continuousRefineGear({
      item: baseGear,
      ironSandCount: 5,
      maxRolls: 5,
      seed: "sprint43-ref",
    });
    expect(ref.ok).toBe(true);
    if (ref.ok) {
      expect(ref.updated.baseStatValue).toBeGreaterThanOrEqual(baseGear.baseStatValue);
      expect(ref.rollsUsed).toBe(5);
      expect(ref.keptCount + ref.discardedCount).toBe(5);
    }

    for (let i = 0; i < 30; i += 1) {
      const pulls = rollOfficialHegemonyPack({
        packId: "PACK_1_YELLOW_TURBAN",
        currentPityCounter: 19,
        rollCount: 1,
        seed: `ban-test-${i}`,
        excludedGeneral: "화타",
        excludedTactic: "팔방전",
      });
      expect(pulls[0]!.rarity).toBe(5);
      expect(pulls[0]!.pulledName).not.toBe("화타");
      expect(pulls[0]!.pulledName).not.toBe("팔방전");
    }
  });

  it("Sprint 44: 카페 #1269/#1430 전법 발동 순서 5단계 · 이상상태/버프 19종 · 2단계 야간보호가 정확하다", () => {
    expect(TACTIC_TRIGGER_ORDER).toHaveLength(5);
    expect(COMBAT_STATUS_GLOSSARY.filter((t) => t.category === "DEBUFF")).toHaveLength(11);
    expect(COMBAT_STATUS_GLOSSARY.filter((t) => t.category === "BUFF")).toHaveLength(8);
    expect(RECOMMENDED_GENERAL_LEVEL_BY_TILE).toHaveLength(7);
    expect(evaluateTwoStageNightPhase(1).stage).toBe("NIGHT_STAGE_1");
    expect(evaluateTwoStageNightPhase(4).stage).toBe("NIGHT_STAGE_2");
    expect(evaluateTwoStageNightPhase(14).stage).toBe("DAY");
  });

  it("Sprint 45: 카페 #1032 연무 점수·예측 주화, #1073 5인 결의 오프라인 대체출격, #1513 토지개발·건국이 정확하다", () => {
    expect(getYanwuMatchScorePoints(3, 0)).toBe(10);
    expect(getYanwuMatchScorePoints(2, 1)).toBe(9);
    expect(getYanwuMatchScorePoints(1, 2)).toBe(1);
    expect(getYanwuMatchScorePoints(0, 3)).toBe(0);
    expect(YANWU_BROCADE_OPTIONS).toHaveLength(3);
    expect(YANWU_INITIAL_PREDICTION_COINS).toBe(6000);
    const winPred = resolveYanwuPrediction({ currentCoins: 6000, stake: 1000, didWin: true });
    expect(winPred.nextCoins).toBe(6500);
    const losePred = resolveYanwuPrediction({ currentCoins: 6000, stake: 1000, didWin: false });
    expect(losePred.nextCoins).toBe(5700);

    expect(getSwornLevelBenefits(3).weeklyQuota).toBe(4);
    expect(dispatchSwornAllySquad({ offlineMinutes: 10, primarySquadStatus: "IDLE", secondarySquadStatus: "IDLE" }).ok).toBe(false);
    const fallback = dispatchSwornAllySquad({ offlineMinutes: 20, primarySquadStatus: "WOUNDED", secondarySquadStatus: "IDLE" });
    expect(fallback.ok).toBe(true);
    expect(fallback.dispatchedSlot).toBe(2);

    expect(evaluateLandDevelopmentEligibility(3).targetLevel).toBe(7);
    expect(evaluateLandDevelopmentEligibility(5).targetLevel).toBe(8);
    expect(evaluateLandDevelopmentEligibility(6).eligible).toBe(false);
    expect(evaluateNationFoundingEligibility({ ownsCapitalCity: true, allianceLevel: 3 }).policyTier).toBe("국책");
  });

  it("Sprint 46: 카페 #1235 5부대 공존 덱 5종과 #983 관문 봉인층 10스택·낙양 패업 보상이 정확하다", () => {
    const coexistDecks = CAFE_RECOMMENDED_DECKS.filter((d) => d.id.startsWith("coexist-"));
    expect(coexistDecks).toHaveLength(5);
    expect(coexistDecks.map((d) => d.coreNames.join("·"))).toContain("유비·장비·황충");
    expect(coexistDecks.map((d) => d.coreNames.join("·"))).toContain("제갈량·대교·황개");

    expect(evaluateGateSealLayer(0).durabilityBonusPct).toBe(100);
    expect(evaluateGateSealLayer(4).stacksRemaining).toBe(6);
    expect(evaluateGateSealLayer(12).stacksRemaining).toBe(0);

    const luoyang = getCityHegemonyRewardSpec(20, true);
    expect(luoyang.hegemonyPoints).toBe(240);
    expect(luoyang.hegemonySlots).toBe(30);
    expect(luoyang.maxResidents).toBe(60);
    expect(getCityHegemonyRewardSpec(10).hegemonySlots).toBe(10);
  });

  it("Sprint 48: 카페 #3669 8대 고급 병종·정통, #3028 전장 팁, #2096 0턴 디버프 판정이 정확하다", () => {
    expect(OFFICIAL_ADVANCED_TROOPS).toHaveLength(8);
    expect(OFFICIAL_COMMON_MASTERIES).toHaveLength(4);
    expect(FIELD_MOVEMENT_AND_RECRUIT_TIPS).toHaveLength(5);
    expect(evaluateTroopPromotionEligibility({ generalLevel: 35, copper: 50000, alreadyPromoted: false }).canPromote).toBe(true);
    expect(evaluateTroopPromotionEligibility({ generalLevel: 40, copper: 30000, alreadyPromoted: true }).canEquipMastery).toBe(true);
    expect(doesZeroTurnDebuffTriggerForAttacker({ attackerInitiative: 190, targetInitiative: 150 }).triggers).toBe(true);
    expect(doesZeroTurnDebuffTriggerForAttacker({ attackerInitiative: 140, targetInitiative: 150 }).triggers).toBe(false);
  });
});
