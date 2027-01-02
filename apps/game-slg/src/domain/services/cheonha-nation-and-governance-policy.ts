/**
 * MOD-43: 《삼국지: 천하결전》 기초 가이드 Batch B
 * - 「동맹 건국 방법」: 서버 최대 9국 상한 · 국도 내구/수용 +60%(일반 40%) · 10레벨+(T1/T2) 국도 천도(쿨 48h) · S1 건국 축제 보상
 * - 「동맹 콘텐츠와 혜택」: 성주 임명 · 성지 군단 컨트롤(편입/추방/해산/파견) · 천호 봉읍 차등 · 동맹원 직업 지원 3종(청낭 단약 증정[가입 12h 후] / 병참 군둔 채굴 / 신행 은신)
 * - 저장 경로: vertical_game.players.buildings_json.alliance_governance
 * - 100% 결정론적 순수 TypeScript (Zero Mock)
 */

import { getKstDayKey } from "./cheonha-yanwu-and-merit-shop-policy";

export const MAX_SERVER_NATIONS = 9;
export const CAPITAL_CITY_BONUS_PCT = 60;
export const NORMAL_CITY_BONUS_PCT = 40;
export const CAPITAL_RELOCATION_COOLDOWN_MS = 48 * 60 * 60 * 1000;
export const QINGNANG_GIFT_MIN_ALLIANCE_HOURS = 12;
export const THOUSAND_FIEF_UPGRADE_GOLD_COST = 1_500;
export const THOUSAND_FIEF_BONUS_PCT = 30;

export const NATION_FESTIVAL_REWARDS = {
  gold: 15_000,
  tacticPoints: 500,
  meritPoints: 300,
} as const;

export type CityLegionCommandType = "ENLIST" | "DISMISS" | "DISBAND" | "DISPATCH";
export type AllianceProfessionSupportType = "QINGNANG_PILL" | "SIKONG_MINE" | "SHENXING_STEALTH";

export interface CityGovernorRecord {
  readonly cityId: string;
  readonly cityName: string;
  readonly governorName: string;
  readonly appointedAtMs: number;
  readonly legionSquads: ReadonlyArray<string>;
  readonly lastDispatchNote: string | null;
}

export interface AllianceGovernanceServerState {
  readonly capitalCityId: string | null;
  readonly capitalCityName: string | null;
  readonly lastCapitalRelocateAtMs: number | null;
  readonly nationFestivalClaimed: boolean;
  readonly fiefTier: "NORMAL" | "THOUSAND_HOUSEHOLD";
  readonly governors: Readonly<Record<string, CityGovernorRecord>>;
  readonly dayKey: string;
  readonly dailySupportUsed: ReadonlyArray<AllianceProfessionSupportType>;
  readonly totalSupportsCast: number;
}

