/**
 * MOD-06: PosMul SLG 외형(치장) 단일 출처 카탈로그 & 장착 정책
 * - 핵심 원칙: 기본(Default)을 먼저 완성도 높게 통일하고, 그 위에 순수 치장(P2W 0%)을 얹는다.
 * - 모든 항목 combatBonusPct = 0 (전투력 영향 0%).
 */

export type CosmeticCategoryId =
  | "CASTLE_SKIN"
  | "MARCH_FLAG"
  | "MARCH_LINE"
  | "KILL_STREAK";

export type CastleSkinId =
  | "castle-default"
  | "castle-golden-keep"
  | "castle-fortress-bastion"
  | "castle-imperial-luoyang";

export type MarchFlagSkinId =
  | "flag-default"
  | "flag-rainbow-sky"
  | "flag-golden-chaos";

export type MarchLineSkinId =
  | "line-default"
  | "line-golden-dragon"
  | "line-crimson-flame";

export type KillStreakCosmeticId =
  | "streak-default"
  | "streak-golden-blade"
  | "streak-azure-dragon"
  | "streak-fierce-tiger";

export interface CastleSkinSpec {
  readonly id: CastleSkinId;
  readonly category: "CASTLE_SKIN";
  readonly name: string;
  readonly desc: string;
  readonly acquireLabel: string;
  readonly isDefault: boolean;
  readonly assetUrl: string;
  readonly eliteAssetUrl?: string;
  readonly accentHex: string;
  readonly combatBonusPct: 0;
}

export interface MarchFlagSkinSpec {
  readonly id: MarchFlagSkinId;
  readonly category: "MARCH_FLAG";
  readonly name: string;
  readonly desc: string;
  readonly acquireLabel: string;
  readonly isDefault: boolean;
  readonly poleColor: string;
  readonly clothPrimary: string;
  readonly clothSecondary: string;
  readonly trimColor: string;
  readonly emblemText: string;
  readonly combatBonusPct: 0;
}

export interface MarchLineSkinSpec {
  readonly id: MarchLineSkinId;
  readonly category: "MARCH_LINE";
  readonly name: string;
  readonly desc: string;
  readonly acquireLabel: string;
  readonly isDefault: boolean;
  readonly strokeHex: string;
  readonly glowHex: string;
  readonly chevronHex: string;
  readonly chevronSpacingPx: number;
  readonly lineWidthScale: number;
  readonly combatBonusPct: 0;
}

export interface KillStreakCosmeticSpec {
  readonly id: KillStreakCosmeticId;
  readonly category: "KILL_STREAK";
  readonly name: string;
  readonly desc: string;
  readonly acquireLabel: string;
  readonly isDefault: boolean;
  readonly primaryHex: string;
  readonly secondaryHex: string;
  readonly glowHex: string;
  readonly badgeTitle: string;
  readonly calloutQuote: string;
  readonly combatBonusPct: 0;
}

export type AnyCosmeticSpec =
  | CastleSkinSpec
  | MarchFlagSkinSpec
  | MarchLineSkinSpec
  | KillStreakCosmeticSpec;

