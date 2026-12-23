import {
  ALL_STATUS_CODES_V3,
  applyNonlinearDiminishing,
  buildReplayTimelineV3,
  canTriggerNextChain,
  combineNonlinearRates,
  computeStreakModifier,
  ELEMENTAL_EXPLOSION_RECIPES,
  MAX_TRIGGER_CHAIN_DEPTH,
  NON_CONTROL_MARK_CODES,
  simulateCombatV3,
  STATUS_EFFECT_REGISTRY_V3,
  triggerMarkCombinationStep,
  type CombatV3SquadInput,
  type ElementalExplosionCode,
  type NonControlMarkCode,
} from "../services/combat-v2-engine";
import { simulateBattleWithV3 } from "../services/combat-v3-battle-adapter";
import {
  PROTAGONIST_KEYSTONES,
  SYNERGY_ITEM_CATALOG,
  validateDualEquipmentLoadout,
} from "../services/equipment-catalog";
import {
  LANE_POSITION_COMBAT_BUFFS,
  resolveLanePositionCombatBuff,
  type StrategicLanePosition,
} from "../services/faction-lane-buff.service";
import {
  DEFAULT_SQUAD_COST_CAP,
  evaluateHistoricalBondsV3,
  evaluateSquadCompositionV3,
  evaluateTagResonancesV3,
  EXPANDED_SQUAD_COST_CAP,
  validateSquadCostCap,
} from "../services/synergy-and-formation";
import {
  COMMON_TACTICS_V3,
  countAllAwakeningDoctrines,
  createProtagonistV3Spec,
  FORBIDDEN_COMMERCIAL_TACTIC_NAMES,
  getGeneralV3ByCode,
  PHASE1_FOUR_DECK_PRESETS,
  ROSTER_30_GENERALS_V3,
  TACTIC_TIMING_V3_META,
  validateSquadCommonTactics,
  type Phase1DeckPreset,
} from "../services/tactics-catalog";

function buildSquadFromPreset(
  preset: Phase1DeckPreset,
  troops = 9000,
  initialStreakCount = 0
): CombatV3SquadInput {
  return {
    name: preset.name,
    troopType: preset.troopType,
    troops,
    lanePosition: preset.lanePosition,
    initialStreakCount,
    members: preset.members.map((m) => ({
      generalCode: m.generalCode,
      awakening: m.awakening,
      itemCodes: m.itemCodes,
      commonTacticIds: m.commonTacticIds,
    })),
  };
}

function runSeries(
  attacker: CombatV3SquadInput,
  defender: CombatV3SquadInput,
  trials = 20
): {
  attackerWins: number;
  defenderWins: number;
  draws: number;
  totalFireStorms: number;
  totalReactions: number;
  shutdownCount: number;
  maxChainDepthObserved: number;
} {
  let attackerWins = 0;
  let defenderWins = 0;
  let draws = 0;
  let totalFireStorms = 0;
  let totalReactions = 0;
  let shutdownCount = 0;
  let maxChainDepthObserved = 0;

  for (let i = 0; i < trials; i++) {
    const res = simulateCombatV3({
      seed: 20260401 + i * 7919,
      attacker,
      defender,
      maxRounds: 8,
    });
    if (res.outcome === "VICTORY") attackerWins += 1;
    else if (res.outcome === "DEFEAT") defenderWins += 1;
    else draws += 1;

    totalFireStorms += res.explosionsTriggered.FIRE_STORM ?? 0;
    totalReactions += res.reactionsTriggered;
    if (res.shutdownTriggered) shutdownCount += 1;
    maxChainDepthObserved = Math.max(maxChainDepthObserved, res.maxChainDepthReached);
  }

  return {
    attackerWins,
    defenderWins,
    draws,
    totalFireStorms,
    totalReactions,
    shutdownCount,
    maxChainDepthObserved,
  };
}