export function hydrateAllianceGovernanceState(
  raw: unknown,
  nowMs: number = Date.now()
): AllianceGovernanceServerState {
  const today = getKstDayKey(nowMs);
  if (!raw || typeof raw !== "object") {
    return {
      capitalCityId: null,
      capitalCityName: null,
      lastCapitalRelocateAtMs: null,
      nationFestivalClaimed: false,
      fiefTier: "NORMAL",
      governors: {},
      dayKey: today,
      dailySupportUsed: [],
      totalSupportsCast: 0,
    };
  }
  const r = raw as Record<string, unknown>;
  const sameDay = r.dayKey === today;
  const validSupports = new Set<AllianceProfessionSupportType>([
    "QINGNANG_PILL",
    "SIKONG_MINE",
    "SHENXING_STEALTH",
  ]);
  const dailySupportUsed =
    sameDay && Array.isArray(r.dailySupportUsed)
      ? (r.dailySupportUsed.filter(
          (s): s is AllianceProfessionSupportType =>
            typeof s === "string" && validSupports.has(s as AllianceProfessionSupportType)
        ) as AllianceProfessionSupportType[])
      : [];

  const rawGovs =
    r.governors && typeof r.governors === "object" ? (r.governors as Record<string, unknown>) : {};
  const governors: Record<string, CityGovernorRecord> = {};
  for (const [k, v] of Object.entries(rawGovs)) {
    if (!v || typeof v !== "object") continue;
    const g = v as Record<string, unknown>;
    if (typeof g.cityId !== "string" || typeof g.governorName !== "string") continue;
    governors[k] = {
      cityId: g.cityId,
      cityName: typeof g.cityName === "string" ? g.cityName : g.cityId,
      governorName: g.governorName,
      appointedAtMs: Number.isFinite(Number(g.appointedAtMs)) ? Number(g.appointedAtMs) : nowMs,
      legionSquads: Array.isArray(g.legionSquads)
        ? g.legionSquads.filter((x): x is string => typeof x === "string").slice(0, 10)
        : [],
      lastDispatchNote: typeof g.lastDispatchNote === "string" ? g.lastDispatchNote : null,
    };
  }

  return {
    capitalCityId: typeof r.capitalCityId === "string" ? r.capitalCityId : null,
    capitalCityName: typeof r.capitalCityName === "string" ? r.capitalCityName : null,
    lastCapitalRelocateAtMs: Number.isFinite(Number(r.lastCapitalRelocateAtMs))
      ? Number(r.lastCapitalRelocateAtMs)
      : null,
    nationFestivalClaimed: Boolean(r.nationFestivalClaimed),
    fiefTier: r.fiefTier === "THOUSAND_HOUSEHOLD" ? "THOUSAND_HOUSEHOLD" : "NORMAL",
    governors,
    dayKey: today,
    dailySupportUsed,
    totalSupportsCast: Number.isFinite(Number(r.totalSupportsCast))
      ? Math.max(0, Math.floor(Number(r.totalSupportsCast)))
      : 0,
  };
}

export function evaluateRelocateNationCapital(params: {
  readonly state: AllianceGovernanceServerState;
  readonly nationFounded: boolean;
  readonly activeServerNationsCount: number;
  readonly targetCityId: string;
  readonly targetCityName: string;
  readonly targetCityTier: number;
  readonly nowMs: number;
}):
  | { readonly ok: true; readonly nextState: AllianceGovernanceServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const { state, nationFounded, activeServerNationsCount, targetCityId, targetCityName, targetCityTier, nowMs } = params;
  if (!nationFounded) {
    return { ok: false, reason: "건국을 선포한 동맹만 국도 지정 및 천도를 진행할 수 있습니다." };
  }
  if (activeServerNationsCount > MAX_SERVER_NATIONS) {
    return { ok: false, reason: `서버 최대 건국 상한(${MAX_SERVER_NATIONS}국)에 도달했습니다.` };
  }
  if (targetCityTier > 2) {
    return { ok: false, reason: "국도 천도는 10레벨 이상 주부급(T1·T2) 성지로만 가능합니다." };
  }
  if (state.capitalCityId === targetCityId) {
    return { ok: false, reason: `${targetCityName}은(는) 이미 현재 국도입니다.` };
  }
  if (
    state.lastCapitalRelocateAtMs &&
    nowMs - state.lastCapitalRelocateAtMs < CAPITAL_RELOCATION_COOLDOWN_MS
  ) {
    const remHours = Math.ceil(
      (CAPITAL_RELOCATION_COOLDOWN_MS - (nowMs - state.lastCapitalRelocateAtMs)) / 3_600_000
    );
    return { ok: false, reason: `국도 천도 쿨타임 진행 중입니다 (${remHours}시간 남음, 기본 48시간).` };
  }

  return {
    ok: true,
    nextState: {
      ...state,
      capitalCityId: targetCityId,
      capitalCityName: targetCityName,
      lastCapitalRelocateAtMs: nowMs,
    },
    note: `🏛️ 국도를 [${targetCityName}]으로 천도했습니다! 국도 내구·수용 +${CAPITAL_CITY_BONUS_PCT}% 적용 (일반 성지 +${NORMAL_CITY_BONUS_PCT}%)`,
  };
}

