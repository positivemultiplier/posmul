import type {
  GeneralEntity,
  PlayerGeneralEntity,
  StatusEffectCode,
} from "../entities/game-models";
import {
  getAptitudeMultiplier,
  getTroopCounterMultiplier,
  TROOP_LABELS,
  type TroopType,
} from "../value-objects/troop-type";
import {
  classifyGeneralRole,
  evaluateSquadSynergies,
  FORMATION_SPECS,
  type FormationType,
} from "./synergy-and-formation";

export type StrategistStyle = "BLITZ" | "ENDURANCE" | "SIEGE";
export type StrategistPlanKind = "META" | "SIGNATURE" | "COUNTER";

export interface MetaDeckShareEntry {
  readonly comboKey: string;
  readonly title: string;
  readonly generalCodes: readonly [string, string, string];
  readonly troopType: TroopType;
  readonly sharePercent: number;
  readonly weakTroop: TroopType;
  readonly weakStatuses: readonly StatusEffectCode[];
  readonly counterDeckHint: string;
}

export interface MetaSharePenaltyResult {
  readonly comboKey: string;
  readonly sharePercent: number;
  readonly isOverrepresented: boolean;
  /** 점유율 >= 20% 시 받는 피해 증가율 (0.03 ~ 0.05) */
  readonly extraDamageTakenRate: number;
  /** 인기 덱을 저격하는 카운터 편성 공격 보너스 (0 또는 0.05) */
  readonly counterAttackBonusRate: number;
  readonly reason: string;
}

export interface StrategistDeckMember {
  readonly general: GeneralEntity;
  readonly playerGeneralId: string | null;
  readonly level: number;
  readonly roleLabel: string;
  readonly isTrialFallback: boolean;
}

export interface StrategistRecommendation {
  readonly kind: StrategistPlanKind;
  readonly badge: string;
  readonly title: string;
  readonly subtitle: string;
  readonly style: StrategistStyle;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly members: readonly [StrategistDeckMember, StrategistDeckMember, StrategistDeckMember];
  readonly estimatedPower: number;
  readonly synergyTitles: ReadonlyArray<string>;
  readonly weakTroop: TroopType;
  readonly weakStatusLabel: string;
  readonly recommendedCounterDeck: string;
  readonly metaPenalty: MetaSharePenaltyResult;
  readonly rationale: string;
}

export interface SeasonMetaCounterPreset {
  readonly id: string;
  readonly targetHeroCode: string;
  readonly targetHeroName: string;
  readonly title: string;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly generalCodes: readonly [string, string, string];
  readonly keyMechanism: string;
  readonly counterAdvantage: string;
}

/** 인기 덱 대응 보정 임계치 (명세서 7장: 서버 동일 3인 조합 점유율 20% 초과 시 자동 보정) */
export const META_SHARE_PENALTY_THRESHOLD_PCT = 20;

export const STRATEGIST_STYLE_SPECS: Readonly<
  Record<
    StrategistStyle,
    { readonly label: string; readonly shortDesc: string; readonly defaultFormation: FormationType }
  >
> = {
  BLITZ: {
    label: "속전속결",
    shortDesc: "선공·연격·기병 돌파로 4라운드 내 승부 결정",
    defaultFormation: "FISH_SCALE",
  },
  ENDURANCE: {
    label: "지구전",
    shortDesc: "방패·보호막·치유·제어로 후반 8라운드 역전",
    defaultFormation: "SQUARE_SHIELD",
  },
  SIEGE: {
    label: "공성·돌파",
    shortDesc: "성벽 파괴·화공·파어로 관문과 버프성 함락",
    defaultFormation: "SIEGE_RAM",
  },
};

/** 정렬된 3인 조합 고유 키 생성 (순서 무관하게 동일 조합 인식) */
export function buildComboKey(codes: ReadonlyArray<string>): string {
  return [...codes]
    .map((c) => c.trim().toUpperCase())
    .sort()
    .join("+");
}