export const CASTLE_SKIN_CATALOG: ReadonlyArray<CastleSkinSpec> = [
  {
    id: "castle-default",
    category: "CASTLE_SKIN",
    name: "기본",
    desc: "주성 기본 외형. 균형 잡힌 중원 성곽이며, 군주전 Lv.6 이상 달성 시 정예 성루로 자동 승급됩니다.",
    acquireLabel: "기본 보유 · 영구",
    isDefault: true,
    assetUrl: "/assets/hybrid-25d/main-castle.png",
    eliteAssetUrl: "/assets/hybrid-25d/main-castle-lv3.png",
    accentHex: "#D4AF37",
    combatBonusPct: 0,
  },
  {
    id: "castle-golden-keep",
    category: "CASTLE_SKIN",
    name: "금빛 누각",
    desc: "청동 기와와 웅장한 중앙 누각이 어우러진 상급 주성 외형입니다. 군주전 레벨과 무관하게 상시 적용됩니다.",
    acquireLabel: "시즌 개척 업적 · 영구",
    isDefault: false,
    assetUrl: "/assets/hybrid-25d/main-castle-lv3.png",
    accentHex: "#F59E0B",
    combatBonusPct: 0,
  },
  {
    id: "castle-fortress-bastion",
    category: "CASTLE_SKIN",
    name: "철벽 요새",
    desc: "견고한 외성과 망루로 무장한 중원 관문 요새 양식입니다. 수성과 반격의 기세를 드러냅니다.",
    acquireLabel: "기부 공성전 보상 · 영구",
    isDefault: false,
    assetUrl: "/assets/cities/city-buff-fortress.png",
    accentHex: "#38BDF8",
    combatBonusPct: 0,
  },
  {
    id: "castle-imperial-luoyang",
    category: "CASTLE_SKIN",
    name: "낙양 황성",
    desc: "천하의 중심 낙양 궁궐을 본뜬 황실 주성 외형입니다. 웅장한 황금 지붕과 이중 성벽이 돋보입니다.",
    acquireLabel: "3일천하 패권 보상 · 영구",
    isDefault: false,
    assetUrl: "/assets/cities/city-luoyang-imperial.png",
    accentHex: "#FACC15",
    combatBonusPct: 0,
  },
];

export const MARCH_FLAG_CATALOG: ReadonlyArray<MarchFlagSkinSpec> = [
  {
    id: "flag-default",
    category: "MARCH_FLAG",
    name: "기본",
    desc: "행군 깃발 기본 외형. 부대가 향하는 목표 지점에 깔끔한 적색 군기를 꽂아 목적지를 명확히 표시합니다.",
    acquireLabel: "기본 보유 · 영구",
    isDefault: true,
    poleColor: "#E5D3B3",
    clothPrimary: "#DC2626",
    clothSecondary: "#991B1B",
    trimColor: "#FDE68A",
    emblemText: "進",
    combatBonusPct: 0,
  },
  {
    id: "flag-rainbow-sky",
    category: "MARCH_FLAG",
    name: "무지개 하늘",
    desc: "맑은 청옥빛 비단에 황금 테두리를 두른 선봉 군기입니다. 원정과 기동전에 어울리는 산뜻한 시인성을 제공합니다.",
    acquireLabel: "시즌 기물 보상 · 영구",
    isDefault: false,
    poleColor: "#F3E8C8",
    clothPrimary: "#0284C7",
    clothSecondary: "#14B8A6",
    trimColor: "#FEF08A",
    emblemText: "天",
    combatBonusPct: 0,
  },
  {
    id: "flag-golden-chaos",
    category: "MARCH_FLAG",
    name: "금빛 난세",
    desc: "난세를 평정하는 황금 군기입니다. 검붉은 바탕 위로 황금 문양이 빛나 전장에서 존재감을 드러냅니다.",
    acquireLabel: "시즌 기물 보상 · 영구",
    isDefault: false,
    poleColor: "#FACC15",
    clothPrimary: "#D97706",
    clothSecondary: "#7C2D12",
    trimColor: "#FEF9C3",
    emblemText: "覇",
    combatBonusPct: 0,
  },
];

