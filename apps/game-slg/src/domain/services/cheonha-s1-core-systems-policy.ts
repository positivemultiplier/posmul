/**
 * MOD-45: 《삼국지: 천하결전》 S1 · 신규 S1 핵심 시스템 6종 SSOT
 * 1) 동맹 연합 (맹주 개시 · 48h 쿨타임 · 8시간 후 전출 적용 · 정돈/손실 0% · 중복 신청 불가)
 * 2) 직업 변경 (시즌 1 최대 2회 · 직업 스킬 쿨타임 중 불가 · 4자원 소모, 경과 일수 비례 점증)
 * 3) 동맹 탈퇴/재가입 복구 (번영도·무훈·공헌 유지 · 시즌점수 동맹분 50% 차감/원래 동맹 복구 · 최대 3개 동맹 기록)
 * 4) 전지역 동맹 가입 & 성지 연결 (재기 시 36h 정돈[초보자 면제] · 중흥 이후 20% 감소/영지상한 60% 보장 · 정철 소모 · 첫 공성 최대 9레벨)
 * 5) 빠른 징병 3종 (내성 징병소 군량 즉시 / 동맹 성지 보급+예비병 / 동맹 주둔지 막사 보급+예비병)
 * 6) 신규 S1 동탁 부대 (체력 소모 0 · 개인 무훈 주간 상한 40,000)
 * - 저장 경로: vertical_game.players.buildings_json.s1_core_systems
 * - 100% 결정론적 순수 TypeScript (Zero Mock)
 */

import { getKstWeekKey } from "./cheonha-yanwu-and-merit-shop-policy";

export const ALLIANCE_FEDERATION_COOLDOWN_MS = 48 * 60 * 60 * 1000;
export const ALLIANCE_FEDERATION_TRANSFER_DELAY_HOURS = 8;
export const S1_MAX_PROFESSION_CHANGES = 2;
export const CROSS_REGION_REBUILD_SETTLE_HOURS = 36;
export const MAX_TRACKED_ALLIANCE_SCORE_HISTORIES = 3;
export const WEEKLY_DONGZHUO_MERIT_CAP = 40_000;

export type S1ProfessionId = "SIKONG" | "QINGNANG" | "ZHENJUN" | "TIANGONG" | "SHENXING" | "QIZUO";
export type FastConscriptMethod = "INNER_BARRACKS" | "ALLIANCE_CITY" | "ALLIANCE_CAMP_TENT";
export type DongZhuoTargetKind = "VANGUARD" | "GARRISON" | "CAMP" | "FORTRESS";

export interface S1ProfessionMeta {
  readonly id: S1ProfessionId;
  readonly name: string;
  readonly roleSummary: string;
}

export const S1_PROFESSION_CATALOG: ReadonlyArray<S1ProfessionMeta> = [
  { id: "SIKONG", name: "병참 (사공)", roleSummary: "자원지 +8 · 군둔 채굴 · 보급 특화" },
  { id: "QINGNANG", name: "청낭", roleSummary: "기사회생 · 오미자 단약 조제/증정 · 치유 특화" },
  { id: "ZHENJUN", name: "진군", roleSummary: "선위 휴군 경감 · 최대 체력 240 · 정면 교전 특화" },
  { id: "TIANGONG", name: "천공", roleSummary: "공성 병기 · 화살탑/거마 건설 특화" },
  { id: "SHENXING", name: "신행", roleSummary: "은밀한 행군(은신) · 기동 기습 특화" },
  { id: "QIZUO", name: "기좌", roleSummary: "화공·계략 · 전장 버프/디버프 특화" },
];