/** 시즌 1 현재 서버 인기 3인 조합 점유율 (0티어 복붙 억제 기준 표) */
export const SERVER_META_DECK_SHARES: ReadonlyArray<MetaDeckShareEntry> = [
  {
    comboKey: buildComboKey(["LU_BU", "ZHANG_LIAO", "SUN_SHANGXIANG"]),
    title: "여포·장료·손상향 천하무쌍 기병 폭딜",
    generalCodes: ["LU_BU", "ZHANG_LIAO", "SUN_SHANGXIANG"],
    troopType: "CAVALRY",
    sharePercent: 28.4,
    weakTroop: "SPEAR",
    weakStatuses: ["DISARM", "INTIMIDATE"],
    counterDeckHint: "관우·장비·제갈량 창병 무장해제 카운터",
  },
  {
    comboKey: buildComboKey(["CAO_CAO", "LIU_BEI", "SUN_QUAN"]),
    title: "조조·유비·손권 삼국 군주 철벽 유지",
    generalCodes: ["CAO_CAO", "LIU_BEI", "SUN_QUAN"],
    troopType: "SHIELD",
    sharePercent: 22.1,
    weakTroop: "CAVALRY",
    weakStatuses: ["BLEED", "PIERCE"],
    counterDeckHint: "마초·감녕·동탁 파어·출혈 돌파 덱",
  },
  {
    comboKey: buildComboKey(["ZHOU_YU", "ZHANG_JIAO", "YUAN_SHAO"]),
    title: "주유·장각·원소 적벽 화공 연소덱",
    generalCodes: ["ZHOU_YU", "ZHANG_JIAO", "YUAN_SHAO"],
    troopType: "ARCHER",
    sharePercent: 16.5,
    weakTroop: "SHIELD",
    weakStatuses: ["CLEANSE", "SILENCE"],
    counterDeckHint: "조운·유비·사마의 정화·방패 반격덱",
  },
  {
    comboKey: buildComboKey(["ZHUGE_LIANG", "SIMA_YI", "DIAO_CHAN"]),
    title: "제갈량·사마의·초선 쌍지략 제어덱",
    generalCodes: ["ZHUGE_LIANG", "SIMA_YI", "DIAO_CHAN"],
    troopType: "SPEAR",
    sharePercent: 14.2,
    weakTroop: "ARCHER",
    weakStatuses: ["DOUBLE_STRIKE", "CLEANSE"],
    counterDeckHint: "태사자·손권·주유 패시브 연격 궁병덱",
  },
];

/** 명세서 7장: 시즌 핵심 무장(여포) 중심 사전 설계 카운터 덱 4종 */
export const SEASON_META_COUNTER_CATALOG: ReadonlyArray<SeasonMetaCounterPreset> = [
  {
    id: "counter-spear-disarm",
    targetHeroCode: "LU_BU",
    targetHeroName: "여포",
    title: "① 창병 무장해제 봉쇄덱",
    troopType: "SPEAR",
    formation: "SQUARE_SHIELD",
    generalCodes: ["GUAN_YU", "ZHANG_FEI", "ZHUGE_LIANG"],
    keyMechanism: "창병 상성(+20%) + 관우 무장해제(평타·연격 차단) + 제갈량 액티브 견제",
    counterAdvantage: "기병 폭딜덱 상대 승률 +18%p · 초반 1~3턴 피해 대폭 억제",
  },
  {
    id: "counter-shield-thorns",
    targetHeroCode: "LU_BU",
    targetHeroName: "여포",
    title: "② 철벽 보호막·반사 유지덱",
    troopType: "SHIELD",
    formation: "SQUARE_SHIELD",
    generalCodes: ["CAO_CAO", "XIAHOU_DUN", "LIU_BEI"],
    keyMechanism: "조조 허약(공격력 -20%) + 하후돈 보호막 반격 + 유비 매 턴 지속 치유",
    counterAdvantage: "4턴 이후 여포 체력 소진 구간에서 후반 역전 특화",
  },
  {
    id: "counter-confuse-chaos",
    targetHeroCode: "LU_BU",
    targetHeroName: "여포",
    title: "③ 혼란·자해 유도 책략덱",
    troopType: "SPEAR",
    formation: "BALANCED",
    generalCodes: ["DIAO_CHAN", "GUO_JIA", "SIMA_YI"],
    keyMechanism: "초선·곽가 혼란 부여로 고무력 여포의 화력을 역이용 + 사마의 후반 책략 폭발",
    counterAdvantage: "지력 낮은 무력 올인 덱에 치명적인 책략 피해",
  },
  {
    id: "counter-speed-snipe",
    targetHeroCode: "LU_BU",
    targetHeroName: "여포",
    title: "④ 초고속 주장 저격 기병덱",
    troopType: "CAVALRY",
    formation: "FISH_SCALE",
    generalCodes: ["ZHAO_YUN", "MA_CHAO", "GAN_NING"],
    keyMechanism: "조운 보호막 선봉 + 마초 선공 연격 + 감녕 파어 관통으로 아군 피해 전 주장 제거",
    counterAdvantage: "방어력이 취약한 적 부장·보조 무장을 2턴 내 조기 이탈",
  },
];

