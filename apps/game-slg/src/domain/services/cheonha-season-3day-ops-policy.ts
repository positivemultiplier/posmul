import type { OfficerLogisticsStatus } from "./alliance-role-merc.service";
import {
  createInitialCoreSiegeState,
  createInitialDonationLedger,
  executeCoreCitySiegeAttack,
  type CoreCitySiegeState,
  type DonationPledgeRecord,
  type PersonalSeasonReward,
} from "./siege-donation-ledger.service";

/**
 * MOD-30: 72시간 3일천하 관료 보급·공병 · 핵심성 공성 · 공익 기부 약정 원장 실서버 DB 영속화 정책
 * - buildings_json.season_3day_ops 단일 진실 공급원(SSOT)
 */

export interface Season3DayOpsServerState {
  readonly logistics: OfficerLogisticsStatus;
  readonly coreSiegeState: CoreCitySiegeState;
  readonly donationLedger: ReadonlyArray<DonationPledgeRecord>;
  readonly lastSeasonReward: PersonalSeasonReward | null;
  readonly updatedAtIso: string;
}

export type Season3DayOpsMutationInput =
  | { readonly kind: "TOGGLE_SUPPLY" }
  | { readonly kind: "TOGGLE_ENGINEERS" }
  | {
      readonly kind: "EXECUTE_CORE_SIEGE";
      readonly elapsedHours: number;
      readonly factionAttackBuffPct: number;
      readonly seasonNumber: number;
      readonly seasonCode: string;
      readonly mvpVanguardName: string;
      readonly mvpOfficerName: string;
    }
  | { readonly kind: "RESET_CORE_SIEGE" };

export const DEFAULT_OFFICER_LOGISTICS: OfficerLogisticsStatus = {
  supplyActive: true,
  engineersDeployed: true,
  scoutIntelFresh: false,
  buffCityMaintained: true,
};

export function createDefaultSeason3DayOpsState(nowIso?: string): Season3DayOpsServerState {
  return {
    logistics: { ...DEFAULT_OFFICER_LOGISTICS },
    coreSiegeState: createInitialCoreSiegeState(),
    donationLedger: createInitialDonationLedger(),
    lastSeasonReward: null,
    updatedAtIso: nowIso ?? new Date().toISOString(),
  };
}

export function hydrateSeason3DayOpsState(raw: unknown): Season3DayOpsServerState {
  const fallback = createDefaultSeason3DayOpsState();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fallback;
  }
  const rec = raw as Record<string, unknown>;

  const rawLog =
    rec.logistics && typeof rec.logistics === "object" && !Array.isArray(rec.logistics)
      ? (rec.logistics as Partial<OfficerLogisticsStatus>)
      : null;
  const logistics: OfficerLogisticsStatus = {
    supplyActive:
      typeof rawLog?.supplyActive === "boolean"
        ? rawLog.supplyActive
        : DEFAULT_OFFICER_LOGISTICS.supplyActive,
    engineersDeployed:
      typeof rawLog?.engineersDeployed === "boolean"
        ? rawLog.engineersDeployed
        : DEFAULT_OFFICER_LOGISTICS.engineersDeployed,
    scoutIntelFresh:
      typeof rawLog?.scoutIntelFresh === "boolean"
        ? rawLog.scoutIntelFresh
        : DEFAULT_OFFICER_LOGISTICS.scoutIntelFresh,
    buffCityMaintained:
      typeof rawLog?.buffCityMaintained === "boolean"
        ? rawLog.buffCityMaintained
        : DEFAULT_OFFICER_LOGISTICS.buffCityMaintained,
  };

  const coreSiegeState =
    rec.coreSiegeState &&
    typeof rec.coreSiegeState === "object" &&
    !Array.isArray(rec.coreSiegeState) &&
    typeof (rec.coreSiegeState as Partial<CoreCitySiegeState>).currentDurability === "number"
      ? (rec.coreSiegeState as CoreCitySiegeState)
      : fallback.coreSiegeState;

  const donationLedger =
    Array.isArray(rec.donationLedger) && rec.donationLedger.length > 0
      ? (rec.donationLedger as ReadonlyArray<DonationPledgeRecord>).slice(0, 30)
      : fallback.donationLedger;

  const lastSeasonReward =
    rec.lastSeasonReward &&
    typeof rec.lastSeasonReward === "object" &&
    !Array.isArray(rec.lastSeasonReward)
      ? (rec.lastSeasonReward as PersonalSeasonReward)
      : null;

  return {
    logistics,
    coreSiegeState,
    donationLedger,
    lastSeasonReward,
    updatedAtIso:
      typeof rec.updatedAtIso === "string" && rec.updatedAtIso.length > 0
        ? rec.updatedAtIso
        : fallback.updatedAtIso,
  };
}