describe("SLG 전투 엔진 v3 — 36종 상태효과 · 6대 원소폭발 · 비선형 감쇠 · 재귀 차단", () => {
  test("6대 분류 총 36종 상태효과가 정확히 정의되고 비제어 표식 6종은 불굴을 관통한다", () => {
    expect(ALL_STATUS_CODES_V3).toHaveLength(36);
    const countsByCategory = ALL_STATUS_CODES_V3.reduce<Record<string, number>>((acc, code) => {
      const cat = STATUS_EFFECT_REGISTRY_V3[code].category;
      acc[cat] = (acc[cat] ?? 0) + 1;
      return acc;
    }, {});

    expect(countsByCategory).toEqual({
      DEFENSE_SURVIVAL: 6,
      CONTROL_CURSE: 9,
      NON_CONTROL_MARK: 6,
      DOT_SPECIAL: 6,
      POE_AMP_TRIGGER: 6,
      STREAK: 3,
    });

    expect(NON_CONTROL_MARK_CODES.size).toBe(6);
    for (const mark of NON_CONTROL_MARK_CODES) {
      expect(STATUS_EFFECT_REGISTRY_V3[mark].bypassesUnyielding).toBe(true);
      expect(STATUS_EFFECT_REGISTRY_V3[mark].isHardControl).toBe(false);
    }
    expect(STATUS_EFFECT_REGISTRY_V3.STUN.isHardControl).toBe(true);
    expect(STATUS_EFFECT_REGISTRY_V3.STUN.bypassesUnyielding).toBe(false);
  });

  test("6대 원소·전술 폭발 레시피가 모두 정상 발동하고 체인 깊이 1 초과 재귀를 100% 차단한다", () => {
    expect(ELEMENTAL_EXPLOSION_RECIPES).toHaveLength(6);
    expect(MAX_TRIGGER_CHAIN_DEPTH).toBe(1);
    expect(canTriggerNextChain(0)).toBe(true);
    expect(canTriggerNextChain(1)).toBe(false);

    const expectedPairs: Array<[NonControlMarkCode, NonControlMarkCode, ElementalExplosionCode]> = [
      ["MARK_FIRE", "MARK_WIND", "FIRE_STORM"],
      ["MARK_WET", "MARK_SHOCK", "CHAIN_LIGHTNING"],
      ["MARK_VENOM", "MARK_RIFT", "ROT_BURST"],
      ["MARK_FIRE", "MARK_WET", "STEAM_FOG"],
      ["MARK_SHOCK", "MARK_WIND", "THUNDER_VORTEX"],
      ["MARK_RIFT", "MARK_FIRE", "ARMOR_MELT"],
    ];

    for (const [m1, m2, expectedCode] of expectedPairs) {
      const step1 = triggerMarkCombinationStep({
        existingMarks: new Set([m1]),
        incomingMark: m2,
        currentChainDepth: 0,
      });
      expect(step1.explosion).toBe(expectedCode);
      expect(step1.nextChainDepth).toBe(1);
      expect(step1.blockedByRecursionGuard).toBe(false);
      expect(step1.nextMarks.has(m1)).toBe(false);

      // 체인 깊이 1에서 연쇄 폭발 재귀 시도 → 즉시 차단되어야 함
      const blockedStep = triggerMarkCombinationStep({
        existingMarks: new Set([m1]),
        incomingMark: m2,
        currentChainDepth: 1,
      });
      expect(blockedStep.explosion).toBeNull();
      expect(blockedStep.blockedByRecursionGuard).toBe(true);
      expect(blockedStep.nextChainDepth).toBe(1);
    }
  });

  test("비선형 감쇠 공식((1-기존)×신규) 및 연참(연전→천하무쌍) 보정이 정확하다", () => {
    expect(applyNonlinearDiminishing(0.5, 0.4)).toBeCloseTo(0.7, 4);
    expect(combineNonlinearRates([0.5, 0.5, 0.5], 0.75)).toBe(0.75);

    expect(computeStreakModifier(1).status).toBe("NONE");
    expect(computeStreakModifier(3).status).toBe("STREAK_CHAIN");
    const unrivaled = computeStreakModifier(5);
    expect(unrivaled.status).toBe("STREAK_UNRIVALED");
    expect(unrivaled.isUnrivaled).toBe(true);
    expect(unrivaled.damageTakenMult).toBe(1.25);
  });
});