export const DONGZHUO_TARGETS: ReadonlyArray<{
  readonly id: DongZhuoTargetKind;
  readonly name: string;
  readonly meritReward: number;
  readonly behaviorRule: string;
}> = [
  { id: "VANGUARD", name: "동탁 선봉군", meritReward: 1_800, behaviorRule: "어그로 범위 진입 시 선공 · 체력 소모 0" },
  { id: "GARRISON", name: "동탁 영지 수비군", meritReward: 2_600, behaviorRule: "건물 공격 시에만 반격 · 체력 소모 0" },
  { id: "CAMP", name: "동탁 주둔지 (집결 권장)", meritReward: 4_500, behaviorRule: "동맹 집결 공격 시 손실 최소화 · 체력 소모 0" },
  { id: "FORTRESS", name: "동탁 거점·화살탑", meritReward: 6_200, behaviorRule: "관로 개척 병행 제거 · 체력 소모 0" },
];

export interface S1CoreSystemsServerState {
  readonly federationPartnerName: string | null;
  readonly federationCooldownUntilMs: number | null;
  readonly pendingTransferMember: string | null;
  readonly pendingTransferApplyAtMs: number | null;
  readonly professionChangesUsed: number;
  readonly trackedAllianceScores: Readonly<Record<string, number>>;
  readonly settlePenaltyUntilMs: number | null;
  readonly allianceIronRoadStock: number;
  readonly weekKey: string;
  readonly weeklyDongZhuoMerit: number;
  readonly dongZhuoBattlesWon: number;
  readonly fastConscriptTotalTroops: number;
}

export function hydrateS1CoreSystemsState(
  raw: unknown,
  nowMs: number = Date.now()
): S1CoreSystemsServerState {
  const thisWeek = getKstWeekKey(nowMs);
  if (!raw || typeof raw !== "object") {
    return {
      federationPartnerName: null,
      federationCooldownUntilMs: null,
      pendingTransferMember: null,
      pendingTransferApplyAtMs: null,
      professionChangesUsed: 0,
      trackedAllianceScores: {},
      settlePenaltyUntilMs: null,
      allianceIronRoadStock: 100,
      weekKey: thisWeek,
      weeklyDongZhuoMerit: 0,
      dongZhuoBattlesWon: 0,
      fastConscriptTotalTroops: 0,
    };
  }
  const r = raw as Record<string, unknown>;
  const sameWeek = r.weekKey === thisWeek;
  const rawTracked =
    r.trackedAllianceScores && typeof r.trackedAllianceScores === "object"
      ? (r.trackedAllianceScores as Record<string, unknown>)
      : {};
  const trackedAllianceScores: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawTracked).slice(0, MAX_TRACKED_ALLIANCE_SCORE_HISTORIES)) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) trackedAllianceScores[k] = Math.floor(n);
  }

  return {
    federationPartnerName: typeof r.federationPartnerName === "string" ? r.federationPartnerName : null,
    federationCooldownUntilMs:
      Number.isFinite(Number(r.federationCooldownUntilMs)) && Number(r.federationCooldownUntilMs) > nowMs
        ? Number(r.federationCooldownUntilMs)
        : null,
    pendingTransferMember: typeof r.pendingTransferMember === "string" ? r.pendingTransferMember : null,
    pendingTransferApplyAtMs:
      Number.isFinite(Number(r.pendingTransferApplyAtMs)) && Number(r.pendingTransferApplyAtMs) > nowMs
        ? Number(r.pendingTransferApplyAtMs)
        : null,
    professionChangesUsed: Number.isFinite(Number(r.professionChangesUsed))
      ? Math.max(0, Math.floor(Number(r.professionChangesUsed)))
      : 0,
    trackedAllianceScores,
    settlePenaltyUntilMs:
      Number.isFinite(Number(r.settlePenaltyUntilMs)) && Number(r.settlePenaltyUntilMs) > nowMs
        ? Number(r.settlePenaltyUntilMs)
        : null,
    allianceIronRoadStock: Number.isFinite(Number(r.allianceIronRoadStock))
      ? Math.max(0, Math.floor(Number(r.allianceIronRoadStock)))
      : 100,
    weekKey: thisWeek,
    weeklyDongZhuoMerit:
      sameWeek && Number.isFinite(Number(r.weeklyDongZhuoMerit))
        ? Math.max(0, Math.floor(Number(r.weeklyDongZhuoMerit)))
        : 0,
    dongZhuoBattlesWon: Number.isFinite(Number(r.dongZhuoBattlesWon))
      ? Math.max(0, Math.floor(Number(r.dongZhuoBattlesWon)))
      : 0,
    fastConscriptTotalTroops: Number.isFinite(Number(r.fastConscriptTotalTroops))
      ? Math.max(0, Math.floor(Number(r.fastConscriptTotalTroops)))
      : 0,
  };
}