export const MARCH_LINE_CATALOG: ReadonlyArray<MarchLineSkinSpec> = [
  {
    id: "line-default",
    category: "MARCH_LINE",
    name: "기본 행군선",
    desc: "기본 화살표 행군선. 부대 앞에서 목표 타일까지 등간격 방향 화살표로 깔끔하게 경로를 안내합니다.",
    acquireLabel: "기본 보유 · 영구",
    isDefault: true,
    strokeHex: "#38BDF8",
    glowHex: "#E0F2FE",
    chevronHex: "#BAE6FD",
    chevronSpacingPx: 22,
    lineWidthScale: 1.0,
    combatBonusPct: 0,
  },
  {
    id: "line-golden-dragon",
    category: "MARCH_LINE",
    name: "금빛 진격선",
    desc: "황금빛 광택이 흐르는 정예 행군선입니다. 원거리 진격과 핵심성 공성 시 경로가 또렷하게 빛납니다.",
    acquireLabel: "시즌 패권 보상 · 영구",
    isDefault: false,
    strokeHex: "#F59E0B",
    glowHex: "#FEF3C7",
    chevronHex: "#FDE047",
    chevronSpacingPx: 20,
    lineWidthScale: 1.12,
    combatBonusPct: 0,
  },
  {
    id: "line-crimson-flame",
    category: "MARCH_LINE",
    name: "홍련 화염선",
    desc: "불꽃 잔광이 타오르는 돌격 행군선입니다. 선봉 기병과 속전속결 돌파에 강렬한 인상을 남깁니다.",
    acquireLabel: "연참 업적 보상 · 영구",
    isDefault: false,
    strokeHex: "#F97316",
    glowHex: "#FFEDD5",
    chevronHex: "#FCA5A5",
    chevronSpacingPx: 19,
    lineWidthScale: 1.15,
    combatBonusPct: 0,
  },
];

export const KILL_STREAK_COSMETIC_CATALOG: ReadonlyArray<KillStreakCosmeticSpec> = [
  {
    id: "streak-default",
    category: "KILL_STREAK",
    name: "기본",
    desc: "연참 기본 외형. 연승 달성 시 부대 상단에 선명한 비취빛 천하무쌍 배너가 표시됩니다.",
    acquireLabel: "기본 보유 · 영구",
    isDefault: true,
    primaryHex: "#34D399",
    secondaryHex: "#065F46",
    glowHex: "#A7F3D0",
    badgeTitle: "천하무쌍",
    calloutQuote: "기세를 몰아 전선을 돌파하라!",
    combatBonusPct: 0,
  },
  {
    id: "streak-golden-blade",
    category: "KILL_STREAK",
    name: "금빛 병기",
    desc: "전광석화와 황금빛 창격이 울려 퍼지며 전장을 뒤흔듭니다. 연참 배너를 금빛 병기로 변경합니다.",
    acquireLabel: "기물 추첨 · 영구",
    isDefault: false,
    primaryHex: "#FACC15",
    secondaryHex: "#92400E",
    glowHex: "#FEF08A",
    badgeTitle: "천하무쌍",
    calloutQuote: "황금 창끝 앞에 막을 자 없다!",
    combatBonusPct: 0,
  },
  {
    id: "streak-azure-dragon",
    category: "KILL_STREAK",
    name: "청룡의 포효",
    desc: "구름을 가르고 푸른 용이 포효하는 연참 연출입니다. 푸른 섬광과 함께 전장의 이목을 집중시킵니다.",
    acquireLabel: "기물 추첨 · 영구",
    isDefault: false,
    primaryHex: "#38BDF8",
    secondaryHex: "#0C4A6E",
    glowHex: "#BAE6FD",
    badgeTitle: "천하무쌍",
    calloutQuote: "청룡이 깨어나니 천하가 떨도다!",
    combatBonusPct: 0,
  },
  {
    id: "streak-fierce-tiger",
    category: "KILL_STREAK",
    name: "용맹한 자태",
    desc: "불타는 맹호의 기세로 연승을 이어갑니다. 강렬한 붉은 불꽃 배너로 연참 외형을 변경합니다.",
    acquireLabel: "전성강림 이벤트 · 영구",
    isDefault: false,
    primaryHex: "#F97316",
    secondaryHex: "#7F1D1D",
    glowHex: "#FDBA74",
    badgeTitle: "용맹한 자태",
    calloutQuote: "한 번의 돌격으로 판세를 뒤집는다!",
    combatBonusPct: 0,
  },
];

export interface SquadCosmeticSlotOverride {
  readonly marchLineId?: MarchLineSkinId;
  readonly killStreakId?: KillStreakCosmeticId;
}

export interface PlayerCosmeticsLoadout {
  readonly castleSkinId: CastleSkinId;
  readonly marchFlagId: MarchFlagSkinId;
  readonly defaultMarchLineId: MarchLineSkinId;
  readonly defaultKillStreakId: KillStreakCosmeticId;
  readonly bySquadSlot: Readonly<Record<number, SquadCosmeticSlotOverride>>;
  readonly unlockedIds: ReadonlyArray<string>;
}

