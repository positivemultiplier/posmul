import type { MarchEntity, SquadEntity } from "../entities/game-models";

/**
 * 16차 검토 단일 출처 정책 + 탐방(B) · 시즌 이벤트(C) · 행군포진(D) · 동맹계책(E) · 공식라운지(E-16)
 * - 경제 가드레일: 모든 게임 보상은 자원·전공·정보·치장 미리보기 + PMP 활동 훅만 연결, PMC 직접 지급 전면 금지
 * - 공정 상한 가드레일: 동맹계책은 전력 +0% 상한 유지, 1틱 마무리 불가, 기부 확정 주체 불가
 */

/* ===================== A-1. 대기부대 · 주둔 · 행군 · 교전 단일 출처 ===================== */
export type UnifiedSquadState =
  | "IDLE"
  | "GARRISONED"
  | "MARCHING"
  | "CLASHING"
  | "RETURNING"
  | "EXPEDITION";

export interface UnifiedSquadStatusRow {
  readonly squad: SquadEntity;
  readonly state: UnifiedSquadState;
  readonly stateLabel: string;
  readonly march: MarchEntity | null;
  readonly expeditionId: string | null;
}

export interface UnifiedSquadSummary {
  readonly rows: ReadonlyArray<UnifiedSquadStatusRow>;
  readonly idleCount: number;
  readonly garrisonedCount: number;
  readonly marchingCount: number;
  readonly clashingCount: number;
  readonly expeditionCount: number;
}

export function classifySquadDeployments(params: {
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly activeExpeditionSquadIds?: ReadonlySet<string>;
  readonly nowMs?: number;
}): UnifiedSquadSummary {
  const nowMs = params.nowMs ?? Date.now();
  const marchBySquad = new Map<string, MarchEntity>();
  for (const m of params.activeMarches) {
    if (m.status === "MARCHING") marchBySquad.set(m.squadId, m);
  }

  let idleCount = 0;
  let garrisonedCount = 0;
  let marchingCount = 0;
  let clashingCount = 0;
  let expeditionCount = 0;

  const rows: UnifiedSquadStatusRow[] = params.squads.map((sq) => {
    const isExp = Boolean(params.activeExpeditionSquadIds?.has(sq.id));
    if (isExp) {
      expeditionCount += 1;
      return {
        squad: sq,
        state: "EXPEDITION",
        stateLabel: "탐방 중",
        march: null,
        expeditionId: sq.id,
      };
    }
    const march = marchBySquad.get(sq.id) ?? null;
    if (march) {
      const battleEnd = march.battleEndsAt ? Date.parse(march.battleEndsAt) : 0;
      const isClashing =
        march.actionType === "REMATCH" ||
        (march.actionType === "RETURN" && battleEnd > nowMs);
      if (isClashing) {
        clashingCount += 1;
        return {
          squad: sq,
          state: "CLASHING",
          stateLabel: "교전 중",
          march,
          expeditionId: null,
        };
      }
      if (march.actionType === "RETURN") {
        marchingCount += 1;
        return {
          squad: sq,
          state: "RETURNING",
          stateLabel: "귀환 중",
          march,
          expeditionId: null,
        };
      }
      marchingCount += 1;
      return {
        squad: sq,
        state: "MARCHING",
        stateLabel: "행군 중",
        march,
        expeditionId: null,
      };
    }

    if (sq.status === "GARRISONED") {
      garrisonedCount += 1;
      return {
        squad: sq,
        state: "GARRISONED",
        stateLabel: "주둔 중",
        march: null,
        expeditionId: null,
      };
    }

    idleCount += 1;
    return {
      squad: sq,
      state: "IDLE",
      stateLabel: "본성 대기",
      march: null,
      expeditionId: null,
    };
  });

  return {
    rows,
    idleCount,
    garrisonedCount,
    marchingCount,
    clashingCount,
    expeditionCount,
  };
}

/* ===================== B. 탐방 (부대 체력을 쓰는 짧은 원정) ===================== */
export type ExpeditionSiteId = "ABANDONED_VILLAGE" | "OLD_BATTLEFIELD" | "BEACON_TOWER";
export type ExpeditionChoiceMode = "SAFE_RETURN" | "DEEP_EXPLORE";

export interface ExpeditionSiteSpec {
  readonly id: ExpeditionSiteId;
  readonly name: string;
  readonly durationSec: 30 | 60 | 90;
  readonly staminaCost: 10;
  readonly safeRewardLabel: string;
  readonly deepRewardLabel: string;
  readonly deepWoundedMaxPct: 0.05;
  readonly rewardFood: number;
  readonly rewardWood: number;
  readonly rewardIron: number;
  readonly rewardMerit: number;
  readonly revealsEnemyMarchesSec: number;
  readonly pmpHookId: "EXPEDITION_COMPLETE";
}

