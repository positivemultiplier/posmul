/**
 * MOD-41: 《삼국지: 천하결전》 공식 가이드(gameguide/h5) 시즌 결산 · 개인 시즌 점수 · 패업 정원 · 장비 계승 저장 (SSOT)
 * - 저장 경로: vertical_game.players.buildings_json.season_settlement
 * - 개인 시즌 점수(무훈 + 영토 개척 + 공성 기여 + 동맹 패업) 서버 권위 산출
 * - 다음 시즌 계승 장비(최대 2점) 저장/해제 및 3단계 시즌 결산 마일스톤 보상 멱등 수령
 */

export type SeasonSettlementTier = "HEGEMONY_LORD" | "CHALLENGER" | "PIONEER";

export interface SavedHeirloomItem {
  readonly itemId: string;
  readonly label: string;
  readonly savedAtMs: number;
}

export interface SeasonSettlementServerState {
  /** 다음 시즌 계승 장비 저장 슬롯 (최대 2점) */
  readonly savedHeirlooms: ReadonlyArray<SavedHeirloomItem>;
  /** 멱등 수령 완료한 개인 시즌 점수 마일스톤 티어 (1 | 2 | 3) */
  readonly claimedMilestoneTiers: ReadonlyArray<number>;
  readonly updatedAtMs: number;
}

export interface SeasonSettlementMilestoneSpec {
  readonly tier: 1 | 2 | 3;
  readonly label: string;
  readonly requiredScore: number;
  readonly goldReward: number;
  readonly tacticPointsReward: number;
}

export const MAX_SAVED_HEIRLOOMS = 2;

export const SEASON_SETTLEMENT_MILESTONES: ReadonlyArray<SeasonSettlementMilestoneSpec> = [
  {
    tier: 1,
    label: "개척 공로 결산",
    requiredScore: 1500,
    goldReward: 200,
    tacticPointsReward: 500,
  },
  {
    tier: 2,
    label: "축록 정원 결산",
    requiredScore: 4000,
    goldReward: 450,
    tacticPointsReward: 1000,
  },
  {
    tier: 3,
    label: "패업 정원 결산",
    requiredScore: 8000,
    goldReward: 800,
    tacticPointsReward: 1800,
  },
];

export interface PersonalSeasonScoreBreakdown {
  readonly meritScore: number;
  readonly territoryScore: number;
  readonly siegeScore: number;
  readonly allianceScore: number;
  readonly totalScore: number;
  readonly settlementTier: SeasonSettlementTier;
  readonly settlementTierLabel: string;
  readonly estimatedGoldBonus: number;
}

export function createDefaultSeasonSettlementState(nowMs = 0): SeasonSettlementServerState {
  return {
    savedHeirlooms: [],
    claimedMilestoneTiers: [],
    updatedAtMs: nowMs,
  };
}

export function hydrateSeasonSettlementState(raw: unknown): SeasonSettlementServerState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createDefaultSeasonSettlementState();
  }
  const rec = raw as Record<string, unknown>;
  const rawHeirlooms = Array.isArray(rec.savedHeirlooms) ? rec.savedHeirlooms : [];
  const savedHeirlooms: SavedHeirloomItem[] = [];
  const seen = new Set<string>();
  for (const h of rawHeirlooms) {
    if (!h || typeof h !== "object" || Array.isArray(h)) continue;
    const item = h as Record<string, unknown>;
    const itemId = typeof item.itemId === "string" ? item.itemId.trim() : "";
    const label = typeof item.label === "string" ? item.label.trim() : itemId;
    if (!itemId || seen.has(itemId) || savedHeirlooms.length >= MAX_SAVED_HEIRLOOMS) continue;
    seen.add(itemId);
    savedHeirlooms.push({
      itemId,
      label: label || itemId,
      savedAtMs: typeof item.savedAtMs === "number" && Number.isFinite(item.savedAtMs) ? item.savedAtMs : 0,
    });
  }

  const rawTiers = Array.isArray(rec.claimedMilestoneTiers) ? rec.claimedMilestoneTiers : [];
  const claimedMilestoneTiers = Array.from(
    new Set(
      rawTiers.filter((t): t is number => typeof t === "number" && (t === 1 || t === 2 || t === 3))
    )
  ).sort((a, b) => a - b);

  return {
    savedHeirlooms,
    claimedMilestoneTiers,
    updatedAtMs: typeof rec.updatedAtMs === "number" && Number.isFinite(rec.updatedAtMs) ? rec.updatedAtMs : 0,
  };
}

