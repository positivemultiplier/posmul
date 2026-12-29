/**
 * PosMul Game-SLG — DEV / QA 테스트 옵션 단일 출처 (Single Source of Truth)
 * - 기본값은 100% 실제 서비스 규칙(1x 속도 · 실제 체력 소모/회복 · 실제 점령 시간)입니다.
 * - 개발 및 QA 검증 시 DEV 통합 테스트실(DevTestSuiteDrawer)에서 배속/치트를 켜고
 *   버튼 하나로 언제든 실제 기본값으로 복원할 수 있습니다.
 */

export const DEV_TEST_OPTIONS_STORAGE_KEY = "posmul_slg_dev_test_options_v1";

export type DevMarchSpeedMultiplier = 1 | 5 | 20 | 100;
export type DevStaminaRecoveryMultiplier = 1 | 5 | 20 | 60;
export type DevResourceRateMultiplier = 1 | 5 | 20 | 100;
export type DevBattleDurationSec = 1 | 4 | 10 | 20;
export type DevMinOutboundSec = 0 | 2 | 3 | 5;

export interface SlgDevTestOptions {
  /** 행군 속도 배율 (1 = 실제 기본, 5, 20, 100 = 초고속) */
  readonly marchSpeedMultiplier: DevMarchSpeedMultiplier;
  /** 체력 회복 속도 배율 (1 = 실제 기본 분당 +30, 5, 20, 60) */
  readonly staminaRecoveryMultiplier: DevStaminaRecoveryMultiplier;
  /** 무한 체력 (false = 실제 기본, true = 출진·탐방 체력 소모 0) */
  readonly infiniteStamina: boolean;
  /** 토지 점령 카운트다운 즉시 완료 (false = 실제 기본, true = 1초 완료) */
  readonly instantCapture: boolean;
  /** 자원 생산 속도 배율 (1 = 실제 기본, 5, 20, 100) */
  readonly resourceRateMultiplier: DevResourceRateMultiplier;
  /** 쌍검 교전 연출 시간(초) (4 = 기본 쾌속 4초, 1/10/20 선택 가능) */
  readonly battleDurationSec: DevBattleDurationSec;
  /** 출진(갈 때) 최소 화면 표시 시간(초) (3 = 기본 3초 보장, 0 = 최소시간 없음) */
  readonly minOutboundSec: DevMinOutboundSec;
  /** 귀환(올 때) 속도도 행군 배속과 동일하게 통일 적용 (true = 기본 통일) */
  readonly syncReturnSpeed: boolean;
}

/** 100% 실제 서비스 규칙 기본값 */
export const DEFAULT_DEV_TEST_OPTIONS: SlgDevTestOptions = {
  marchSpeedMultiplier: 1,
  staminaRecoveryMultiplier: 1,
  infiniteStamina: false,
  instantCapture: false,
  resourceRateMultiplier: 1,
  battleDurationSec: 4,
  minOutboundSec: 3,
  syncReturnSpeed: true,
};

/** 1클릭 쾌속 QA 테스트 프리셋 (갈 때 최소 2초 보장 + 1초 교전 + 귀환 배속 통일) */
export const FAST_QA_DEV_TEST_OPTIONS: SlgDevTestOptions = {
  marchSpeedMultiplier: 100,
  staminaRecoveryMultiplier: 60,
  infiniteStamina: true,
  instantCapture: true,
  resourceRateMultiplier: 20,
  battleDurationSec: 1,
  minOutboundSec: 2,
  syncReturnSpeed: true,
};

const ALLOWED_MARCH_SPEEDS: readonly DevMarchSpeedMultiplier[] = [1, 5, 20, 100];
const ALLOWED_STAMINA_SPEEDS: readonly DevStaminaRecoveryMultiplier[] = [1, 5, 20, 60];
const ALLOWED_RESOURCE_SPEEDS: readonly DevResourceRateMultiplier[] = [1, 5, 20, 100];
const ALLOWED_BATTLE_DURATIONS: readonly DevBattleDurationSec[] = [1, 4, 10, 20];
const ALLOWED_MIN_OUTBOUND_SECS: readonly DevMinOutboundSec[] = [0, 2, 3, 5];