export const EXPEDITION_DAILY_LIMITS: Readonly<Record<1 | 2 | 3, number>> = {
  1: 3,
  2: 3,
  3: 2,
};

export const EXPEDITION_SITES: ReadonlyArray<ExpeditionSiteSpec> = [
  {
    id: "ABANDONED_VILLAGE",
    name: "폐촌",
    durationSec: 30,
    staminaCost: 10,
    safeRewardLabel: "식량 +600 · 목재 +600 (부상병 0명 확정)",
    deepRewardLabel: "식량 +1,200 · 목재 +1,200 (부상병 최대 병력 5% 발생 가능)",
    deepWoundedMaxPct: 0.05,
    rewardFood: 600,
    rewardWood: 600,
    rewardIron: 0,
    rewardMerit: 0,
    revealsEnemyMarchesSec: 0,
    pmpHookId: "EXPEDITION_COMPLETE",
  },
  {
    id: "OLD_BATTLEFIELD",
    name: "고전장",
    durationSec: 60,
    staminaCost: 10,
    safeRewardLabel: "전공 +100 · 철광 +400 (부상병 0명 확정)",
    deepRewardLabel: "전공 +200 · 철광 +800 (부상병 최대 병력 5% 발생 가능)",
    deepWoundedMaxPct: 0.05,
    rewardFood: 0,
    rewardWood: 0,
    rewardIron: 400,
    rewardMerit: 100,
    revealsEnemyMarchesSec: 0,
    pmpHookId: "EXPEDITION_COMPLETE",
  },
  {
    id: "BEACON_TOWER",
    name: "봉화대",
    durationSec: 90,
    staminaCost: 10,
    safeRewardLabel: "주변 적 행군 정보 180초 공개 · 식량 +300 (부상병 0명 확정)",
    deepRewardLabel: "주변 적 행군 정보 360초 공개 · 식량 +600 (부상병 최대 병력 5% 발생 가능)",
    deepWoundedMaxPct: 0.05,
    rewardFood: 300,
    rewardWood: 0,
    rewardIron: 0,
    rewardMerit: 0,
    revealsEnemyMarchesSec: 180,
    pmpHookId: "EXPEDITION_COMPLETE",
  },
];

export interface ActiveExpeditionRun {
  readonly id: string;
  readonly siteId: ExpeditionSiteId;
  readonly squadId: string;
  readonly squadName: string;
  readonly squadTroops: number;
  readonly startedAtMs: number;
  readonly endsAtMs: number;
  readonly choiceMade: ExpeditionChoiceMode | null;
}

export interface ExpeditionDayUsageState {
  readonly day: 1 | 2 | 3;
  readonly usedCount: number;
  readonly totalCompleted: number;
  readonly enemyReconUntilMs: number;
}

export function getExpeditionRemainingCount(day: 1 | 2 | 3, usedCount: number): number {
  const limit = EXPEDITION_DAILY_LIMITS[day] ?? 2;
  return Math.max(0, limit - Math.max(0, usedCount));
}

export function previewExpeditionChoiceOutcomes(
  site: ExpeditionSiteSpec,
  squadTroops: number
): {
  readonly safe: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly merit: number;
    readonly reconSec: number;
    readonly maxWounded: 0;
  };
  readonly deep: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly merit: number;
    readonly reconSec: number;
    readonly maxWounded: number;
  };
} {
  return {
    safe: {
      food: site.rewardFood,
      wood: site.rewardWood,
      iron: site.rewardIron,
      merit: site.rewardMerit,
      reconSec: site.revealsEnemyMarchesSec,
      maxWounded: 0,
    },
    deep: {
      food: site.rewardFood * 2,
      wood: site.rewardWood * 2,
      iron: site.rewardIron * 2,
      merit: site.rewardMerit * 2,
      reconSec: site.revealsEnemyMarchesSec * 2,
      maxWounded: Math.max(1, Math.floor(Math.max(100, squadTroops) * site.deepWoundedMaxPct)),
    },
  };
}

/* ===================== C. 시즌 이벤트 (실제 행동만 카운트) ===================== */
export type SeasonEventId = "DAY1_ADVANCE" | "DAY2_CONVOY" | "DAY3_CLIMAX";

