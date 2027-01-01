/**
 * 《삼국지: 천하결전》 MOD-12 개인 계책 5종 일일 충전 · 직업 보너스 도메인 정책 (SSOT)
 * - 외부 의존성 0 (순수 함수)
 * - 서버 액션(cheonha-mod12.actions.ts)과 클라이언트 UI가 동일 규칙을 공유한다.
 */

import {
  PERSONAL_STRATAGEMS,
  type PersonalStratagemId,
  type SlgProfessionId,
} from "./pioneering-rules";

export type PersonalStratagemChargeMap = Readonly<Record<PersonalStratagemId, number>>;

export interface PersonalStratagemServerState {
  readonly dayKey: string;
  readonly charges: PersonalStratagemChargeMap;
  readonly chargeBoostActive?: boolean;
}

export const DEFAULT_PERSONAL_STRATAGEM_CHARGES: PersonalStratagemChargeMap = {
  SPY: 3,
  CHARGE: 2,
  RAPID_RECRUIT: 2,
  HARVEST: 2,
  REINFORCE: 2,
};

/**
 * UTC 일자 키(YYYY-MM-DD)가 바뀌면 5종 개인 계책 횟수를 일일 최대치로 초기화한다.
 */
export function computePersonalStratagemCharges(params: {
  readonly stored?: Partial<PersonalStratagemServerState> | null;
  readonly todayKey: string;
}): PersonalStratagemChargeMap {
  const { stored, todayKey } = params;
  if (!stored || stored.dayKey !== todayKey || !stored.charges) {
    return { ...DEFAULT_PERSONAL_STRATAGEM_CHARGES };
  }
  return {
    SPY: clampCharge("SPY", stored.charges.SPY),
    CHARGE: clampCharge("CHARGE", stored.charges.CHARGE),
    RAPID_RECRUIT: clampCharge("RAPID_RECRUIT", stored.charges.RAPID_RECRUIT),
    HARVEST: clampCharge("HARVEST", stored.charges.HARVEST),
    REINFORCE: clampCharge("REINFORCE", stored.charges.REINFORCE),
  };
}

function clampCharge(id: PersonalStratagemId, raw: unknown): number {
  const spec = PERSONAL_STRATAGEMS.find((s) => s.id === id);
  const max = spec?.maxDailyCharges ?? 2;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return max;
  return Math.max(0, Math.min(max, Math.floor(raw)));
}

export interface PersonalStratagemUseOutcome {
  readonly ok: true;
  readonly nextCharges: PersonalStratagemChargeMap;
  readonly resourceEachGain: number;
  readonly reserveTroopsGain: number;
  readonly primarySquadTroopsGain: number;
  readonly activateChargeBoost: boolean;
  readonly note: string;
}

/**
 * 개인 계책 5종 실행 판정 및 직업 보너스 계산 (순수 함수).
 */
export function evaluatePersonalStratagemUse(params: {
  readonly stratagemId: PersonalStratagemId;
  readonly professionId: SlgProfessionId | null;
  readonly currentCharges: PersonalStratagemChargeMap;
}): PersonalStratagemUseOutcome | { readonly ok: false; readonly reason: string } {
  const { stratagemId, professionId, currentCharges } = params;
  const left = currentCharges[stratagemId] ?? 0;
  if (left <= 0) {
    return { ok: false, reason: "오늘 해당 개인 계책 사용 횟수를 모두 소진했습니다." };
  }

  const nextCharges: PersonalStratagemChargeMap = {
    ...currentCharges,
    [stratagemId]: Math.max(0, left - 1),
  };

  if (stratagemId === "HARVEST") {
    const gain = professionId === "LOGISTICS" ? 1500 : 1200;
    return {
      ok: true,
      nextCharges,
      resourceEachGain: gain,
      reserveTroopsGain: 0,
      primarySquadTroopsGain: 0,
      activateChargeBoost: false,
      note: `🌾 풍작 발동! 4자원 각 +${gain.toLocaleString()} 즉시 획득`,
    };
  }

  if (stratagemId === "RAPID_RECRUIT") {
    const gain = professionId === "VANGUARD" ? 1875 : 1500;
    return {
      ok: true,
      nextCharges,
      resourceEachGain: 0,
      reserveTroopsGain: gain,
      primarySquadTroopsGain: 0,
      activateChargeBoost: false,
      note: `🪖 긴급 징병 발동! 예비병 +${gain.toLocaleString()} 즉시 충원`,
    };
  }

  if (stratagemId === "REINFORCE") {
    const gain = professionId === "HEALER" ? 650 : 500;
    return {
      ok: true,
      nextCharges,
      resourceEachGain: 0,
      reserveTroopsGain: 0,
      primarySquadTroopsGain: gain,
      activateChargeBoost: false,
      note: `🛡️ 모병 발동! 제1부대 병력 +${gain.toLocaleString()} 즉시 보충`,
    };
  }

  if (stratagemId === "CHARGE") {
    const pct = professionId === "RANGER" ? 55 : 40;
    return {
      ok: true,
      nextCharges,
      resourceEachGain: 0,
      reserveTroopsGain: 0,
      primarySquadTroopsGain: 0,
      activateChargeBoost: true,
      note: `⚡ 돌진 발동! 다음 출진/점령 행군 속도 +${pct}% 가속`,
    };
  }

  const spyBonus = professionId === "STRATEGIST" ? " (기좌 정찰 특화)" : "";
  return {
    ok: true,
    nextCharges,
    resourceEachGain: 0,
    reserveTroopsGain: 0,
    primarySquadTroopsGain: 0,
    activateChargeBoost: false,
    note: `🕵️ 첩자 파견 완료! 무료 즉시 정찰 실행${spyBonus}`,
  };
}