export const COSMETICS_STORAGE_KEY = "posmul_slg_cosmetics_v2";
export const COSMETICS_CHANGE_EVENT = "posmul-slg-cosmetics-changed";

export function getAllDefaultUnlockedCosmeticIds(): ReadonlyArray<string> {
  // 1차 오픈: 기본 4종 + 에셋 기반 치장 프리뷰/장착을 모두 무료 해금 상태로 제공 (P2W 0%)
  return [
    ...CASTLE_SKIN_CATALOG.map((c) => c.id),
    ...MARCH_FLAG_CATALOG.map((c) => c.id),
    ...MARCH_LINE_CATALOG.map((c) => c.id),
    ...KILL_STREAK_COSMETIC_CATALOG.map((c) => c.id),
  ];
}

export function createDefaultCosmeticsLoadout(): PlayerCosmeticsLoadout {
  return {
    castleSkinId: "castle-default",
    marchFlagId: "flag-default",
    defaultMarchLineId: "line-default",
    defaultKillStreakId: "streak-default",
    bySquadSlot: {},
    unlockedIds: getAllDefaultUnlockedCosmeticIds(),
  };
}

export function sanitizeCosmeticsLoadout(
  raw: Partial<PlayerCosmeticsLoadout> | null | undefined
): PlayerCosmeticsLoadout {
  const base = createDefaultCosmeticsLoadout();
  if (!raw) return base;
  const unlockedSet = new Set<string>(
    Array.isArray(raw.unlockedIds) && raw.unlockedIds.length > 0
      ? [...base.unlockedIds, ...raw.unlockedIds]
      : base.unlockedIds
  );

  const validCastle = CASTLE_SKIN_CATALOG.some((c) => c.id === raw.castleSkinId && unlockedSet.has(c.id))
    ? (raw.castleSkinId as CastleSkinId)
    : base.castleSkinId;
  const validFlag = MARCH_FLAG_CATALOG.some((c) => c.id === raw.marchFlagId && unlockedSet.has(c.id))
    ? (raw.marchFlagId as MarchFlagSkinId)
    : base.marchFlagId;
  const validLine = MARCH_LINE_CATALOG.some((c) => c.id === raw.defaultMarchLineId && unlockedSet.has(c.id))
    ? (raw.defaultMarchLineId as MarchLineSkinId)
    : base.defaultMarchLineId;
  const validStreak = KILL_STREAK_COSMETIC_CATALOG.some(
    (c) => c.id === raw.defaultKillStreakId && unlockedSet.has(c.id)
  )
    ? (raw.defaultKillStreakId as KillStreakCosmeticId)
    : base.defaultKillStreakId;

  const cleanBySlot: Record<number, SquadCosmeticSlotOverride> = {};
  if (raw.bySquadSlot && typeof raw.bySquadSlot === "object") {
    for (const [k, v] of Object.entries(raw.bySquadSlot)) {
      const slot = Number(k);
      if (!Number.isInteger(slot) || slot < 1 || slot > 5 || !v) continue;
      const lineId =
        v.marchLineId && MARCH_LINE_CATALOG.some((c) => c.id === v.marchLineId && unlockedSet.has(c.id))
          ? v.marchLineId
          : undefined;
      const streakId =
        v.killStreakId &&
        KILL_STREAK_COSMETIC_CATALOG.some((c) => c.id === v.killStreakId && unlockedSet.has(c.id))
          ? v.killStreakId
          : undefined;
      if (lineId || streakId) {
        cleanBySlot[slot] = { ...(lineId ? { marchLineId: lineId } : {}), ...(streakId ? { killStreakId: streakId } : {}) };
      }
    }
  }

  return {
    castleSkinId: validCastle,
    marchFlagId: validFlag,
    defaultMarchLineId: validLine,
    defaultKillStreakId: validStreak,
    bySquadSlot: cleanBySlot,
    unlockedIds: Array.from(unlockedSet),
  };
}