describe("SLG v3 — 시너지 아이템 18선 · 장비 이원화 · 무장 30인(90종 도략)", () => {
  test("시너지 아이템 18종(4대 역할군, Phase 1 핵심 8종)과 주인공 키스톤 4종이 완비되어 있다", () => {
    expect(SYNERGY_ITEM_CATALOG).toHaveLength(18);
    expect(SYNERGY_ITEM_CATALOG.filter((i) => i.isPhase1Core)).toHaveLength(8);
    expect(Object.keys(PROTAGONIST_KEYSTONES)).toHaveLength(4);

    for (const item of SYNERGY_ITEM_CATALOG) {
      expect(item.ruleTransformDesc.length).toBeGreaterThan(5);
      expect(item.tradeoffDesc.length).toBeGreaterThan(2);
    }
  });

  test("3인 장비 이원화 규칙: 일반 무장은 2슬롯(주인공 코어·키스톤 불가), 주인공은 6슬롯+키스톤 허용", () => {
    const invalidNormal = validateDualEquipmentLoadout([
      {
        name: "여포",
        isProtagonist: false,
        itemCodes: ["FRENZY_TWIN_BLADES", "CLEAR_HAIRPIN", "STREAK_BANNER"],
        keystone: "BLOOD_PACT",
      },
    ]);
    expect(invalidNormal.valid).toBe(false);
    expect(invalidNormal.errors.length).toBeGreaterThanOrEqual(3);

    const validHybrid = validateDualEquipmentLoadout([
      {
        name: "주인공",
        isProtagonist: true,
        itemCodes: [
          "FRENZY_TWIN_BLADES",
          "THORN_IRON_ARMOR",
          "TAIJI_CONVERT_STONE",
          "GALE_FEATHER",
          "CLEAR_HAIRPIN",
          "GIANT_HUNTER_MARK",
        ],
        keystone: "GLASS_CANNON_COC",
      },
      {
        name: "관우",
        isProtagonist: false,
        itemCodes: ["ARMOR_BREAKER_AWL", "GIANT_HUNTER_MARK"],
      },
      {
        name: "법정",
        isProtagonist: false,
        itemCodes: ["MIRROR_SHIELD"],
      },
    ]);
    expect(validHybrid.valid).toBe(true);
    expect(validHybrid.activeSquadSets).toContain("GIANT_HUNTER_MARK");
  });

  test("무장 30인(에이스12+시너지12+보충6), 90종 각성 도략, REACTION 타이밍 및 상용 IP 금지선 0건", () => {
    expect(ROSTER_30_GENERALS_V3).toHaveLength(30);
    expect(ROSTER_30_GENERALS_V3.filter((g) => g.tier === "ACE")).toHaveLength(12);
    expect(ROSTER_30_GENERALS_V3.filter((g) => g.tier === "SYNERGY")).toHaveLength(12);
    expect(ROSTER_30_GENERALS_V3.filter((g) => g.tier === "FLEX")).toHaveLength(6);
    expect(ROSTER_30_GENERALS_V3.filter((g) => g.isPhase1Core)).toHaveLength(12);
    expect(countAllAwakeningDoctrines()).toBe(90);
    expect(TACTIC_TIMING_V3_META["반응"].label).toBe("반응");

    for (const g of ROSTER_30_GENERALS_V3) {
      expect(FORBIDDEN_COMMERCIAL_TACTIC_NAMES).not.toContain(g.uniqueSkill.name);
      for (const b of ["A", "B", "C"] as const) {
        expect(FORBIDDEN_COMMERCIAL_TACTIC_NAMES).not.toContain(g.awakenings[b].name);
      }
    }

    const hero = createProtagonistV3Spec("ELEMENTAL_DETONATOR", "ARCHER");
    expect(hero.cost).toBe(5);
  });
});