export interface EventActionLedger {
  readonly tilesCaptured: number;
  readonly fortsBuilt: number;
  readonly roadsBuilt: number;
  readonly convoysEscorted: number;
  readonly ralliesJoined: number;
  readonly siegeBattlesFought: number;
}

export const EMPTY_EVENT_LEDGER: EventActionLedger = {
  tilesCaptured: 0,
  fortsBuilt: 0,
  roadsBuilt: 0,
  convoysEscorted: 0,
  ralliesJoined: 0,
  siegeBattlesFought: 0,
};

export type EventActionLedgerByDay = Record<1 | 2 | 3, EventActionLedger>;

export const EMPTY_EVENT_LEDGER_BY_DAY: EventActionLedgerByDay = {
  1: { ...EMPTY_EVENT_LEDGER },
  2: { ...EMPTY_EVENT_LEDGER },
  3: { ...EMPTY_EVENT_LEDGER },
};

/** E-17: 행동한 시점의 currentDay 장부에만 누적 (지난 Day는 동결 · 소급 반영 금지!) */
export function recordEventActionForDay(
  byDay: EventActionLedgerByDay,
  currentDay: 1 | 2 | 3,
  delta: Partial<EventActionLedger>
): EventActionLedgerByDay {
  const cur = byDay[currentDay] ?? EMPTY_EVENT_LEDGER;
  return {
    ...byDay,
    [currentDay]: {
      tilesCaptured: cur.tilesCaptured + (delta.tilesCaptured ?? 0),
      fortsBuilt: cur.fortsBuilt + (delta.fortsBuilt ?? 0),
      roadsBuilt: cur.roadsBuilt + (delta.roadsBuilt ?? 0),
      convoysEscorted: cur.convoysEscorted + (delta.convoysEscorted ?? 0),
      ralliesJoined: cur.ralliesJoined + (delta.ralliesJoined ?? 0),
      siegeBattlesFought: cur.siegeBattlesFought + (delta.siegeBattlesFought ?? 0),
    },
  };
}

export interface SeasonEventSpec {
  readonly id: SeasonEventId;
  readonly day: 1 | 2 | 3;
  readonly title: string;
  readonly subtitle: string;
  readonly req1Label: string;
  readonly req1Target: number;
  readonly req2Label: string;
  readonly req2Target: number;
  readonly rewardResourceTotal: 1500;
  readonly rewardBreakdown: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
  };
  readonly cosmeticUnlockLabel: string;
  readonly pmpHookLabel: string;
}

export const SEASON_DAY_EVENTS: ReadonlyArray<SeasonEventSpec> = [
  {
    id: "DAY1_ADVANCE",
    day: 1,
    title: "Day 1 진출 · 첫 거점 확보",
    subtitle: "실제 영지 점령 3곳 + 전진 막사 1개 건설",
    req1Label: "영지 점령",
    req1Target: 3,
    req2Label: "막사 건설",
    req2Target: 1,
    rewardResourceTotal: 1500,
    rewardBreakdown: { food: 500, wood: 500, iron: 500, stone: 0 },
    cosmeticUnlockLabel: "황실 금룡 봉황 연참 치장 미리보기 해금",
    pmpHookLabel: "PMP 훅(EVENT_DAY1_ADVANCE) · PMC 직접 지급 없음",
  },
  {
    id: "DAY2_CONVOY",
    day: 2,
    title: "Day 2 운송 · 공성 보급선",
    subtitle: "실제 도로 4칸 개척 + 충차 호위 1회 완주",
    req1Label: "도로 개척",
    req1Target: 4,
    req2Label: "충차 호위",
    req2Target: 1,
    rewardResourceTotal: 1500,
    rewardBreakdown: { food: 500, wood: 500, iron: 0, stone: 500 },
    cosmeticUnlockLabel: "태평 천둥 낙뢰 연참 치장 미리보기 해금",
    pmpHookLabel: "PMP 훅(EVENT_DAY2_CONVOY) · PMC 직접 지급 없음",
  },
  {
    id: "DAY3_CLIMAX",
    day: 3,
    title: "Day 3 결전 · 낙양 공성전",
    subtitle: "실제 동맹 집결 참가 1회 + 성채 공성 전투 1회",
    req1Label: "집결 참가",
    req1Target: 1,
    req2Label: "공성 전투",
    req2Target: 1,
    rewardResourceTotal: 1500,
    rewardBreakdown: { food: 500, wood: 0, iron: 500, stone: 500 },
    cosmeticUnlockLabel: "적벽 청룡 해일 연참 치장 미리보기 해금",
    pmpHookLabel: "PMP 훅(EVENT_DAY3_CLIMAX) · PMC 직접 지급 없음",
  },
];