export function resolveCastleSkinAssetUrl(castleSkinId: CastleSkinId | undefined, hallLevel = 1): string {
  const spec = CASTLE_SKIN_CATALOG.find((c) => c.id === castleSkinId) ?? CASTLE_SKIN_CATALOG[0]!;
  if (spec.isDefault && hallLevel >= 6 && spec.eliteAssetUrl) {
    return spec.eliteAssetUrl;
  }
  return spec.assetUrl;
}

export function resolveMarchFlagSpec(marchFlagId?: MarchFlagSkinId): MarchFlagSkinSpec {
  return MARCH_FLAG_CATALOG.find((c) => c.id === marchFlagId) ?? MARCH_FLAG_CATALOG[0]!;
}

export function resolveMarchLineSpecForSlot(
  loadout: PlayerCosmeticsLoadout | null | undefined,
  slotIndex?: number
): MarchLineSkinSpec {
  const safe = loadout ?? createDefaultCosmeticsLoadout();
  const slotId = slotIndex ? safe.bySquadSlot[slotIndex]?.marchLineId : undefined;
  const targetId = slotId ?? safe.defaultMarchLineId;
  return MARCH_LINE_CATALOG.find((c) => c.id === targetId) ?? MARCH_LINE_CATALOG[0]!;
}

export function resolveKillStreakSpecForSlot(
  loadout: PlayerCosmeticsLoadout | null | undefined,
  slotIndex?: number
): KillStreakCosmeticSpec {
  const safe = loadout ?? createDefaultCosmeticsLoadout();
  const slotId = slotIndex ? safe.bySquadSlot[slotIndex]?.killStreakId : undefined;
  const targetId = slotId ?? safe.defaultKillStreakId;
  return KILL_STREAK_COSMETIC_CATALOG.find((c) => c.id === targetId) ?? KILL_STREAK_COSMETIC_CATALOG[0]!;
}

export function equipMarchLineForAllSquads(
  loadout: PlayerCosmeticsLoadout,
  marchLineId: MarchLineSkinId
): PlayerCosmeticsLoadout {
  const nextSlots: Record<number, SquadCosmeticSlotOverride> = { ...loadout.bySquadSlot };
  for (let slot = 1; slot <= 5; slot++) {
    nextSlots[slot] = { ...nextSlots[slot], marchLineId };
  }
  return sanitizeCosmeticsLoadout({
    ...loadout,
    defaultMarchLineId: marchLineId,
    bySquadSlot: nextSlots,
  });
}

export function equipKillStreakForAllSquads(
  loadout: PlayerCosmeticsLoadout,
  killStreakId: KillStreakCosmeticId
): PlayerCosmeticsLoadout {
  const nextSlots: Record<number, SquadCosmeticSlotOverride> = { ...loadout.bySquadSlot };
  for (let slot = 1; slot <= 5; slot++) {
    nextSlots[slot] = { ...nextSlots[slot], killStreakId };
  }
  return sanitizeCosmeticsLoadout({
    ...loadout,
    defaultKillStreakId: killStreakId,
    bySquadSlot: nextSlots,
  });
}

export function loadCosmeticsLoadoutFromStorage(): PlayerCosmeticsLoadout {
  if (typeof window === "undefined") return createDefaultCosmeticsLoadout();
  try {
    const raw = window.localStorage.getItem(COSMETICS_STORAGE_KEY);
    if (!raw) return createDefaultCosmeticsLoadout();
    return sanitizeCosmeticsLoadout(JSON.parse(raw) as Partial<PlayerCosmeticsLoadout>);
  } catch {
    return createDefaultCosmeticsLoadout();
  }
}

export function saveCosmeticsLoadoutToStorage(loadout: PlayerCosmeticsLoadout): PlayerCosmeticsLoadout {
  const clean = sanitizeCosmeticsLoadout(loadout);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(COSMETICS_STORAGE_KEY, JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(COSMETICS_CHANGE_EVENT, { detail: clean }));
    } catch {
      // 스토리지 제한 무시
    }
  }
  return clean;
}