/** 1) 동맹 연합 체결 & 멤버 전출 예약 (맹주 전용 · 48h 쿨 · 8h 후 적용 · 손실 0%) */
export function evaluateAllianceFederationAction(params: {
  readonly state: S1CoreSystemsServerState;
  readonly isAllianceLeader: boolean;
  readonly partnerAllianceName: string;
  readonly transferMemberName?: string;
  readonly nowMs: number;
}):
  | { readonly ok: true; readonly nextState: S1CoreSystemsServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const { state, isAllianceLeader, partnerAllianceName, transferMemberName, nowMs } = params;
  if (!isAllianceLeader) {
    return { ok: false, reason: "동맹 연합은 오직 맹주만 개시할 수 있습니다." };
  }
  if (state.federationCooldownUntilMs && state.federationCooldownUntilMs > nowMs) {
    const remHours = Math.ceil((state.federationCooldownUntilMs - nowMs) / 3_600_000);
    return { ok: false, reason: `동맹 연합 쿨타임 진행 중입니다 (${remHours}시간 남음, 기본 48시간).` };
  }
  const cleanPartner = partnerAllianceName.trim().slice(0, 20);
  if (!cleanPartner) return { ok: false, reason: "연합할 대상 동맹 이름을 입력해 주세요." };

  const cleanMember = transferMemberName?.trim().slice(0, 20) || null;
  const applyAtMs = cleanMember ? nowMs + ALLIANCE_FEDERATION_TRANSFER_DELAY_HOURS * 3_600_000 : null;

  return {
    ok: true,
    nextState: {
      ...state,
      federationPartnerName: cleanPartner,
      federationCooldownUntilMs: nowMs + ALLIANCE_FEDERATION_COOLDOWN_MS,
      pendingTransferMember: cleanMember,
      pendingTransferApplyAtMs: applyAtMs,
    },
    note: cleanMember
      ? `🤝 [${cleanPartner}]와 동맹 연합 체결(48h 쿨 · 손실 0%) · [${cleanMember}] 전출 ${ALLIANCE_FEDERATION_TRANSFER_DELAY_HOURS}시간 후 적용(일반 멤버 초기화)`
      : `🤝 [${cleanPartner}]와 동맹 연합 체결 완료 (양측 48시간 쿨타임 · 정돈/자원/영지 손실 0%)`,
  };
}

/** 2) 직업 변경 시스템 (S1 최대 2회 · 직업 스킬 쿨타임 중 불가 · 경과 일수 비례 4자원 소모) */
export function computeProfessionChangeCost(serverOpenDays: number): number {
  const safeDays = Math.max(1, Math.min(60, Math.floor(serverOpenDays)));
  return 5_000 + safeDays * 1_200;
}

