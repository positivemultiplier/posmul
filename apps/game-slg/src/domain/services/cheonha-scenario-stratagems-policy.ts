/**
 * MOD-34: 《삼국지: 천하결전》 시나리오 확장 계책 실서버 DB 영속화 정책 (SSOT)
 * - 경기 전용 동맹 계책 5종 (동시 적용 최대 1개 · 전공 200 · 30분 쿨타임 · 10분 지속)
 * - 난세의 봉화 개인 능력 4종 확장 (질주·연합·터득·재편성 · 매일 일일 충전)
 * - buildings_json.scenario_stratagems 영속화
 */

export type ScenarioAllianceStratagemId =
  | "FORCE_MARCH"
  | "INVASION_FLAME"
  | "FAST_BUILD"
  | "ABSOLUTE_COUNTER"
  | "FIELD_RECRUIT";

export type ScenarioPersonalAbilityId = "SPRINT" | "UNITE" | "ENLIGHTEN" | "REGROUP";

export interface ScenarioAllianceStratagemSpec {
  readonly id: ScenarioAllianceStratagemId;
  readonly name: string;
  readonly meritCost: number;
  readonly durationSec: number;
  readonly reserveTroopsGain: number;
  readonly summary: string;
}

export interface ScenarioPersonalAbilitySpec {
  readonly id: ScenarioPersonalAbilityId;
  readonly name: string;
  readonly maxDailyCharges: number;
  readonly meritGain: number;
  readonly tacticPointsGain: number;
  readonly reserveTroopsGain: number;
  readonly summary: string;
}

export const SCENARIO_ALLIANCE_COOLDOWN_MS = 30 * 60 * 1000;

export const SCENARIO_ALLIANCE_STRATAGEMS: ReadonlyArray<ScenarioAllianceStratagemSpec> = [
  {
    id: "FORCE_MARCH",
    name: "급행군",
    meritCost: 200,
    durationSec: 600,
    reserveTroopsGain: 0,
    summary: "동맹 전체 행군 속도 +25% (10분)",
  },
  {
    id: "INVASION_FLAME",
    name: "침략의 불길",
    meritCost: 200,
    durationSec: 600,
    reserveTroopsGain: 0,
    summary: "적 주성 고수 보호 무시 · 공성 피해 +15% (10분)",
  },
  {
    id: "FAST_BUILD",
    name: "빠른 건설",
    meritCost: 200,
    durationSec: 600,
    reserveTroopsGain: 0,
    summary: "막사·공성 대영 건설 시간 -30% 단축 (10분)",
  },
  {
    id: "ABSOLUTE_COUNTER",
    name: "절대 반격",
    meritCost: 200,
    durationSec: 600,
    reserveTroopsGain: 0,
    summary: "아군 성지 범위 내 교전 사망률 -15% (10분)",
  },
  {
    id: "FIELD_RECRUIT",
    name: "긴급 징병(경기)",
    meritCost: 200,
    durationSec: 600,
    reserveTroopsGain: 1200,
    summary: "주성 밖 전진 징병 속도 +30% · 예비병 +1,200 즉시 충원",
  },
];

export const SCENARIO_PERSONAL_ABILITIES: ReadonlyArray<ScenarioPersonalAbilitySpec> = [
  {
    id: "SPRINT",
    name: "질주",
    maxDailyCharges: 2,
    meritGain: 0,
    tacticPointsGain: 0,
    reserveTroopsGain: 0,
    summary: "아군 성문·부두·주둔지 고속 이동 버프 활성화",
  },
  {
    id: "UNITE",
    name: "연합",
    maxDailyCharges: 2,
    meritGain: 150,
    tacticPointsGain: 0,
    reserveTroopsGain: 0,
    summary: "소대 행군 속도 +20% · 무훈(전공) +150 즉시 획득",
  },
  {
    id: "ENLIGHTEN",
    name: "터득",
    maxDailyCharges: 2,
    meritGain: 0,
    tacticPointsGain: 400,
    reserveTroopsGain: 0,
    summary: "PVP 무훈→경험치 전환 · 전법점 +400 즉시 획득",
  },
  {
    id: "REGROUP",
    name: "재편성",
    maxDailyCharges: 2,
    meritGain: 0,
    tacticPointsGain: 0,
    reserveTroopsGain: 800,
    summary: "주성 부대→전선 소대 전환 · 예비병 +800 즉시 충원",
  },
];

export interface ScenarioStratagemsServerState {
  readonly activeAllianceStratagemId: ScenarioAllianceStratagemId | null;
  readonly activeAllianceExpiresAtMs: number | null;
  readonly allianceLastUsedAtMs: number | null;
  readonly abilityDayKey: string;
  readonly abilityCharges: Readonly<Record<ScenarioPersonalAbilityId, number>>;
  readonly sprintBoostActive: boolean;
}

export function createDefaultScenarioStratagemsState(todayKey?: string): ScenarioStratagemsServerState {
  return {
    activeAllianceStratagemId: null,
    activeAllianceExpiresAtMs: null,
    allianceLastUsedAtMs: null,
    abilityDayKey: todayKey ?? new Date().toISOString().slice(0, 10),
    abilityCharges: {
      SPRINT: 2,
      UNITE: 2,
      ENLIGHTEN: 2,
      REGROUP: 2,
    },
    sprintBoostActive: false,
  };
}

