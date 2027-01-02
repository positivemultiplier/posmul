/**
 * MOD-37: 《삼국지: 천하결전》 「한실의 융성」 연의 전법 실서버 DB 영속화 정책 (SSOT)
 * - 6종 연의 전법 중 최대 4종 선택 장착
 * - 특성 포인트(기본 8pt + 연의 사건·전공 해금 최대 12pt)를 장착 전법(Lv.1~3)에 자유 분배·무료 초기화
 * - buildings_json.romance_tactics 영속화 및 실서버 전투 보너스(공격·방어·공성·부상병 회수) 직결
 */

export type RomanceTacticId =
  | "FIRE_CHAIN_STRATAGEM"
  | "IRON_PHALANX_VOW"
  | "SWIFT_CAVALRY_CHARGE"
  | "SIEGE_BREAKER_ENGINE"
  | "BENEVOLENT_RESCUE"
  | "AMBUSH_COUNTER_TRAP";

export interface RomanceTacticLevelEffect {
  readonly offenseBonusPct: number;
  readonly defenseBonusPct: number;
  readonly siegeDamageBonusPct: number;
  readonly woundedRecoveryBonusPct: number;
}

export interface RomanceTacticSpec {
  readonly id: RomanceTacticId;
  readonly name: string;
  readonly category: "책략" | "방어" | "속공" | "공성" | "구휼" | "제어";
  readonly badgeColor: string;
  readonly flavor: string;
  readonly levels: readonly [
    RomanceTacticLevelEffect,
    RomanceTacticLevelEffect,
    RomanceTacticLevelEffect,
  ];
}

export const MAX_EQUIPPED_ROMANCE_TACTICS = 4;
export const MAX_ROMANCE_TRAIT_LEVEL = 3;
export const BASE_ROMANCE_TRAIT_POINTS = 8;
export const MAX_ROMANCE_TRAIT_POINTS = 12;