/** 동일 3인 조합 서버 점유율 기반 0티어 복붙 억제 대응 보정 계산 */
export function evaluateMetaSharePenalty(params: {
  readonly generalCodes: ReadonlyArray<string>;
  readonly troopType?: TroopType;
  readonly metaShares?: ReadonlyArray<MetaDeckShareEntry>;
}): MetaSharePenaltyResult {
  const shares = params.metaShares ?? SERVER_META_DECK_SHARES;
  const key = buildComboKey(params.generalCodes);
  const matched = shares.find((s) => s.comboKey === key);
  const topMeta = [...shares].sort((a, b) => b.sharePercent - a.sharePercent)[0];

  if (matched && matched.sharePercent >= META_SHARE_PENALTY_THRESHOLD_PCT) {
    const extraDamageTakenRate =
      matched.sharePercent >= 35 ? 0.05 : matched.sharePercent >= 28 ? 0.04 : 0.03;
    return {
      comboKey: key,
      sharePercent: matched.sharePercent,
      isOverrepresented: true,
      extraDamageTakenRate,
      counterAttackBonusRate: 0,
      reason: `서버 점유율 ${matched.sharePercent.toFixed(1)}% (임계 20% 초과) → 메타 대응 보정: 받는 피해 +${Math.round(extraDamageTakenRate * 100)}%`,
    };
  }

  // 서버 1위 인기 덱의 취약 병종으로 편성 시 카운터 보너스 부여
  const isCounteringTop =
    Boolean(topMeta && params.troopType && params.troopType === topMeta.weakTroop);

  return {
    comboKey: key,
    sharePercent: matched?.sharePercent ?? 4.5,
    isOverrepresented: false,
    extraDamageTakenRate: 0,
    counterAttackBonusRate: isCounteringTop ? 0.05 : 0,
    reason: isCounteringTop && topMeta
      ? `서버 1위 [${topMeta.title}] 상성 저격 → 카운터 공격 보정 +5%`
      : `메타 점유율 ${(matched?.sharePercent ?? 4.5).toFixed(1)}% (보정 없음 · 쾌적한 메타 다양성)`,
  };
}

function getWeakTroopFor(troopType: TroopType): TroopType {
  switch (troopType) {
    case "CAVALRY":
      return "SPEAR";
    case "SPEAR":
      return "ARCHER";
    case "ARCHER":
      return "SHIELD";
    case "SHIELD":
      return "CAVALRY";
    default:
      return "CAVALRY";
  }
}

function getBestTroopForTrio(
  trio: readonly [GeneralEntity, GeneralEntity, GeneralEntity],
  preferred?: TroopType
): TroopType {
  const candidates: readonly TroopType[] = ["CAVALRY", "SPEAR", "ARCHER", "SHIELD", "SIEGE"];
  let best: TroopType = preferred ?? "CAVALRY";
  let bestScore = -1;
  for (const troop of candidates) {
    const sum = trio.reduce(
      (acc, g) => acc + getAptitudeMultiplier(g.aptitudes[troop] ?? "B"),
      0
    );
    const prefBonus = preferred && troop === preferred ? 0.14 : 0;
    const score = sum + prefBonus;
    if (score > bestScore) {
      bestScore = score;
      best = troop;
    }
  }
  return best;
}

function scoreGeneralForStyle(g: GeneralEntity, style: StrategistStyle): number {
  const rarityBonus = g.rarity * 18;
  if (style === "BLITZ") {
    return g.might * 1.25 + g.speed * 1.15 + g.skillPower * 30 + rarityBonus;
  }
  if (style === "ENDURANCE") {
    return g.leadership * 1.25 + g.intellect * 1.15 + g.skillRate * 40 + rarityBonus;
  }
  // SIEGE
  return g.might * 0.9 + g.intellect * 0.95 + g.leadership * 0.9 + g.skillPower * 35 + rarityBonus;
}