export function sanitizeDevTestOptions(raw: unknown): SlgDevTestOptions {
  if (!raw || typeof raw !== "object") return DEFAULT_DEV_TEST_OPTIONS;
  const obj = raw as Record<string, unknown>;
  const marchRaw = Number(obj.marchSpeedMultiplier);
  const staminaRaw = Number(obj.staminaRecoveryMultiplier);
  const resourceRaw = Number(obj.resourceRateMultiplier);
  const battleRaw = Number(obj.battleDurationSec);
  const minOutRaw = Number(obj.minOutboundSec);
  return {
    marchSpeedMultiplier: (ALLOWED_MARCH_SPEEDS.includes(marchRaw as DevMarchSpeedMultiplier)
      ? marchRaw
      : 1) as DevMarchSpeedMultiplier,
    staminaRecoveryMultiplier: (ALLOWED_STAMINA_SPEEDS.includes(
      staminaRaw as DevStaminaRecoveryMultiplier
    )
      ? staminaRaw
      : 1) as DevStaminaRecoveryMultiplier,
    infiniteStamina: obj.infiniteStamina === true,
    instantCapture: obj.instantCapture === true,
    resourceRateMultiplier: (ALLOWED_RESOURCE_SPEEDS.includes(
      resourceRaw as DevResourceRateMultiplier
    )
      ? resourceRaw
      : 1) as DevResourceRateMultiplier,
    battleDurationSec: (ALLOWED_BATTLE_DURATIONS.includes(battleRaw as DevBattleDurationSec)
      ? battleRaw
      : DEFAULT_DEV_TEST_OPTIONS.battleDurationSec) as DevBattleDurationSec,
    minOutboundSec: (ALLOWED_MIN_OUTBOUND_SECS.includes(minOutRaw as DevMinOutboundSec)
      ? minOutRaw
      : DEFAULT_DEV_TEST_OPTIONS.minOutboundSec) as DevMinOutboundSec,
    syncReturnSpeed: obj.syncReturnSpeed === false ? false : true,
  };
}

export function loadDevTestOptionsFromStorage(): SlgDevTestOptions {
  if (typeof window === "undefined") return DEFAULT_DEV_TEST_OPTIONS;
  try {
    const raw = window.localStorage.getItem(DEV_TEST_OPTIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_DEV_TEST_OPTIONS;
    return sanitizeDevTestOptions(JSON.parse(raw));
  } catch {
    return DEFAULT_DEV_TEST_OPTIONS;
  }
}

export function saveDevTestOptionsToStorage(opts: SlgDevTestOptions): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEV_TEST_OPTIONS_STORAGE_KEY, JSON.stringify(opts));
  } catch {
    // ignore storage quota errors
  }
}

/** 실제 기본값에서 하나라도 변경되었는지 여부 */
export function isAnyDevTestOptionActive(opts: SlgDevTestOptions): boolean {
  return (
    opts.marchSpeedMultiplier !== DEFAULT_DEV_TEST_OPTIONS.marchSpeedMultiplier ||
    opts.staminaRecoveryMultiplier !== DEFAULT_DEV_TEST_OPTIONS.staminaRecoveryMultiplier ||
    opts.infiniteStamina !== DEFAULT_DEV_TEST_OPTIONS.infiniteStamina ||
    opts.instantCapture !== DEFAULT_DEV_TEST_OPTIONS.instantCapture ||
    opts.resourceRateMultiplier !== DEFAULT_DEV_TEST_OPTIONS.resourceRateMultiplier ||
    opts.battleDurationSec !== DEFAULT_DEV_TEST_OPTIONS.battleDurationSec ||
    opts.minOutboundSec !== DEFAULT_DEV_TEST_OPTIONS.minOutboundSec ||
    opts.syncReturnSpeed !== DEFAULT_DEV_TEST_OPTIONS.syncReturnSpeed
  );
}

/** 활성화된 DEV 테스트 옵션 요약 배지 텍스트 (실제 기본이면 null) */
export function formatActiveDevTestBadge(opts: SlgDevTestOptions): string | null {
  const tags: string[] = [];
  if (opts.marchSpeedMultiplier >= 100) tags.push("행군즉시");
  else if (opts.marchSpeedMultiplier > 1) tags.push(`행군${opts.marchSpeedMultiplier}×`);
  if (opts.infiniteStamina) tags.push("체력∞");
  else if (opts.staminaRecoveryMultiplier > 1) tags.push(`회복${opts.staminaRecoveryMultiplier}×`);
  if (opts.instantCapture) tags.push("즉시점령");
  if (opts.resourceRateMultiplier > 1) tags.push(`자원${opts.resourceRateMultiplier}×`);
  if (opts.battleDurationSec !== DEFAULT_DEV_TEST_OPTIONS.battleDurationSec) {
    tags.push(`교전${opts.battleDurationSec}초`);
  }
  if (opts.minOutboundSec !== DEFAULT_DEV_TEST_OPTIONS.minOutboundSec) {
    tags.push(opts.minOutboundSec === 0 ? "출진즉시" : `출진≥${opts.minOutboundSec}초`);
  }
  if (!opts.syncReturnSpeed) tags.push("귀환1×");
  if (tags.length === 0) return null;
  return `DEV · ${tags.join(" · ")}`;
}