export const ROMANCE_TACTICS_CATALOG: ReadonlyArray<RomanceTacticSpec> = [
  {
    id: "FIRE_CHAIN_STRATAGEM",
    name: "화공 연환",
    category: "책략",
    badgeColor: "text-orange-300 border-orange-500/40 bg-orange-950/40",
    flavor: "화계 연쇄로 적진에 지속 피해를 가해 부대 화력을 끌어올립니다.",
    levels: [
      { offenseBonusPct: 3, defenseBonusPct: 0, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 6, defenseBonusPct: 0, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 10, defenseBonusPct: 0, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
    ],
  },
  {
    id: "IRON_PHALANX_VOW",
    name: "철벽 방진",
    category: "방어",
    badgeColor: "text-sky-300 border-sky-500/40 bg-sky-950/40",
    flavor: "전열 방패진을 견고히 다져 피격 피해를 크게 경감합니다.",
    levels: [
      { offenseBonusPct: 0, defenseBonusPct: 3, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 0, defenseBonusPct: 6, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 0, defenseBonusPct: 10, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
    ],
  },
  {
    id: "SWIFT_CAVALRY_CHARGE",
    name: "질풍 돌격",
    category: "속공",
    badgeColor: "text-amber-300 border-amber-500/40 bg-amber-950/40",
    flavor: "초반 3턴 속공 기세로 선제 타격 화력을 극대화합니다.",
    levels: [
      { offenseBonusPct: 2.5, defenseBonusPct: 0, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 5, defenseBonusPct: 0, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 8, defenseBonusPct: 0, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
    ],
  },
  {
    id: "SIEGE_BREAKER_ENGINE",
    name: "파성 공성술",
    category: "공성",
    badgeColor: "text-rose-300 border-rose-500/40 bg-rose-950/40",
    flavor: "성문·성벽 철거 효율을 대폭 높여 공성 타임어택을 주도합니다.",
    levels: [
      { offenseBonusPct: 0, defenseBonusPct: 0, siegeDamageBonusPct: 8, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 0, defenseBonusPct: 0, siegeDamageBonusPct: 16, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 0, defenseBonusPct: 0, siegeDamageBonusPct: 25, woundedRecoveryBonusPct: 0 },
    ],
  },
  {
    id: "BENEVOLENT_RESCUE",
    name: "인덕 구휼",
    category: "구휼",
    badgeColor: "text-emerald-300 border-emerald-500/40 bg-emerald-950/40",
    flavor: "전투 후 부상병 회수와 지속 방어력을 높여 병력 손실을 줄입니다.",
    levels: [
      { offenseBonusPct: 0, defenseBonusPct: 2, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 4 },
      { offenseBonusPct: 0, defenseBonusPct: 4, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 8 },
      { offenseBonusPct: 0, defenseBonusPct: 6, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 12 },
    ],
  },
  {
    id: "AMBUSH_COUNTER_TRAP",
    name: "매복 역습",
    category: "제어",
    badgeColor: "text-violet-300 border-violet-500/40 bg-violet-950/40",
    flavor: "적의 공세를 교란해 공방 균형과 반격 효율을 동시에 끌어올립니다.",
    levels: [
      { offenseBonusPct: 2, defenseBonusPct: 2, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 4, defenseBonusPct: 4, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
      { offenseBonusPct: 6, defenseBonusPct: 6, siegeDamageBonusPct: 0, woundedRecoveryBonusPct: 0 },
    ],
  },
];

export interface RomanceTacticsServerState {
  /** 최대 4종 장착 목록 */
  readonly equippedIds: ReadonlyArray<RomanceTacticId>;
  /** 장착된 전법별 특성 레벨 (1~3) */
  readonly levelsById: Readonly<Partial<Record<RomanceTacticId, number>>>;
  readonly updatedAtMs: number;
}

export interface RomanceTacticsCombatBonus {
  readonly offenseBonusPct: number;
  readonly defenseBonusPct: number;
  readonly siegeDamageBonusPct: number;
  readonly woundedRecoveryBonusPct: number;
  readonly activeCount: number;
  readonly spentPoints: number;
  readonly summaryBadges: ReadonlyArray<string>;
}

const VALID_IDS = new Set<string>(ROMANCE_TACTICS_CATALOG.map((t) => t.id));

export function createDefaultRomanceTacticsState(nowMs = 0): RomanceTacticsServerState {
  return {
    equippedIds: [],
    levelsById: {},
    updatedAtMs: nowMs,
  };
}

export function computeAvailableRomanceTraitPoints(params: {
  readonly clearedRomanceEventsCount: number;
  readonly meritPoints: number;
}): number {
  const fromEvents = Math.max(0, Math.floor(params.clearedRomanceEventsCount));
  const fromMerit = Math.max(0, Math.floor(Math.max(0, params.meritPoints) / 500));
  return Math.min(MAX_ROMANCE_TRAIT_POINTS, BASE_ROMANCE_TRAIT_POINTS + fromEvents + fromMerit);
}

export function computeSpentRomanceTraitPoints(state: RomanceTacticsServerState): number {
  return state.equippedIds.reduce((sum, id) => {
    const lv = state.levelsById[id] ?? 1;
    return sum + Math.max(1, Math.min(MAX_ROMANCE_TRAIT_LEVEL, Math.floor(lv)));
  }, 0);
}

export function hydrateRomanceTacticsState(raw: unknown): RomanceTacticsServerState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createDefaultRomanceTacticsState();
  }
  const rec = raw as Record<string, unknown>;
  const rawEquipped = Array.isArray(rec.equippedIds) ? rec.equippedIds : [];
  const equippedIds: RomanceTacticId[] = [];
  for (const item of rawEquipped) {
    if (typeof item === "string" && VALID_IDS.has(item)) {
      const typed = item as RomanceTacticId;
      if (!equippedIds.includes(typed) && equippedIds.length < MAX_EQUIPPED_ROMANCE_TACTICS) {
        equippedIds.push(typed);
      }
    }
  }

  const rawLevels =
    rec.levelsById && typeof rec.levelsById === "object" && !Array.isArray(rec.levelsById)
      ? (rec.levelsById as Record<string, unknown>)
      : {};
  const levelsById: Partial<Record<RomanceTacticId, number>> = {};
  for (const id of equippedIds) {
    const v = rawLevels[id];
    const parsed = typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : 1;
    levelsById[id] = Math.max(1, Math.min(MAX_ROMANCE_TRAIT_LEVEL, parsed));
  }

  return {
    equippedIds,
    levelsById,
    updatedAtMs: typeof rec.updatedAtMs === "number" && Number.isFinite(rec.updatedAtMs) ? rec.updatedAtMs : 0,
  };
}

export function evaluateToggleRomanceTactic(params: {
  readonly state: RomanceTacticsServerState;
  readonly tacticId: RomanceTacticId;
  readonly maxTraitPoints: number;
  readonly nowMs: number;
}):
  | { readonly ok: true; readonly nextState: RomanceTacticsServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const { state, tacticId, maxTraitPoints, nowMs } = params;
  const spec = ROMANCE_TACTICS_CATALOG.find((t) => t.id === tacticId);
  if (!spec) return { ok: false, reason: "존재하지 않는 연의 전법입니다." };

  const isEquipped = state.equippedIds.includes(tacticId);
  if (isEquipped) {
    const nextEquipped = state.equippedIds.filter((id) => id !== tacticId);
    const nextLevels: Partial<Record<RomanceTacticId, number>> = { ...state.levelsById };
    delete nextLevels[tacticId];
    return {
      ok: true,
      nextState: {
        equippedIds: nextEquipped,
        levelsById: nextLevels,
        updatedAtMs: nowMs,
      },
      note: `연의 전법 [${spec.name}] 장착 해제 (특성 포인트 반환 완료)`,
    };
  }

  if (state.equippedIds.length >= MAX_EQUIPPED_ROMANCE_TACTICS) {
    return {
      ok: false,
      reason: `연의 전법은 최대 ${MAX_EQUIPPED_ROMANCE_TACTICS}종까지만 동시에 장착할 수 있습니다.`,
    };
  }

  const spent = computeSpentRomanceTraitPoints(state);
  if (spent + 1 > maxTraitPoints) {
    return {
      ok: false,
      reason: `특성 포인트가 부족합니다 (사용 ${spent}/${maxTraitPoints}pt). 다른 전법 레벨을 낮추거나 초기화해 주세요.`,
    };
  }

  return {
    ok: true,
    nextState: {
      equippedIds: [...state.equippedIds, tacticId],
      levelsById: { ...state.levelsById, [tacticId]: 1 },
      updatedAtMs: nowMs,
    },
    note: `연의 전법 [${spec.name}] Lv.1 장착 완료`,
  };
}

export function evaluateAdjustRomanceTacticLevel(params: {
  readonly state: RomanceTacticsServerState;
  readonly tacticId: RomanceTacticId;
  readonly delta: 1 | -1;
  readonly maxTraitPoints: number;
  readonly nowMs: number;
}):
  | { readonly ok: true; readonly nextState: RomanceTacticsServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const { state, tacticId, delta, maxTraitPoints, nowMs } = params;
  const spec = ROMANCE_TACTICS_CATALOG.find((t) => t.id === tacticId);
  if (!spec) return { ok: false, reason: "존재하지 않는 연의 전법입니다." };
  if (!state.equippedIds.includes(tacticId)) {
    return { ok: false, reason: "장착된 연의 전법만 특성 레벨을 조정할 수 있습니다." };
  }

  const curLv = state.levelsById[tacticId] ?? 1;
  const nextLv = curLv + delta;
  if (nextLv < 1 || nextLv > MAX_ROMANCE_TRAIT_LEVEL) {
    return {
      ok: false,
      reason:
        delta > 0
          ? `이미 최대 특성 레벨(Lv.${MAX_ROMANCE_TRAIT_LEVEL})입니다.`
          : "최소 Lv.1 이하로 낮출 수 없습니다. 해제 버튼을 사용해 주세요.",
    };
  }

  const spent = computeSpentRomanceTraitPoints(state);
  if (delta > 0 && spent + 1 > maxTraitPoints) {
    return {
      ok: false,
      reason: `특성 포인트가 부족합니다 (사용 ${spent}/${maxTraitPoints}pt).`,
    };
  }

  return {
    ok: true,
    nextState: {
      equippedIds: state.equippedIds,
      levelsById: { ...state.levelsById, [tacticId]: nextLv },
      updatedAtMs: nowMs,
    },
    note: `연의 전법 [${spec.name}] Lv.${nextLv} ${delta > 0 ? "강화" : "회수"} 완료`,
  };
}

export function evaluateResetRomanceTactics(nowMs: number): {
  readonly ok: true;
  readonly nextState: RomanceTacticsServerState;
  readonly note: string;
} {
  return {
    ok: true,
    nextState: createDefaultRomanceTacticsState(nowMs),
    note: "연의 전법 장착 및 특성 포인트를 무료 초기화했습니다.",
  };
}

export function evaluateRomanceTacticsCombatBonus(
  state: RomanceTacticsServerState
): RomanceTacticsCombatBonus {
  let offenseBonusPct = 0;
  let defenseBonusPct = 0;
  let siegeDamageBonusPct = 0;
  let woundedRecoveryBonusPct = 0;

  for (const id of state.equippedIds) {
    const spec = ROMANCE_TACTICS_CATALOG.find((t) => t.id === id);
    if (!spec) continue;
    const lv = Math.max(1, Math.min(MAX_ROMANCE_TRAIT_LEVEL, Math.floor(state.levelsById[id] ?? 1)));
    const eff = spec.levels[lv - 1];
    offenseBonusPct += eff.offenseBonusPct;
    defenseBonusPct += eff.defenseBonusPct;
    siegeDamageBonusPct += eff.siegeDamageBonusPct;
    woundedRecoveryBonusPct += eff.woundedRecoveryBonusPct;
  }

  const badges: string[] = [];
  if (state.equippedIds.length > 0) {
    badges.push(`연의전법 ${state.equippedIds.length}종`);
    if (siegeDamageBonusPct > 0) badges.push(`파성 공성 +${siegeDamageBonusPct}%`);
  }

  return {
    offenseBonusPct: Number(offenseBonusPct.toFixed(1)),
    defenseBonusPct: Number(defenseBonusPct.toFixed(1)),
    siegeDamageBonusPct: Number(siegeDamageBonusPct.toFixed(1)),
    woundedRecoveryBonusPct: Number(woundedRecoveryBonusPct.toFixed(1)),
    activeCount: state.equippedIds.length,
    spentPoints: computeSpentRomanceTraitPoints(state),
    summaryBadges: badges,
  };
}