export interface EvaluatedSeasonEvent {
  readonly spec: SeasonEventSpec;
  readonly req1Current: number;
  readonly req2Current: number;
  readonly isAchieved: boolean;
  readonly isClaimed: boolean;
  readonly phaseStatus: "ACTIVE" | "PAST_COMPLETED" | "PAST_INCOMPLETE" | "UPCOMING";
}

export function evaluateSeasonEvents(params: {
  readonly ledger?: EventActionLedger;
  readonly ledgerByDay?: EventActionLedgerByDay;
  readonly claimedEventIds: ReadonlyArray<SeasonEventId>;
  readonly currentDay: 1 | 2 | 3;
  readonly isSeasonEnded: boolean;
}): EvaluatedSeasonEvent[] {
  const claimedSet = new Set(params.claimedEventIds);
  return SEASON_DAY_EVENTS.map((spec) => {
    // E-17: Day별 장부(ledgerByDay) 우선 적용 → 행동 시점의 Day에만 카운트, 지난 Day 동결!
    const dayLedger = params.ledgerByDay
      ? params.ledgerByDay[spec.day]
      : params.ledger ?? EMPTY_EVENT_LEDGER;
    const req1Current =
      spec.id === "DAY1_ADVANCE"
        ? dayLedger.tilesCaptured
        : spec.id === "DAY2_CONVOY"
          ? dayLedger.roadsBuilt
          : dayLedger.ralliesJoined;
    const req2Current =
      spec.id === "DAY1_ADVANCE"
        ? dayLedger.fortsBuilt
        : spec.id === "DAY2_CONVOY"
          ? dayLedger.convoysEscorted
          : dayLedger.siegeBattlesFought;
    const isAchieved = req1Current >= spec.req1Target && req2Current >= spec.req2Target;
    const isClaimed = claimedSet.has(spec.id);

    let phaseStatus: EvaluatedSeasonEvent["phaseStatus"] = "ACTIVE";
    if (params.isSeasonEnded || spec.day < params.currentDay) {
      phaseStatus = isAchieved ? "PAST_COMPLETED" : "PAST_INCOMPLETE";
    } else if (spec.day > params.currentDay) {
      phaseStatus = "UPCOMING";
    }

    return {
      spec,
      req1Current: Math.min(spec.req1Target, req1Current),
      req2Current: Math.min(spec.req2Target, req2Current),
      isAchieved,
      isClaimed,
      phaseStatus,
    };
  });
}

/* ===================== D. 행군포진 (취소 10초 50% 환급 + 적 행군 예고 60초) ===================== */
export const MARCH_CANCEL_REFUND_WINDOW_SEC = 10;
export const MARCH_CANCEL_STAMINA_REFUND_RATE = 0.5;
export const ENEMY_MARCH_WARNING_LEAD_SEC = 60;

export type EnemyResponseMode = "DEFEND" | "RETREAT" | "INTERCEPT";

export interface IncomingEnemyMarch {
  readonly id: string;
  readonly attackerName: string;
  readonly attackerTroops: number;
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly targetLabel: string;
  readonly startedAtMs: number;
  readonly arrivesAtMs: number;
  readonly status: "INCOMING" | "DEFENDED" | "RETREATED" | "INTERCEPTED" | "HIT";
  readonly defenseBonusTroops: number;
}

export function getMarchCancelRefundInfo(
  departedAtIso: string,
  staminaSpentEstimate: number,
  nowMs: number = Date.now()
): { readonly withinWindow: boolean; readonly remainingWindowSec: number; readonly refundStamina: number } {
  const elapsedSec = Math.max(0, (nowMs - Date.parse(departedAtIso)) / 1000);
  const withinWindow = elapsedSec <= MARCH_CANCEL_REFUND_WINDOW_SEC;
  const remainingWindowSec = withinWindow
    ? Math.max(0, Math.ceil(MARCH_CANCEL_REFUND_WINDOW_SEC - elapsedSec))
    : 0;
  const refundStamina = withinWindow
    ? Math.floor(Math.max(0, staminaSpentEstimate) * MARCH_CANCEL_STAMINA_REFUND_RATE)
    : 0;
  return { withinWindow, remainingWindowSec, refundStamina };
}

/* ===================== E. 동맹계책 4종 (공정 상한 전력 +0% · 공유 쿨다운 30분) ===================== */
export type AllianceStratagemId =
  | "AMBUSH"
  | "FIRE_ATTACK"
  | "CUT_SUPPLY"
  | "RAPID_MARCH";