describe("SLG v3 — 18코스트 상한 · 태그 공명 6종 · 역사 인연 6종 · 3라인 전장 버프", () => {
  test("부대 총 코스트 18코 상한(확장 19코) 및 중복 무장 차단 검증", () => {
    expect(DEFAULT_SQUAD_COST_CAP).toBe(18);
    expect(EXPANDED_SQUAD_COST_CAP).toBe(19);

    // 7+7+7 = 21코 → 차단
    const overCap = validateSquadCostCap([
      { generalCode: "LU_BU", awakening: "A" },
      { generalCode: "ZHOU_YU", awakening: "A" },
      { generalCode: "SIMA_YI", awakening: "A" },
    ]);
    expect(overCap.valid).toBe(false);
    expect(overCap.totalCost).toBe(21);

    // 7+6+5 = 18코 → 통과
    const exact18 = validateSquadCostCap([
      { generalCode: "SIMA_YI", awakening: "A" },
      { generalCode: "DIAN_WEI", awakening: "A" },
      { generalCode: "LU_SU", awakening: "B" },
    ]);
    expect(exact18.valid).toBe(true);
    expect(exact18.totalCost).toBe(18);

    // 7+7+5 = 19코 → 기본 18코 차단, 확장 19코 통과
    const cost19 = [
      { generalCode: "LU_BU", awakening: "A" as const },
      { generalCode: "GUAN_YU", awakening: "A" as const },
      { generalCode: "GUO_JIA", awakening: "A" as const },
    ];
    expect(validateSquadCostCap(cost19, 18).valid).toBe(false);
    expect(validateSquadCostCap(cost19, 19).valid).toBe(true);
  });

  test("메커니즘 태그 공명 6종 및 역사 인연 6종이 정확히 판정된다", () => {
    const getSpecs = (codes: string[]) =>
      codes.map((c) => getGeneralV3ByCode(c)).filter((g): g is NonNullable<typeof g> => g !== null);

    expect(evaluateTagResonancesV3(getSpecs(["ZHOU_YU", "LU_XUN", "HUANG_GAI"])).map((r) => r.code)).toContain("ELEMENTAL_2_PLUS_1");
    expect(evaluateTagResonancesV3(getSpecs(["LU_BU", "GUO_JIA", "DIAO_CHAN"])).map((r) => r.code)).toContain("STREAK_BATTERY");
    expect(evaluateTagResonancesV3(getSpecs(["SIMA_YI", "DIAN_WEI", "LU_SU"])).map((r) => r.code)).toContain("IRON_FORTRESS");
    expect(evaluateTagResonancesV3(getSpecs(["JIA_XU", "LI_RU", "CHENG_YU"])).map((r) => r.code)).toContain("VENOM_PLAGUE");
    expect(evaluateTagResonancesV3(getSpecs(["ZHAO_YUN", "MA_CHAO", "GAN_NING"])).map((r) => r.code)).toContain("GUERRILLA_STEALTH");
    expect(evaluateTagResonancesV3(getSpecs(["GUAN_YU", "FA_ZHENG", "ZHANG_CHUNHUA"])).map((r) => r.code)).toContain("GIANT_SLAYER");

    expect(evaluateHistoricalBondsV3(["LIU_BEI", "GUAN_YU", "ZHANG_FEI"]).map((b) => b.code)).toContain("PEACH_GARDEN");
    expect(evaluateHistoricalBondsV3(["ZHOU_YU", "LU_XUN", "HUANG_GAI"]).map((b) => b.code)).toContain("RED_CLIFF_FIRE");
    expect(evaluateHistoricalBondsV3(["LU_BU", "DIAO_CHAN", "CHEN_GONG"]).map((b) => b.code)).toContain("CHAIN_PLOT");
    expect(evaluateHistoricalBondsV3(["ZHUGE_LIANG", "PANG_TONG", "XU_SHU"]).map((b) => b.code)).toContain("WOLONG_FENGCHU");
    expect(evaluateHistoricalBondsV3(["CAO_CAO", "SIMA_YI", "DIAN_WEI"]).map((b) => b.code)).toContain("WEI_IRON_WALL");
    expect(evaluateHistoricalBondsV3(["JIA_XU", "LI_RU", "CHENG_YU"]).map((b) => b.code)).toContain("CHAOS_VENOM");

    const positions: StrategicLanePosition[] = ["TOP", "MID", "BOT", "FLEX_ROAM", "FLEX_ANTI_META"];
    for (const pos of positions) {
      expect(LANE_POSITION_COMBAT_BUFFS[pos]).toBeDefined();
      expect(resolveLanePositionCombatBuff(pos)?.position).toBe(pos);
    }

    const comp = evaluateSquadCompositionV3({
      members: PHASE1_FOUR_DECK_PRESETS.MID_FIRE_STORM.members,
      lanePosition: "MID",
    });
    expect(comp.costCheck.valid).toBe(true);
    expect(comp.laneBuff?.position).toBe("MID");
    expect(comp.historicalBonds.map((b) => b.code)).toContain("RED_CLIFF_FIRE");
  });
});