export function evaluateChangeProfessionAction(params: {
  readonly state: S1CoreSystemsServerState;
  readonly currentProfessionId: string | null;
  readonly targetProfessionId: S1ProfessionId;
  readonly hasActiveSkillCooldown: boolean;
  readonly serverOpenDays: number;
  readonly resources: { readonly food: number; readonly wood: number; readonly iron: number; readonly stone: number };
}):
  | { readonly ok: true; readonly costEach: number; readonly nextState: S1CoreSystemsServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const { state, currentProfessionId, targetProfessionId, hasActiveSkillCooldown, serverOpenDays, resources } = params;
  if (state.professionChangesUsed >= S1_MAX_PROFESSION_CHANGES) {
    return { ok: false, reason: `시즌 1 직업 변경은 최대 ${S1_MAX_PROFESSION_CHANGES}회까지만 가능합니다.` };
  }
  if (String(currentProfessionId ?? "").toUpperCase() === targetProfessionId) {
    return { ok: false, reason: "이미 선택된 직업입니다." };
  }
  if (hasActiveSkillCooldown) {
    return { ok: false, reason: "직업 스킬 쿨타임 중에는 직업을 변경할 수 없습니다." };
  }
  const costEach = computeProfessionChangeCost(serverOpenDays);
  if (
    resources.food < costEach ||
    resources.wood < costEach ||
    resources.iron < costEach ||
    resources.stone < costEach
  ) {
    return {
      ok: false,
      reason: `직업 변경 자원이 부족합니다 (4자원 각 ${costEach.toLocaleString()} 필요).`,
    };
  }
  const spec = S1_PROFESSION_CATALOG.find((p) => p.id === targetProfessionId);
  return {
    ok: true,
    costEach,
    nextState: {
      ...state,
      professionChangesUsed: state.professionChangesUsed + 1,
    },
    note: `🔄 직업을 [${spec?.name ?? targetProfessionId}]으로 변경 완료! (S1 변경 ${state.professionChangesUsed + 1}/${S1_MAX_PROFESSION_CHANGES}회 · 4자원 각 -${costEach.toLocaleString()})`,
  };
}

/** 3) 동맹 탈퇴/재가입 복구 & 전지역 동맹 가입 · 성지 연결 정철 계산 */
export function evaluateCityLinkIronCost(neutralCitiesBetween: number, isFirstSiegeForAlliance: boolean): {
  readonly ironCost: number;
  readonly maxTargetLevel: number;
  readonly note: string;
} {
  const hops = Math.max(0, Math.floor(neutralCitiesBetween));
  const ironCost = hops === 0 ? 0 : 15 + hops * 10;
  return {
    ironCost,
    maxTargetLevel: isFirstSiegeForAlliance ? 9 : 12,
    note:
      hops === 0
        ? "연결 관로 확보 완료 (추가 동맹 정철 0)"
        : `비연결 성지 공성 — 경유 중립 성지 ${hops}곳 · 동맹 정철 ${ironCost} 추가 소모`,
  };
}

export function evaluateAllianceLeavePenaltyAndRestore(params: {
  readonly personalScore: number;
  readonly allianceScore: number;
  readonly returningToOriginalAlliance: boolean;
}): {
  readonly keptPersonalScore: number;
  readonly allianceScoreAfter: number;
  readonly buildingsDestroyed: boolean;
  readonly summary: string;
} {
  const keptPersonalScore = Math.floor(params.personalScore);
  const allianceScoreAfter = params.returningToOriginalAlliance ? Math.floor(params.allianceScore) : 0;
  return {
    keptPersonalScore,
    allianceScoreAfter,
    buildingsDestroyed: !params.returningToOriginalAlliance,
    summary: params.returningToOriginalAlliance
      ? `원래 동맹 재가입 완료 — 차감되었던 동맹 시즌 점수 50%(+${allianceScoreAfter.toLocaleString()}) 복구`
      : `동맹 탈퇴 — 번영도·무훈·공헌 유지, 동맹 시즌 점수 50% 차감 및 직업 전용 건물 즉시 파괴`,
  };
}