export function applySeason3DayOpsMutation(params: {
  readonly state: Season3DayOpsServerState;
  readonly mutation: Season3DayOpsMutationInput;
  readonly nowIso?: string;
}):
  | {
      readonly ok: true;
      readonly nextState: Season3DayOpsServerState;
      readonly note: string;
      readonly toastKind: "ok" | "err";
      readonly capturedNow?: boolean;
    }
  | { readonly ok: false; readonly reason: string } {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { state, mutation } = params;

  if (mutation.kind === "TOGGLE_SUPPLY") {
    const nextVal = !state.logistics.supplyActive;
    return {
      ok: true,
      nextState: {
        ...state,
        logistics: { ...state.logistics, supplyActive: nextVal },
        updatedAtIso: nowIso,
      },
      toastKind: nextVal ? "ok" : "err",
      note: nextVal
        ? "📦 관료 보급선 정상 복구 — 아군 사기·공격력 100% 회복! (실서버 DB 저장)"
        : "⚠️ 보급선 차단됨 — 아군 사기·공격력 -20% 페널티 적용! (실서버 DB 저장)",
    };
  }

  if (mutation.kind === "TOGGLE_ENGINEERS") {
    const nextVal = !state.logistics.engineersDeployed;
    return {
      ok: true,
      nextState: {
        ...state,
        logistics: { ...state.logistics, engineersDeployed: nextVal },
        updatedAtIso: nowIso,
      },
      toastKind: nextVal ? "ok" : "err",
      note: nextVal
        ? "🛠️ 관료 공병대 투입 완료 — 핵심성 성벽 피해 100% 정상화! (실서버 DB 저장)"
        : "⚠️ 공병 미투입 — 성벽 파괴 피해 -70% 페널티 적용! (실서버 DB 저장)",
    };
  }

  if (mutation.kind === "RESET_CORE_SIEGE") {
    return {
      ok: true,
      nextState: {
        ...state,
        coreSiegeState: createInitialCoreSiegeState(),
        lastSeasonReward: null,
        updatedAtIso: nowIso,
      },
      toastKind: "ok",
      note: "🔄 핵심성 공성 상태를 초기화했습니다 (실서버 DB 저장).",
    };
  }

  const res = executeCoreCitySiegeAttack({
    siegeState: state.coreSiegeState,
    elapsedHours: mutation.elapsedHours,
    attackerSide: "BLUE",
    baseSiegePower: 2600,
    logistics: state.logistics,
    factionAttackBuffPct: mutation.factionAttackBuffPct,
    seasonNumber: mutation.seasonNumber,
    seasonCode: mutation.seasonCode,
    mvpVanguardName: mutation.mvpVanguardName,
    mvpOfficerName: mutation.mvpOfficerName,
    nowIso,
  });

  if (!res.ok) {
    return { ok: false, reason: res.reason ?? "핵심성 공성 불가" };
  }

  const nextLedger =
    res.capturedNow && res.confirmedPledge
      ? [res.confirmedPledge, ...state.donationLedger].slice(0, 30)
      : state.donationLedger;

  return {
    ok: true,
    nextState: {
      ...state,
      coreSiegeState: res.nextSiegeState,
      donationLedger: nextLedger,
      lastSeasonReward: res.capturedNow ? res.personalReward : state.lastSeasonReward,
      updatedAtIso: nowIso,
    },
    toastKind: "ok",
    capturedNow: res.capturedNow,
    note:
      res.capturedNow && res.confirmedPledge
        ? `🏆 핵심성 함락! 공익 기부 약정 ₩${res.confirmedPledge.pledgeBudgetKrw.toLocaleString()} 확정 (개인 보상 +${res.personalReward?.pmpReward ?? 0} PMP · 0 PMC)`
        : `⚔️ 적 핵심성 공성 타격 -${res.damageDealt.toLocaleString()} (잔여 내구도 ${res.nextSiegeState.currentDurability.toLocaleString()})`,
  };
}