export function evaluateClaimNationFestivalReward(params: {
  readonly state: AllianceGovernanceServerState;
  readonly nationFounded: boolean;
}):
  | {
      readonly ok: true;
      readonly nextState: AllianceGovernanceServerState;
      readonly rewards: typeof NATION_FESTIVAL_REWARDS;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (!params.nationFounded) {
    return { ok: false, reason: "동맹 건국 완료 후 S1 건국 축제 보상을 수령할 수 있습니다." };
  }
  if (params.state.nationFestivalClaimed) {
    return { ok: false, reason: "S1 건국 축제 이벤트 보상은 이미 수령했습니다." };
  }
  return {
    ok: true,
    nextState: {
      ...params.state,
      nationFestivalClaimed: true,
    },
    rewards: NATION_FESTIVAL_REWARDS,
    note: `🎉 [S1 건국 축제] 동전 +${NATION_FESTIVAL_REWARDS.gold.toLocaleString()} · 구현령(전법점) +${NATION_FESTIVAL_REWARDS.tacticPoints} · 전공 +${NATION_FESTIVAL_REWARDS.meritPoints} 수령!`,
  };
}

export function evaluateAppointCityGovernor(params: {
  readonly state: AllianceGovernanceServerState;
  readonly cityId: string;
  readonly cityName: string;
  readonly governorName: string;
  readonly nowMs: number;
}):
  | { readonly ok: true; readonly nextState: AllianceGovernanceServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const cleanName = params.governorName.trim().slice(0, 20);
  if (!cleanName) return { ok: false, reason: "임명할 성주 이름을 입력해 주세요." };
  const prev = params.state.governors[params.cityId];
  const record: CityGovernorRecord = {
    cityId: params.cityId,
    cityName: params.cityName,
    governorName: cleanName,
    appointedAtMs: params.nowMs,
    legionSquads: prev?.legionSquads ?? [],
    lastDispatchNote: prev?.lastDispatchNote ?? null,
  };
  return {
    ok: true,
    nextState: {
      ...params.state,
      governors: {
        ...params.state.governors,
        [params.cityId]: record,
      },
    },
    note: `👑 [${params.cityName}] 성주로 [${cleanName}] 군주를 임명했습니다.`,
  };
}

export function evaluateCityLegionCommand(params: {
  readonly state: AllianceGovernanceServerState;
  readonly cityId: string;
  readonly cityName: string;
  readonly command: CityLegionCommandType;
  readonly squadLabel: string;
}):
  | { readonly ok: true; readonly nextState: AllianceGovernanceServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const existing = params.state.governors[params.cityId];
  if (!existing) {
    return { ok: false, reason: "먼저 해당 성지의 성주를 임명해야 성지 군단을 지휘할 수 있습니다." };
  }
  const label = params.squadLabel.trim().slice(0, 24) || "위탁 정예부대";
  let nextSquads = [...existing.legionSquads];
  let note = "";

  if (params.command === "ENLIST") {
    if (nextSquads.length >= 10) {
      return { ok: false, reason: "성지 군단은 최대 10부대까지 편입할 수 있습니다." };
    }
    if (!nextSquads.includes(label)) nextSquads.push(label);
    note = `⚔️ [${params.cityName}] 성지 군단에 [${label}] 편입 완료 (${nextSquads.length}/10부대)`;
  } else if (params.command === "DISMISS") {
    nextSquads = nextSquads.filter((s) => s !== label);
    note = `📤 [${params.cityName}] 성지 군단에서 [${label}] 추방 완료 (${nextSquads.length}/10부대)`;
  } else if (params.command === "DISBAND") {
    nextSquads = [];
    note = `🏳️ [${params.cityName}] 성지 군단 전체 해산 완료 (위탁 부대 전원 복귀)`;
  } else {
    if (nextSquads.length === 0) {
      return { ok: false, reason: "파견할 성지 군단 부대가 없습니다. 먼저 부대를 편입해 주세요." };
    }
    note = `🚀 [${params.cityName}] 성주 [${existing.governorName}] 지휘 하에 군단 ${nextSquads.length}부대 전선 파견!`;
  }

  return {
    ok: true,
    nextState: {
      ...params.state,
      governors: {
        ...params.state.governors,
        [params.cityId]: {
          ...existing,
          legionSquads: nextSquads,
          lastDispatchNote: note,
        },
      },
    },
    note,
  };
}