describe("SLG v3 — Phase 1 핵심 4대 완성 덱 간 먹이사슬 상성 순환 시뮬레이션", () => {
  test("1) 여포 초고속 연참(전략1) > 주유 화염폭풍(미드)", () => {
    const lubu = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.FLEX1_LUBU_BLITZ, 9000, 0);
    const zhouyu = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.MID_FIRE_STORM, 9000, 0);
    const stats = runSeries(lubu, zhouyu, 20);

    expect(stats.attackerWins).toBeGreaterThanOrEqual(13);
    expect(stats.maxChainDepthObserved).toBeLessThanOrEqual(1);
  });

  test("2) 관우 거인사냥(전략2) > 여포 천하무쌍(5연참+) + 무쌍 저지 & REACTION 발동", () => {
    const guanyu = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.FLEX2_GIANT_SLAYER, 9000, 0);
    const lubuUnrivaled = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.FLEX1_LUBU_BLITZ, 9000, 5);
    const stats = runSeries(guanyu, lubuUnrivaled, 20);

    expect(stats.attackerWins).toBeGreaterThanOrEqual(13);
    expect(stats.shutdownCount).toBeGreaterThanOrEqual(13);
    expect(stats.totalReactions).toBeGreaterThan(0);
    expect(stats.maxChainDepthObserved).toBeLessThanOrEqual(1);
  });

  test("3) 주유 화염폭풍(미드) > 사마의 철벽(탑) + 화염폭풍 폭발 & REACTION 발동", () => {
    const zhouyu = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.MID_FIRE_STORM, 9000, 0);
    const simayi = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.TOP_IRON_WALL, 9000, 0);
    const stats = runSeries(zhouyu, simayi, 20);

    expect(stats.attackerWins).toBeGreaterThanOrEqual(13);
    expect(stats.totalFireStorms).toBeGreaterThan(0);
    expect(stats.totalReactions).toBeGreaterThan(0);
    expect(stats.maxChainDepthObserved).toBeLessThanOrEqual(1);
  });

  test("4) 사마의 철벽(탑) > 관우 거인사냥(일반전 · 비천하무쌍)", () => {
    const simayi = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.TOP_IRON_WALL, 9000, 0);
    const guanyu = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.FLEX2_GIANT_SLAYER, 9000, 0);
    const stats = runSeries(simayi, guanyu, 20);

    expect(stats.attackerWins).toBeGreaterThanOrEqual(12);
    expect(stats.maxChainDepthObserved).toBeLessThanOrEqual(1);
  });
});