export function hydrateScenarioStratagemsState(
  raw: unknown,
  todayKey?: string
): ScenarioStratagemsServerState {
  const day = todayKey ?? new Date().toISOString().slice(0, 10);
  const def = createDefaultScenarioStratagemsState(day);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return def;
  const rec = raw as Record<string, unknown>;
  const sameDay = rec.abilityDayKey === day;
  const rawCharges =
    sameDay && rec.abilityCharges && typeof rec.abilityCharges === "object"
      ? (rec.abilityCharges as Partial<Record<ScenarioPersonalAbilityId, number>>)
      : null;

  const clamp = (val: unknown, max: number) =>
    typeof val === "number" && Number.isFinite(val) ? Math.max(0, Math.min(max, Math.floor(val))) : max;

  const activeId = SCENARIO_ALLIANCE_STRATAGEMS.some((s) => s.id === rec.activeAllianceStratagemId)
    ? (rec.activeAllianceStratagemId as ScenarioAllianceStratagemId)
    : null;

  return {
    activeAllianceStratagemId: activeId,
    activeAllianceExpiresAtMs:
      typeof rec.activeAllianceExpiresAtMs === "number" ? rec.activeAllianceExpiresAtMs : null,
    allianceLastUsedAtMs:
      typeof rec.allianceLastUsedAtMs === "number" ? rec.allianceLastUsedAtMs : null,
    abilityDayKey: day,
    abilityCharges: {
      SPRINT: clamp(rawCharges?.SPRINT, 2),
      UNITE: clamp(rawCharges?.UNITE, 2),
      ENLIGHTEN: clamp(rawCharges?.ENLIGHTEN, 2),
      REGROUP: clamp(rawCharges?.REGROUP, 2),
    },
    sprintBoostActive: Boolean(rec.sprintBoostActive),
  };
}

export function evaluateScenarioAllianceStratagemUse(params: {
  readonly state: ScenarioStratagemsServerState;
  readonly stratagemId: ScenarioAllianceStratagemId;
  readonly hasAlliance: boolean;
  readonly currentMerit: number;
  readonly nowMs: number;
}):
  | {
      readonly ok: true;
      readonly nextState: ScenarioStratagemsServerState;
      readonly meritCost: number;
      readonly reserveTroopsGain: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (!params.hasAlliance) {
    return { ok: false, reason: "동맹에 가입되어 있어야 경기 전용 동맹 계책을 발동할 수 있습니다." };
  }
  const spec = SCENARIO_ALLIANCE_STRATAGEMS.find((s) => s.id === params.stratagemId);
  if (!spec) return { ok: false, reason: "알 수 없는 경기 동맹 계책입니다." };

  if (
    params.state.allianceLastUsedAtMs &&
    params.nowMs - params.state.allianceLastUsedAtMs < SCENARIO_ALLIANCE_COOLDOWN_MS
  ) {
    const remMin = Math.ceil(
      (SCENARIO_ALLIANCE_COOLDOWN_MS - (params.nowMs - params.state.allianceLastUsedAtMs)) / 60_000
    );
    return { ok: false, reason: `경기 동맹 계책 공유 쿨타임이 ${remMin}분 남았습니다.` };
  }

  if (params.currentMerit < spec.meritCost) {
    return {
      ok: false,
      reason: `전공이 부족합니다. (필요 ${spec.meritCost} / 보유 ${params.currentMerit})`,
    };
  }

  return {
    ok: true,
    nextState: {
      ...params.state,
      activeAllianceStratagemId: spec.id,
      activeAllianceExpiresAtMs: params.nowMs + spec.durationSec * 1000,
      allianceLastUsedAtMs: params.nowMs,
    },
    meritCost: spec.meritCost,
    reserveTroopsGain: spec.reserveTroopsGain,
    note: `🔥 경기 동맹 계책 [${spec.name}] 발동! (${spec.summary})`,
  };
}

export function evaluateScenarioPersonalAbilityUse(params: {
  readonly state: ScenarioStratagemsServerState;
  readonly abilityId: ScenarioPersonalAbilityId;
  readonly todayKey?: string;
}):
  | {
      readonly ok: true;
      readonly nextState: ScenarioStratagemsServerState;
      readonly meritGain: number;
      readonly tacticPointsGain: number;
      readonly reserveTroopsGain: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const day = params.todayKey ?? new Date().toISOString().slice(0, 10);
  const hydrated = hydrateScenarioStratagemsState(params.state, day);
  const spec = SCENARIO_PERSONAL_ABILITIES.find((a) => a.id === params.abilityId);
  if (!spec) return { ok: false, reason: "알 수 없는 개인 능력입니다." };

  const left = hydrated.abilityCharges[spec.id] ?? 0;
  if (left <= 0) {
    return { ok: false, reason: `오늘 [${spec.name}] 개인 능력 사용 횟수를 모두 소진했습니다.` };
  }

  return {
    ok: true,
    nextState: {
      ...hydrated,
      abilityCharges: {
        ...hydrated.abilityCharges,
        [spec.id]: left - 1,
      },
      sprintBoostActive: spec.id === "SPRINT" ? true : hydrated.sprintBoostActive,
    },
    meritGain: spec.meritGain,
    tacticPointsGain: spec.tacticPointsGain,
    reserveTroopsGain: spec.reserveTroopsGain,
    note: `⚡ 난세의 봉화 [${spec.name}] 발동! (${spec.summary})`,
  };
}