export function evaluateUpgradeThousandFief(params: {
  readonly state: AllianceGovernanceServerState;
  readonly ownedCitiesCount: number;
  readonly currentGold: number;
}):
  | { readonly ok: true; readonly nextState: AllianceGovernanceServerState; readonly goldCost: number; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  if (params.state.fiefTier === "THOUSAND_HOUSEHOLD") {
    return { ok: false, reason: "이미 천호 봉읍(千戶 封邑)으로 승격되어 있습니다." };
  }
  if (params.ownedCitiesCount < 1) {
    return { ok: false, reason: "천호 봉읍 승격에는 동맹 점령 성지 1곳 이상이 필요합니다." };
  }
  if (params.currentGold < THOUSAND_FIEF_UPGRADE_GOLD_COST) {
    return {
      ok: false,
      reason: `천호 봉읍 승격 동전이 부족합니다 (필요 ${THOUSAND_FIEF_UPGRADE_GOLD_COST.toLocaleString()}).`,
    };
  }
  return {
    ok: true,
    goldCost: THOUSAND_FIEF_UPGRADE_GOLD_COST,
    nextState: {
      ...params.state,
      fiefTier: "THOUSAND_HOUSEHOLD",
    },
    note: `🏯 천호 봉읍(千戶 封邑) 승격 완료! 일일 동맹 봉록·자원 보급 +${THOUSAND_FIEF_BONUS_PCT}% 적용`,
  };
}

export function evaluateAllianceProfessionSupport(params: {
  readonly state: AllianceGovernanceServerState;
  readonly supportType: AllianceProfessionSupportType;
  readonly allianceJoinedHours: number;
}):
  | {
      readonly ok: true;
      readonly nextState: AllianceGovernanceServerState;
      readonly bonusFood: number;
      readonly bonusMerit: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  const { state, supportType, allianceJoinedHours } = params;
  if (state.dailySupportUsed.includes(supportType)) {
    return { ok: false, reason: "해당 동맹원 직업 스킬 지원은 오늘 이미 실행했습니다." };
  }
  if (supportType === "QINGNANG_PILL" && allianceJoinedHours < QINGNANG_GIFT_MIN_ALLIANCE_HOURS) {
    return {
      ok: false,
      reason: `청낭 단약 증정은 동맹 가입 ${QINGNANG_GIFT_MIN_ALLIANCE_HOURS}시간 후부터 이용할 수 있습니다.`,
    };
  }

  let bonusFood = 0;
  let bonusMerit = 120;
  let note = "";

  if (supportType === "QINGNANG_PILL") {
    bonusMerit = 150;
    note = "💊 [청낭 · 단약 증정 & 응급처치] 맹우에게 정품 오미자·응급처치 지원 완료 (전공 +150)";
  } else if (supportType === "SIKONG_MINE") {
    bonusFood = 8_000;
    bonusMerit = 120;
    note = "⛏️ [병참 · 군둔 채굴 지원] 동맹원 자원지 추가 채굴 보급 완료 (군량 +8,000 · 전공 +120)";
  } else {
    bonusMerit = 140;
    note = "🥷 [신행 · 은밀한 행군] 동맹 원정 부대 은신 지원 발동 (전공 +140)";
  }

  return {
    ok: true,
    nextState: {
      ...state,
      dailySupportUsed: [...state.dailySupportUsed, supportType],
      totalSupportsCast: state.totalSupportsCast + 1,
    },
    bonusFood,
    bonusMerit,
    note,
  };
}