export const ALLIANCE_STRATAGEM_CONTRIBUTION_COST = 200;
export const ALLIANCE_STRATAGEM_COOLDOWN_SEC = 30 * 60; // 30분 공유 쿨다운

export interface AllianceStratagemSpec {
  readonly id: AllianceStratagemId;
  readonly name: string;
  readonly contributionCost: 200;
  readonly cooldownSec: 1800;
  readonly durationSec: number;
  readonly effectSummary: string;
  readonly fairCapNote: string;
  readonly targetKind: "MY_DEFENSE" | "SIEGE_CITY" | "ENEMY_MARCH" | "ALLY_MARCH";
}

export const ALLIANCE_STRATAGEMS: ReadonlyArray<AllianceStratagemSpec> = [
  {
    id: "AMBUSH",
    name: "매복",
    contributionCost: 200,
    cooldownSec: 1800,
    durationSec: 300,
    effectSummary: "다음 방어 전투 손실 -10% 경감",
    fairCapNote: "전력 증가 +0% · 같은 대상 중복 적용 불가 · 기부 확정 주체 불가",
    targetKind: "MY_DEFENSE",
  },
  {
    id: "FIRE_ATTACK",
    name: "화공",
    contributionCost: 200,
    cooldownSec: 1800,
    durationSec: 300,
    effectSummary: "공성 성벽 피해 +5% (단, 5% 이하 1틱 마무리 불가)",
    fairCapNote: "전력 증가 +0% · 1틱 마무리 차단 유지 · 기부 확정 주체 불가",
    targetKind: "SIEGE_CITY",
  },
  {
    id: "CUT_SUPPLY",
    name: "군량차단",
    contributionCost: 200,
    cooldownSec: 1800,
    durationSec: 300,
    effectSummary: "접근 중인 적 행군 도착 시간 +20% 지연",
    fairCapNote: "전력 증가 +0% · 같은 적 행군 중복 적용 불가",
    targetKind: "ENEMY_MARCH",
  },
  {
    id: "RAPID_MARCH",
    name: "신속행군",
    contributionCost: 200,
    cooldownSec: 1800,
    durationSec: 300,
    effectSummary: "아군 출진 행군 시간 -15% 단축",
    fairCapNote: "전력 증가 +0% · 같은 아군 대상 중복 적용 불가",
    targetKind: "ALLY_MARCH",
  },
];

export interface ActiveStratagemEffect {
  readonly id: string;
  readonly stratagemId: AllianceStratagemId;
  readonly targetKey: string;
  readonly targetLabel: string;
  readonly appliedAtMs: number;
  readonly expiresAtMs: number;
}

export function getStratagemSharedCooldownSec(
  lastUsedAtMs: number | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!lastUsedAtMs) return 0;
  const elapsed = Math.floor((nowMs - lastUsedAtMs) / 1000);
  return Math.max(0, ALLIANCE_STRATAGEM_COOLDOWN_SEC - elapsed);
}

/* ===================== E-16. 공식라운지 공지 · 패치노트 ===================== */
export const OFFICIAL_LOUNGE_NOTICES: ReadonlyArray<{
  readonly id: string;
  readonly tag: "공지" | "패치노트" | "가드레일";
  readonly date: string;
  readonly title: string;
  readonly summary: string;
}> = [
  {
    id: "notice-16",
    tag: "패치노트",
    date: "2026-12-16",
    title: "탐방 짧은 원정 · 시즌 이벤트 3종 · 행군포진 · 동맹계책 4종 업데이트",
    summary:
      "폐촌/고전장/봉화대 탐방 원정, 실제 행동 기반 Day 1~3 이벤트, 적 행군 60초 예고 3종 대응, 공정 상한 동맹계책이 적용되었습니다.",
  },
  {
    id: "notice-15",
    tag: "공지",
    date: "2026-12-16",
    title: "시즌 1 정본 규칙: 72시간 3일천하 · 삼국지 27종 · 공정 상한",
    summary:
      "병력 1,000 · Lv.30 · 전법 Lv.5 · 2★ · 19코스트 상한과 무과금 공병·운송 ×1.5 기여 우대가 모든 군주에게 동일 적용됩니다.",
  },
  {
    id: "notice-guard",
    tag: "가드레일",
    date: "2026-12-15",
    title: "PosMul 경제 원칙: 게임 보상은 PMP 활동 훅만 연결, PMC 직접 지급 없음",
    summary:
      "게스트 플레이 기록은 이 기기 브라우저 로컬에만 저장되며, 운영 DB·실제 인원 수와 분리된 데모 환경으로 표기됩니다.",
  },
];