function describeWeakness(
  trio: readonly [GeneralEntity, GeneralEntity, GeneralEntity],
  troopType: TroopType
): {
  readonly weakTroop: TroopType;
  readonly weakStatusLabel: string;
  readonly recommendedCounterDeck: string;
} {
  const weakTroop = getWeakTroopFor(troopType);
  const avgMight = (trio[0].might + trio[1].might + trio[2].might) / 3;
  const avgInt = (trio[0].intellect + trio[1].intellect + trio[2].intellect) / 3;
  const roles = trio.map((g) => classifyGeneralRole(g).code);
  const hasHealer = roles.includes("TANK_HEALER");

  if (avgMight > avgInt + 15) {
    return {
      weakTroop,
      weakStatusLabel: "무장해제 · 혼란 (낮은 지력)",
      recommendedCounterDeck: `${TROOP_LABELS[weakTroop]} 제어덱 (관우·제갈량·초선)`,
    };
  }
  if (avgInt > avgMight + 12) {
    return {
      weakTroop,
      weakStatusLabel: "침묵 · 고속 기병 선공",
      recommendedCounterDeck: `${TROOP_LABELS[weakTroop]} 속공 정화덱 (조운·마초·유비)`,
    };
  }
  if (hasHealer) {
    return {
      weakTroop,
      weakStatusLabel: "출혈(치유 감소) · 파어 관통",
      recommendedCounterDeck: `${TROOP_LABELS[weakTroop]} 파어·출혈 돌파덱 (동탁·감녕·여포)`,
    };
  }
  return {
    weakTroop,
    weakStatusLabel: "기절 · 위협(피해 감소)",
    recommendedCounterDeck: `${TROOP_LABELS[weakTroop]} 균형 반격덱 (조조·사마의·장비)`,
  };
}

function buildRecommendation(params: {
  readonly kind: StrategistPlanKind;
  readonly badge: string;
  readonly title: string;
  readonly subtitle: string;
  readonly style: StrategistStyle;
  readonly preferredTroop?: TroopType;
  readonly formation: FormationType;
  readonly members: readonly [StrategistDeckMember, StrategistDeckMember, StrategistDeckMember];
  readonly rationale: string;
  readonly metaShares?: ReadonlyArray<MetaDeckShareEntry>;
}): StrategistRecommendation {
  const generals: readonly [GeneralEntity, GeneralEntity, GeneralEntity] = [
    params.members[0].general,
    params.members[1].general,
    params.members[2].general,
  ];
  const troopType = getBestTroopForTrio(generals, params.preferredTroop);
  const synergies = evaluateSquadSynergies(generals);
  const metaPenalty = evaluateMetaSharePenalty({
    generalCodes: generals.map((g) => g.code),
    troopType,
    metaShares: params.metaShares,
  });
  const weak = describeWeakness(generals, troopType);

  const avgStat =
    generals.reduce((acc, g) => acc + g.might + g.intellect + g.leadership + g.speed, 0) / 12;
  const avgApt =
    generals.reduce((acc, g) => acc + getAptitudeMultiplier(g.aptitudes[troopType] ?? "B"), 0) / 3;
  const synergyBonus =
    1 + synergies.reduce((acc, s) => acc + s.offenseBonus + s.defenseBonus, 0) * 0.5;
  const formSpec = FORMATION_SPECS[params.formation];
  const formPowerFactor =
    params.style === "SIEGE"
      ? (formSpec.offenseMult + formSpec.defenseMult + formSpec.siegeMult) / 3
      : (formSpec.offenseMult + formSpec.defenseMult) / 2;
  const estimatedPower = Math.round(
    1000 *
      (0.82 + avgStat / 260) *
      avgApt *
      synergyBonus *
      formPowerFactor *
      (1 + metaPenalty.counterAttackBonusRate - metaPenalty.extraDamageTakenRate * 0.5)
  );

  return {
    kind: params.kind,
    badge: params.badge,
    title: params.title,
    subtitle: params.subtitle,
    style: params.style,
    troopType,
    formation: params.formation,
    members: params.members,
    estimatedPower,
    synergyTitles: synergies.map((s) => s.title),
    weakTroop: weak.weakTroop,
    weakStatusLabel: weak.weakStatusLabel,
    recommendedCounterDeck: weak.recommendedCounterDeck,
    metaPenalty,
    rationale: params.rationale,
  };
}

/**
 * 명세서 7장: AI 군사 3안 추천 엔진 (① 정석 덱 · ② 개성 덱 · ③ 실험/카운터 덱)
 * - 보유 무장 기반으로 즉시 3안을 산출하며, 보유 무장이 3명 미만이면 시즌 풀에서 체험 슬롯으로 자동 보완
 */