describe("SLG v3 — 천하결전식 풀 트레이스 · 0턴 포진 · 행동순서 · 변화량(누적치) · 집계", () => {
  test("0턴 포진, 턴별 행동 순서, 소수점 2자리 변화량(누적치), 통계 6인 및 턴 스냅샷이 생성된다", () => {
    const guanyu = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.FLEX2_GIANT_SLAYER, 9000, 0);
    const lubuUnrivaled = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.FLEX1_LUBU_BLITZ, 9000, 5);
    const res = simulateCombatV3({
      seed: 20260401,
      attacker: guanyu,
      defender: lubuUnrivaled,
      maxRounds: 8,
    });

    // 1. 0턴 포진 기록 존재
    const formation = res.traceEntries.filter((e) => e.turn === 0 && e.phase === "FORMATION");
    expect(formation.length).toBeGreaterThanOrEqual(4);

    // 2. 턴별 행동 순서 판단 완료 + orderSnapshot 존재
    const orders = res.traceEntries.filter((e) => e.phase === "ACTION_ORDER");
    expect(orders.length).toBe(res.roundsPlayed);
    expect(orders[0]?.orderSnapshot?.length).toBe(6);

    // 3. 소수점 2자리 변화량(누적치) 포맷 검증 (스탯 감소 · 비선형 피감 · 피해 손실 + 자연스러운 받침 조사)
    const allMessages = res.traceEntries.map((e) => e.message).join("\n");
    expect(allMessages).toMatch(/【무력】이 \d+\.\d{2}\(\d+\.\d{2}\) 감소했습니다\./);
    expect(allMessages).toMatch(/【받는 피해】가 \d+\.\d{2}%\(-\d+\.\d{2}%\) 감소했습니다\./);
    expect(allMessages).toMatch(/병력이 [\d,]+\([\d,]+\) 손실됐습니다\./);
    expect(allMessages).not.toContain("이(가)");

    // 4. isDetail: false 압축 모드 vs 풀 트레이스 구분
    const coreOnly = res.traceEntries.filter((e) => !e.isDetail);
    expect(coreOnly.length).toBeGreaterThan(0);
    expect(coreOnly.length).toBeLessThan(res.traceEntries.length);

    // 5. 영문 Enum 키 노출 0건
    for (const forbidden of ["FIRE_STORM", "GIANT_HUNTER_MARK", "STREAK_BANNER", "UNYIELDING", "OVERPOWER"]) {
      expect(allMessages).not.toContain(forbidden);
    }

    // 6. 무장별 통계 6인 및 0~종료턴 스냅샷
    expect(res.generalStats).toHaveLength(6);
    expect(res.generalStats.some((g) => g.totalDamageDealt > 0)).toBe(true);
    expect(res.turnSnapshots.length).toBe(res.roundsPlayed + 1);
    expect(res.turnSnapshots[0]?.turn).toBe(0);
    expect(res.turnSnapshots[0]?.attackerTroops).toBe(9000);
  });

  test("공용 일반전법 24선 · 부대 내 중복 금지 검증 · 9전법 프리셋 포진/전투 트레이스 발동", () => {
    expect(COMMON_TACTICS_V3).toHaveLength(24);
    for (const t of COMMON_TACTICS_V3) {
      expect(FORBIDDEN_COMMERCIAL_TACTIC_NAMES).not.toContain(t.name);
    }

    // 중복 장착 차단 검증
    const dupCheck = validateSquadCommonTactics([
      { name: "여포", commonTacticIds: ["CHAIN_ASSAULT", "BLOOD_STREAK_ENGINE"] },
      { name: "곽가", commonTacticIds: ["CHAIN_ASSAULT", "STRATEGIST_BOOST"] },
    ]);
    expect(dupCheck.valid).toBe(false);
    expect(dupCheck.errors[0]).toContain("중복 장착");

    // 4대 정석 프리셋 모두 9전법(일반전법 6개 비중복) 적합 검증
    for (const preset of Object.values(PHASE1_FOUR_DECK_PRESETS)) {
      const check = validateSquadCommonTactics(
        preset.members.map((m) => ({ name: m.generalCode, commonTacticIds: m.commonTacticIds }))
      );
      expect(check.valid).toBe(true);
      expect(check.totalEquippedCount).toBe(6);
    }

    // 실제 9전법 전투에서 0턴 지휘 전법 및 턴 중 공용 전법 트레이스 발동 + 연쇄 깊이 <= 1 확인
    const lubu = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.FLEX1_LUBU_BLITZ, 9000, 0);
    const zhouyu = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.MID_FIRE_STORM, 9000, 0);
    const res = simulateCombatV3({ seed: 20260401, attacker: lubu, defender: zhouyu, maxRounds: 8 });
    const msgs = res.traceEntries.map((e) => e.message).join("\n");
    expect(msgs).toContain("【군사참모】");
    expect(msgs).toContain("【금성철벽】");
    expect(res.maxChainDepthReached).toBeLessThanOrEqual(1);
  });

  test("리플레이 타임라인 빌더: 프레임 시퀀스·턴 점프 인덱스·베스트 턴·최종 병력 정합성 검증", () => {
    const zhouyu = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.MID_FIRE_STORM, 9000, 0);
    const simayi = buildSquadFromPreset(PHASE1_FOUR_DECK_PRESETS.TOP_IRON_WALL, 9000, 0);
    const res = simulateCombatV3({ seed: 20260401, attacker: zhouyu, defender: simayi, maxRounds: 8 });
    const timeline = buildReplayTimelineV3({
      result: res,
      attackerTroopType: zhouyu.troopType,
      defenderTroopType: simayi.troopType,
    });

    expect(timeline.frames.length).toBeGreaterThan(5);
    expect(timeline.turnStartFrameIndices[0]).toBe(0);
    expect(timeline.turnStartFrameIndices[1]).toBeGreaterThan(0);
    expect(timeline.bestTurnMarkers.length).toBeGreaterThan(0);

    const lastFrame = timeline.frames[timeline.frames.length - 1]!;
    expect(lastFrame.attackerTotalTroops).toBe(res.remainingAttackerTroops);
    expect(lastFrame.defenderTotalTroops).toBe(res.remainingDefenderTroops);
    expect(lastFrame.units).toHaveLength(6);
  });

  test("실서버 v3 전투 어댑터(simulateBattleWithV3): 결정론적 결과·개별 무장 딜 집계·표준 BattleTelemetry 호환 검증", () => {
    const makeGen = (code: string, name: string) => ({
      level: 25,
      general: {
        id: `gen-${code}`,
        code,
        name,
        faction: "SHU" as const,
        rarity: 5,
        might: 92,
        intellect: 78,
        leadership: 88,
        speed: 85,
        aptitudes: { CAVALRY: "S" as const, SPEAR: "A" as const, ARCHER: "B" as const, SHIELD: "A" as const, SIEGE: "B" as const },
        skillName: "칠진칠출",
        skillType: "ACTIVE" as const,
        skillDesc: "고유 전법",
        skillRate: 45,
        skillPower: 160,
        portraitUrl: null,
      },
    });
    const input = {
      seed: 20261224,
      isCitySiege: false,
      attacker: {
        name: "제1군",
        troopType: "CAVALRY" as const,
        troops: 3000,
        generals: [makeGen("ZHAO_YUN", "조운"), makeGen("GUAN_YU", "관우"), makeGen("ZHANG_FEI", "장비")],
      },
      defender: {
        name: "Lv.4 변경 수비군",
        troopType: "SHIELD" as const,
        troops: 1200,
        generals: [makeGen("NPC_1", "변경 수비장")],
      },
    };
    const r1 = simulateBattleWithV3(input);
    const r2 = simulateBattleWithV3(input);
    expect(r1.outcome).toBe(r2.outcome);
    expect(r1.attackerLosses).toBe(r2.attackerLosses);
    expect(r1.defenderLosses).toBe(r2.defenderLosses);
    expect(r1.summary).toContain("[v3 실전]");
    expect(r1.telemetry.units.length).toBe(4);
    expect(r1.telemetry.units.some((u) => u.side === "ATTACKER" && u.totalDamage > 0)).toBe(true);
  });
});
