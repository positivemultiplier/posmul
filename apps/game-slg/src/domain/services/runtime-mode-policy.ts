import type { SeasonConfig } from "../entities/game-models";
import type { SeasonFactionId, SeasonRoleId } from "./season-macro-policy";

/** 실서버 DEV 테스트 샌드박스 배속 프리셋 (dev-harness.actions.ts와 동일 SSOT) */
export const SERVER_DEV_SPEED_PRESETS = [1, 5, 10, 30] as const;
export type ServerDevSpeedPreset = (typeof SERVER_DEV_SPEED_PRESETS)[number];

export type RuntimeEngineMode = "SERVER_DEV" | "SERVER_LIVE" | "GUEST_LOCAL";

export interface RuntimeModeBadgeInfo {
  readonly mode: RuntimeEngineMode;
  readonly label: string;
  readonly shortLabel: string;
  readonly tone: "emerald" | "sky" | "amber";
  readonly tooltip: string;
}

export interface QuickDevTestJoinPayload {
  readonly nickname: string;
  readonly loungeFaction: SeasonFactionId;
  readonly loungeRole: SeasonRoleId;
  readonly starterGeneralCode: string;
}

/**
 * 실서버 권위 엔진의 유효 배속 단일 출처(SSOT):
 * - 정식 라이브 시즌(`isTestSandbox === false`)은 공정성을 위해 무조건 1× 고정
 * - 개발·테스트 샌드박스 시즌(`isTestSandbox !== false`)은 시즌 설정 배속(1~30×)을 실제 행군·대기열·자원 생산에 적용
 */
export function resolveEffectiveServerSpeedMultiplier(
  season: Pick<SeasonConfig, "speedMultiplier" | "isTestSandbox"> | null | undefined
): number {
  if (!season) return 1;
  if (season.isTestSandbox === false) return 1;
  const raw = Number(season.speedMultiplier);
  if (!Number.isFinite(raw) || raw < 1) return 1;
  return Math.min(30, Math.max(1, Math.round(raw)));
}

/**
 * 상단 HUD 실서버/게스트 구분 배지 단일 출처(SSOT)
 */
export function resolveRuntimeModeBadge(params: {
  readonly isGuestPreview: boolean;
  readonly isAuthenticated: boolean;
  readonly isTestSandbox?: boolean;
  readonly speedMultiplier?: number;
}): RuntimeModeBadgeInfo {
  if (params.isGuestPreview) {
    return {
      mode: "GUEST_LOCAL",
      label: "로컬 체험(동결)",
      shortLabel: "로컬 체험",
      tone: "amber",
      tooltip:
        "브라우저 로컬 게스트 엔진(신규 기능 동결)입니다. 실제 밸런스·전투 검증은 실서버 DEV 모드를 사용하세요.",
    };
  }

  const effectiveSpeed = resolveEffectiveServerSpeedMultiplier({
    isTestSandbox: params.isTestSandbox,
    speedMultiplier: params.speedMultiplier ?? 1,
  });

  if (params.isTestSandbox === false) {
    return {
      mode: "SERVER_LIVE",
      label: "실서버 LIVE",
      shortLabel: "실서버",
      tone: "sky",
      tooltip: params.isAuthenticated
        ? "실서버 단일 권위 엔진(Supabase DB) · 정식 시즌 1× 공정 모드"
        : "실서버 단일 권위 엔진(미로그인 관전 중) · 1클릭 DEV 입장 또는 로그인으로 참전하세요.",
    };
  }

  return {
    mode: "SERVER_DEV",
    label: effectiveSpeed > 1 ? `실서버 DEV · ${effectiveSpeed}×` : "실서버 DEV",
    shortLabel: "실서버 DEV",
    tone: "emerald",
    tooltip: params.isAuthenticated
      ? `실서버 단일 권위 엔진(Supabase DB) · DEV 테스트 샌드박스(${effectiveSpeed}× 배속 지원)`
      : "실서버 DEV 테스트 샌드박스(관전 중) · 상단 '1클릭 실서버 DEV 입장'으로 즉시 참전할 수 있습니다.",
  };
}

/**
 * 1클릭 실서버 DEV 테스트 진입용 기본 군주 생성 페이로드
 */
export function buildQuickDevTestJoinPayload(nowMs: number = Date.now()): QuickDevTestJoinPayload {
  const suffix = String(Math.abs(Math.floor(nowMs)) % 10000).padStart(4, "0");
  return {
    nickname: `DEV군주_${suffix}`,
    loungeFaction: "SHU",
    loungeRole: "ENGINEER",
    starterGeneralCode: "ZHAO_YUN",
  };
}

/**
 * 실서버 타일 도로 전환/해제 검증 단일 출처(SSOT)
 * - 본인 소유 + 비성채 + 본인 2×2 주성 부지 외 일반 토지만 전환 가능
 */
export function validateTileRoadToggle(params: {
  readonly tile: {
    readonly q: number;
    readonly r: number;
    readonly ownerPlayerId: string | null;
    readonly cityId: string | null;
    readonly isRoad?: boolean;
  } | null;
  readonly playerId: string;
  readonly playerHomeQ: number;
  readonly playerHomeR: number;
  readonly nextIsRoad: boolean;
}): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  const { tile, playerId, playerHomeQ, playerHomeR, nextIsRoad } = params;
  if (!tile) {
    return { ok: false, reason: "선택한 좌표의 타일을 찾을 수 없습니다." };
  }
  if (tile.ownerPlayerId !== playerId) {
    return { ok: false, reason: "본인이 점령한 영토만 도로로 전환하거나 해제할 수 있습니다." };
  }
  if (tile.cityId) {
    return { ok: false, reason: "성채 타일은 도로로 전환할 수 없습니다." };
  }
  const inHomeFootprint =
    tile.q >= playerHomeQ &&
    tile.q <= playerHomeQ + 1 &&
    tile.r >= playerHomeR &&
    tile.r <= playerHomeR + 1;
  if (inHomeFootprint) {
    return { ok: false, reason: "본성 2×2 부지는 도로로 전환할 수 없습니다." };
  }
  if (Boolean(tile.isRoad) === nextIsRoad) {
    return {
      ok: false,
      reason: nextIsRoad ? "이미 도로로 지정된 타일입니다." : "이미 일반 자원지 상태입니다.",
    };
  }
  return { ok: true };
}