export function computePersonalSeasonScore(params: {
  readonly meritPoints: number;
  readonly ownedTilesCount: number;
  readonly allianceOwnedCitiesCount: number;
  readonly allianceHegemonyScore: number;
}): PersonalSeasonScoreBreakdown {
  const meritScore = Math.max(0, Math.floor(params.meritPoints)) * 2;
  const territoryScore = Math.max(0, Math.floor(params.ownedTilesCount)) * 35;
  const siegeScore = Math.max(0, Math.floor(params.allianceOwnedCitiesCount)) * 400;
  const allianceScore = Math.round(Math.max(0, params.allianceHegemonyScore) * 1.5);
  const totalScore = meritScore + territoryScore + siegeScore + allianceScore;

  let settlementTier: SeasonSettlementTier = "PIONEER";
  let settlementTierLabel = "개척 정원 (기본 결산)";
  let estimatedGoldBonus = 300;

  if (totalScore >= 8000) {
    settlementTier = "HEGEMONY_LORD";
    settlementTierLabel = "패업 정원 확정 (최상위 결산)";
    estimatedGoldBonus = 1500;
  } else if (totalScore >= 4000) {
    settlementTier = "CHALLENGER";
    settlementTierLabel = "축록 정원 확정 (상위 결산)";
    estimatedGoldBonus = 800;
  }

  return {
    meritScore,
    territoryScore,
    siegeScore,
    allianceScore,
    totalScore,
    settlementTier,
    settlementTierLabel,
    estimatedGoldBonus,
  };
}

export function evaluateToggleSeasonHeirloom(params: {
  readonly state: SeasonSettlementServerState;
  readonly itemId: string;
  readonly label: string;
  readonly nowMs: number;
}):
  | { readonly ok: true; readonly nextState: SeasonSettlementServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const id = params.itemId.trim();
  const label = params.label.trim() || id;
  if (!id) return { ok: false, reason: "계승 저장할 장비 ID가 올바르지 않습니다." };

  const exists = params.state.savedHeirlooms.some((h) => h.itemId === id);
  if (exists) {
    return {
      ok: true,
      nextState: {
        ...params.state,
        savedHeirlooms: params.state.savedHeirlooms.filter((h) => h.itemId !== id),
        updatedAtMs: params.nowMs,
      },
      note: `계승 장비 [${label}] 저장 해제 완료`,
    };
  }

  if (params.state.savedHeirlooms.length >= MAX_SAVED_HEIRLOOMS) {
    return {
      ok: false,
      reason: `다음 시즌 계승 장비는 최대 ${MAX_SAVED_HEIRLOOMS}점까지만 저장할 수 있습니다. 기존 장비를 먼저 해제해 주세요.`,
    };
  }

  return {
    ok: true,
    nextState: {
      ...params.state,
      savedHeirlooms: [
        ...params.state.savedHeirlooms,
        { itemId: id, label, savedAtMs: params.nowMs },
      ],
      updatedAtMs: params.nowMs,
    },
    note: `다음 시즌 계승 장비 [${label}] 저장 완료 (${params.state.savedHeirlooms.length + 1}/${MAX_SAVED_HEIRLOOMS})`,
  };
}

export function evaluateClaimSeasonSettlementMilestone(params: {
  readonly state: SeasonSettlementServerState;
  readonly tier: 1 | 2 | 3;
  readonly currentTotalScore: number;
  readonly nowMs: number;
}):
  | {
      readonly ok: true;
      readonly nextState: SeasonSettlementServerState;
      readonly goldReward: number;
      readonly tacticPointsReward: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const spec = SEASON_SETTLEMENT_MILESTONES.find((m) => m.tier === params.tier);
  if (!spec) return { ok: false, reason: "유효하지 않은 시즌 결산 마일스톤입니다." };

  if (params.state.claimedMilestoneTiers.includes(params.tier)) {
    return { ok: false, reason: `이미 수령한 [${spec.label}] 보상입니다.` };
  }
  if (params.currentTotalScore < spec.requiredScore) {
    return {
      ok: false,
      reason: `[${spec.label}] 달성에 개인 시즌 점수 ${spec.requiredScore.toLocaleString()}점이 필요합니다 (현재 ${params.currentTotalScore.toLocaleString()}점).`,
    };
  }

  return {
    ok: true,
    nextState: {
      ...params.state,
      claimedMilestoneTiers: [...params.state.claimedMilestoneTiers, params.tier].sort((a, b) => a - b),
      updatedAtMs: params.nowMs,
    },
    goldReward: spec.goldReward,
    tacticPointsReward: spec.tacticPointsReward,
    note: `🏆 [${spec.label}] 보상 수령! 황금 +${spec.goldReward} · 전법점 +${spec.tacticPointsReward}`,
  };
}