/** 4) 빠른 징병 3대 방식 (내성 징병소 / 동맹 성지 / 동맹 주둔지 주변 막사) */
export function evaluateFastConscriptAction(params: {
  readonly state: S1CoreSystemsServerState;
  readonly method: FastConscriptMethod;
  readonly hasAlliance: boolean;
  readonly hasAllianceCity: boolean;
  readonly currentFood: number;
  readonly currentReserveTroops: number;
}):
  | {
      readonly ok: true;
      readonly foodCost: number;
      readonly reserveCost: number;
      readonly troopsGained: number;
      readonly nextState: S1CoreSystemsServerState;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const { state, method, hasAlliance, hasAllianceCity, currentFood, currentReserveTroops } = params;

  if (method === "INNER_BARRACKS") {
    const foodCost = 18_000;
    if (currentFood < foodCost) {
      return { ok: false, reason: `내성 징병소 즉시 징병에 군량 ${foodCost.toLocaleString()}이 필요합니다.` };
    }
    return {
      ok: true,
      foodCost,
      reserveCost: 0,
      troopsGained: 1_200,
      nextState: { ...state, fastConscriptTotalTroops: state.fastConscriptTotalTroops + 1_200 },
      note: "⚡ [내성 징병소 빠른 징병] 군량 -18,000 → 예비병/출전 병력 +1,200 즉시 충원",
    };
  }

  if (!hasAlliance) {
    return { ok: false, reason: "동맹 소속 상태에서만 동맹 성지/주둔지 빠른 징병을 이용할 수 있습니다." };
  }
  if (method === "ALLIANCE_CITY" && !hasAllianceCity) {
    return { ok: false, reason: "동맹이 점령 중인 성지가 있어야 성지 보급품 빠른 징병을 실행할 수 있습니다." };
  }
  const reserveCost = 500;
  if (currentReserveTroops < reserveCost) {
    return { ok: false, reason: `내성 예비병이 최소 ${reserveCost}명 필요합니다.` };
  }
  const label = method === "ALLIANCE_CITY" ? "동맹 성지 보급 빠른 징병" : "동맹 주둔지 막사(공급 범위) 빠른 징병";
  return {
    ok: true,
    foodCost: 4_000,
    reserveCost,
    troopsGained: 1_500,
    nextState: { ...state, fastConscriptTotalTroops: state.fastConscriptTotalTroops + 1_500 },
    note: `🏕️ [${label}] 보급품 + 예비병 500 연동 → 전선 병력 +1,500 즉시 충원`,
  };
}

/** 5) 신규 S1 동탁 부대 교전 (체력 소모 0 · 개인 무훈 주간 상한 40,000) */
export function evaluateDongZhuoEngagement(params: {
  readonly state: S1CoreSystemsServerState;
  readonly targetKind: DongZhuoTargetKind;
}): {
  readonly ok: true;
  readonly staminaCost: 0;
  readonly meritGained: number;
  readonly capped: boolean;
  readonly nextState: S1CoreSystemsServerState;
  readonly note: string;
} {
  const spec = DONGZHUO_TARGETS.find((t) => t.id === params.targetKind) ?? DONGZHUO_TARGETS[0]!;
  const remainingCap = Math.max(0, WEEKLY_DONGZHUO_MERIT_CAP - params.state.weeklyDongZhuoMerit);
  const meritGained = Math.min(spec.meritReward, remainingCap);
  const capped = meritGained < spec.meritReward;
  const nextWeekly = params.state.weeklyDongZhuoMerit + meritGained;

  return {
    ok: true,
    staminaCost: 0,
    meritGained,
    capped,
    nextState: {
      ...params.state,
      weeklyDongZhuoMerit: nextWeekly,
      dongZhuoBattlesWon: params.state.dongZhuoBattlesWon + 1,
    },
    note: capped
      ? `⚔️ [${spec.name}] 격파(체력 0) · 주간 동탁 무훈 상한(${WEEKLY_DONGZHUO_MERIT_CAP.toLocaleString()}) 도달 (+${meritGained.toLocaleString()})`
      : `⚔️ [${spec.name}] 격파! 체력 소모 0 · 무훈 +${meritGained.toLocaleString()} (주간 ${nextWeekly.toLocaleString()}/${WEEKLY_DONGZHUO_MERIT_CAP.toLocaleString()})`,
  };
}