export function recommendStrategistDecks(params: {
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly style: StrategistStyle;
  readonly metaShares?: ReadonlyArray<MetaDeckShareEntry>;
}): readonly [StrategistRecommendation, StrategistRecommendation, StrategistRecommendation] {
  const generalById = new Map(params.allGenerals.map((g) => [g.id, g]));
  const ownedMembers: StrategistDeckMember[] = [];
  const seenCodes = new Set<string>();

  for (const pg of params.myGenerals) {
    const g = generalById.get(pg.generalId);
    if (!g || seenCodes.has(g.code)) continue;
    seenCodes.add(g.code);
    ownedMembers.push({
      general: g,
      playerGeneralId: pg.id,
      level: Math.min(30, Math.max(1, pg.level)),
      roleLabel: classifyGeneralRole(g).shortLabel,
      isTrialFallback: false,
    });
  }

  // 보유 무장이 부족할 경우 시즌 풀에서 체험 보완
  const pool: StrategistDeckMember[] = [...ownedMembers];
  for (const g of params.allGenerals) {
    if (pool.length >= Math.max(6, ownedMembers.length)) break;
    if (seenCodes.has(g.code)) continue;
    seenCodes.add(g.code);
    pool.push({
      general: g,
      playerGeneralId: null,
      level: 20,
      roleLabel: classifyGeneralRole(g).shortLabel,
      isTrialFallback: true,
    });
  }

  // 최소 3인 보장 폴백
  while (pool.length < 3 && params.allGenerals[0]) {
    const g = params.allGenerals[pool.length % params.allGenerals.length]!;
    pool.push({
      general: g,
      playerGeneralId: null,
      level: 20,
      roleLabel: classifyGeneralRole(g).shortLabel,
      isTrialFallback: true,
    });
  }

  const styleSpec = STRATEGIST_STYLE_SPECS[params.style];
  const sortedByStyle = [...pool].sort(
    (a, b) => scoreGeneralForStyle(b.general, params.style) - scoreGeneralForStyle(a.general, params.style)
  );

  // ① 정석 덱 (META): 상위 후보 중 시너지·적성·취향 종합 전투력이 가장 높은 최강 정석 3인 조합 선정
  const topCandidates = sortedByStyle.slice(0, Math.min(7, sortedByStyle.length));
  let metaTrio: readonly [StrategistDeckMember, StrategistDeckMember, StrategistDeckMember] = [
    sortedByStyle[0]!,
    sortedByStyle[1]!,
    sortedByStyle[2]!,
  ];
  let bestMetaScore = -1;
  for (let i = 0; i < topCandidates.length; i++) {
    for (let j = i + 1; j < topCandidates.length; j++) {
      for (let k = j + 1; k < topCandidates.length; k++) {
        const cand: readonly [StrategistDeckMember, StrategistDeckMember, StrategistDeckMember] = [
          topCandidates[i]!,
          topCandidates[j]!,
          topCandidates[k]!,
        ];
        const gens: readonly [GeneralEntity, GeneralEntity, GeneralEntity] = [
          cand[0].general,
          cand[1].general,
          cand[2].general,
        ];
        const bestTroop = getBestTroopForTrio(gens);
        const syns = evaluateSquadSynergies(gens);
        const synMult = 1 + syns.reduce((acc, s) => acc + s.offenseBonus + s.defenseBonus, 0) * 0.5;
        const aptAvg =
          gens.reduce((acc, g) => acc + getAptitudeMultiplier(g.aptitudes[bestTroop] ?? "B"), 0) / 3;
        const styleAvg =
          gens.reduce((acc, g) => acc + scoreGeneralForStyle(g, params.style), 0) / 3;
        const score = styleAvg * aptAvg * synMult;
        if (score > bestMetaScore) {
          bestMetaScore = score;
          metaTrio = cand;
        }
      }
    }
  }

  // ② 개성 덱 (SIGNATURE): 동일 진영 2인 이상 또는 화공·제어 역할 시너지 극대화
  const byFaction = new Map<GeneralEntity["faction"], StrategistDeckMember[]>();
  for (const m of sortedByStyle) {
    const list = byFaction.get(m.general.faction) ?? [];
    list.push(m);
    byFaction.set(m.general.faction, list);
  }
  const richestFactionList =
    [...byFaction.values()].sort((a, b) => b.length - a.length)[0] ?? [];

  let sigList: StrategistDeckMember[];
  if (richestFactionList.length >= 3) {
    sigList = richestFactionList.slice(0, 3);
  } else {
    // 정석 덱과 겹치지 않는 역할(화공/제어/치유) 우선 조합
    const rotated = sortedByStyle.slice(1).concat(sortedByStyle.slice(0, 1));
    sigList = [
      rotated.find((m) => classifyGeneralRole(m.general).code === "FIRE_MAGE") ?? rotated[0]!,
      rotated.find((m) => classifyGeneralRole(m.general).code === "CONTROLLER") ?? rotated[1]!,
      rotated.find((m) => classifyGeneralRole(m.general).code === "TANK_HEALER") ?? rotated[2]!,
    ];
    // 중복 제거
    const unique: StrategistDeckMember[] = [];
    for (const candidate of [...sigList, ...sortedByStyle]) {
      if (unique.length >= 3) break;
      if (!unique.some((u) => u.general.code === candidate.general.code)) {
        unique.push(candidate);
      }
    }
    sigList = unique;
  }
  const sigTrio: readonly [StrategistDeckMember, StrategistDeckMember, StrategistDeckMember] = [
    sigList[0]!,
    sigList[1]!,
    sigList[2]!,
  ];

  // ③ 실험/카운터 덱 (COUNTER): 현재 서버 1위 인기 덱의 취약 병종(예: SPEAR) 적성이 가장 높은 3인
  const shares = params.metaShares ?? SERVER_META_DECK_SHARES;
  const topMeta = [...shares].sort((a, b) => b.sharePercent - a.sharePercent)[0];
  const counterTroop: TroopType = topMeta?.weakTroop ?? "SPEAR";
  const sortedForCounter = [...pool].sort((a, b) => {
    const aApt = getAptitudeMultiplier(a.general.aptitudes[counterTroop] ?? "B");
    const bApt = getAptitudeMultiplier(b.general.aptitudes[counterTroop] ?? "B");
    const aCtrl = classifyGeneralRole(a.general).code === "CONTROLLER" ? 0.15 : 0;
    const bCtrl = classifyGeneralRole(b.general).code === "CONTROLLER" ? 0.15 : 0;
    const diff = bApt + bCtrl - (aApt + aCtrl);
    if (Math.abs(diff) > 0.01) return diff;
    return b.general.speed + b.general.intellect - (a.general.speed + a.general.intellect);
  });
  const counterTrio: readonly [StrategistDeckMember, StrategistDeckMember, StrategistDeckMember] = [
    sortedForCounter[0]!,
    sortedForCounter[1]!,
    sortedForCounter[2]!,
  ];

  const metaRec = buildRecommendation({
    kind: "META",
    badge: "① 정석 덱",
    title: `${styleSpec.label} 주력 정석 편성`,
    subtitle: `${metaTrio.map((m) => m.general.name).join(" · ")}`,
    style: params.style,
    formation: styleSpec.defaultFormation,
    members: metaTrio,
    rationale: `보유 무장 중 [${styleSpec.label}] 핵심 능력치와 병종 적성이 가장 안정적인 3인 조합입니다.`,
    metaShares: shares,
  });

  const sigRec = buildRecommendation({
    kind: "SIGNATURE",
    badge: "② 개성 덱",
    title: "진영·역할 시너지 특화 편성",
    subtitle: `${sigTrio.map((m) => m.general.name).join(" · ")}`,
    style: params.style,
    formation: params.style === "BLITZ" ? "CRANE_WING" : "BALANCED",
    members: sigTrio,
    rationale:
      "동일 진영 버프 또는 화공·제어·치유 삼각 역할 분담으로 0티어 복붙 없이 변수를 창출합니다.",
    metaShares: shares,
  });

  const counterMult = getTroopCounterMultiplier(counterTroop, topMeta?.troopType ?? "CAVALRY");
  const counterRec = buildRecommendation({
    kind: "COUNTER",
    badge: "③ 실험·카운터 덱",
    title: `${TROOP_LABELS[counterTroop]} 메타 저격 카운터`,
    subtitle: `${counterTrio.map((m) => m.general.name).join(" · ")}`,
    style: params.style,
    preferredTroop: counterTroop,
    formation: counterTroop === "SPEAR" ? "SQUARE_SHIELD" : "CRANE_WING",
    members: counterTrio,
    rationale: topMeta
      ? `서버 점유율 1위 [${topMeta.title}(${topMeta.sharePercent.toFixed(1)}%)]를 ${TROOP_LABELS[counterTroop]} 상성(×${counterMult.toFixed(2)}) + 카운터 보너스(+5%)로 저격합니다.`
      : "주류 인기 조합의 상성 약점을 정조준하는 실험 카운터 덱입니다.",
    metaShares: shares,
  });

  return [metaRec, sigRec, counterRec];
}
