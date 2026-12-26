/**
 * 《삼국지: 천하결전》 주성 이전(부지 건설 → 이전) 및 재기(본 지역 / 지역 선택) 도메인 정책 (SSOT)
 *
 * [주성 이전 규칙]
 * - 선택한 타일 및 주변 인접 6칸이 무귀속이거나 본인 점령 토지일 경우 '부지' 건설 가능
 * - 부지 건설 소요 시간: 30분 (시즌 배속 speedMultiplier 반영)
 * - 부지 완공 후 '이전' 지령으로 주성을 부지 위치로 이동
 * - 이전 쿨타임: 24시간 / 부지 건설 쿨타임: 4시간
 *
 * [재기 규칙]
 * - 자원·점령 토지·건물 일체 보존
 * - 재기 쿨타임: 3일 (72시간)
 * - 본 지역: 시작 지역 또는 동맹 창설 지역 내 랜덤 위치(동맹 성지 범위 우선)
 * - 지역 선택: 먼저 동맹에서 탈퇴해야 함, 동일 진영 다른 시작 지역으로 이동 + 시작 지역 변경
 *   + 36시간 '정돈' 상태 진입 (정돈 기간 동안 유저와 전투 시 주는 피해 50% 감소)
 */

import type { HexTileEntity } from "@/domain/entities/game-models";

export const RELOCATION_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24시간
export const PLOT_BUILD_COOLDOWN_MS = 4 * 60 * 60 * 1000; // 4시간
export const PLOT_BUILD_DURATION_MS = 30 * 60 * 1000; // 30분
export const RESURGENCE_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // 3일
export const REORG_STATE_DURATION_MS = 36 * 60 * 60 * 1000; // 36시간 정돈 상태
export const REORG_PVP_DAMAGE_MULTIPLIER = 0.5; // 정돈 기간 유저전 피해 -50%

export type StartRegionId = "BLUE_MID_HOME" | "BLUE_TOP_HOME" | "BLUE_BOT_HOME";

export interface StartRegionSpec {
  readonly id: StartRegionId;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly safeCoords: ReadonlyArray<{ readonly q: number; readonly r: number }>;
}

export const START_REGIONS: ReadonlyArray<StartRegionSpec> = [
  {
    id: "BLUE_MID_HOME",
    name: "익주 성도 평원 (서남 출생주)",
    shortName: "익주 · 서남",
    description: "촉한 본거지 성도 평원 — 양평관 돌파 후 장안·동관·낙양 진격 최적지",
    safeCoords: [
      { q: 24, r: 84 },
      { q: 27, r: 82 },
      { q: 22, r: 78 },
      { q: 28, r: 86 },
    ],
  },
  {
    id: "BLUE_TOP_HOME",
    name: "유주·청주 평원 (북방 출생주)",
    shortName: "유주 · 북방",
    description: "조위 북방 출생주 — 백마진·관도 돌파 후 기주 업성·맹진 진출",
    safeCoords: [
      { q: 60, r: 21 },
      { q: 64, r: 22 },
      { q: 94, r: 36 },
      { q: 56, r: 22 },
    ],
  },
  {
    id: "BLUE_BOT_HOME",
    name: "서주·양주 평원 (강동 출생주)",
    shortName: "서주 · 강동",
    description: "손오 동남 평원 — 유수구·합비진 돌파 후 예주 허창·호로관 공략",
    safeCoords: [
      { q: 95, r: 84 },
      { q: 92, r: 82 },
      { q: 60, r: 98 },
      { q: 90, r: 86 },
    ],
  },
];

export interface ActiveRelocationPlot {
  readonly q: number;
  readonly r: number;
  readonly startedAtMs: number;
  readonly completesAtMs: number;
}

export interface CastleRelocationState {
  readonly homeCoord: { readonly q: number; readonly r: number };
  readonly startRegionId: StartRegionId;
  readonly activePlot: ActiveRelocationPlot | null;
  readonly lastPlotBuiltAtMs: number | null;
  readonly lastRelocationAtMs: number | null;
  readonly lastResurgenceAtMs: number | null;
  /** 지역 선택 재기 시 부여되는 36시간 정돈 상태 종료 시각 */
  readonly reorgUntilMs: number | null;
}

export type ResurgenceMode = "CURRENT_REGION" | "SELECT_REGION";

export function createInitialCastleRelocationState(
  initialHome: { readonly q: number; readonly r: number } = { q: 24, r: 84 }
): CastleRelocationState {
  return {
    homeCoord: { q: initialHome.q, r: initialHome.r },
    startRegionId: "BLUE_MID_HOME",
    activePlot: null,
    lastPlotBuiltAtMs: null,
    lastRelocationAtMs: null,
    lastResurgenceAtMs: null,
    reorgUntilMs: null,
  };
}

/** 시즌 배속을 반영한 부지 건설 소요 시간(ms) — 최소 15초 */
export function getEffectivePlotBuildDurationMs(speedMultiplier = 1): number {
  const mult = Math.max(1, speedMultiplier);
  return Math.max(15_000, Math.round(PLOT_BUILD_DURATION_MS / mult));
}

export function getRemainingCooldownMs(
  lastActionAtMs: number | null,
  cooldownMs: number,
  nowMs: number
): number {
  if (!lastActionAtMs) return 0;
  return Math.max(0, lastActionAtMs + cooldownMs - nowMs);
}

export function isReorgActive(state: CastleRelocationState, nowMs: number): boolean {
  return Boolean(state.reorgUntilMs && state.reorgUntilMs > nowMs);
}

export function getReorgPvpDamageMultiplier(state: CastleRelocationState, nowMs: number): number {
  return isReorgActive(state, nowMs) ? REORG_PVP_DAMAGE_MULTIPLIER : 1.0;
}

export function isPlotReady(plot: ActiveRelocationPlot | null, nowMs: number): boolean {
  return Boolean(plot && nowMs >= plot.completesAtMs);
}

export type PlotCheckTile = Pick<HexTileEntity, "q" | "r" | "terrain" | "ownerPlayerId">;

export function validatePlotSite(params: {
  readonly tile: PlotCheckTile;
  readonly myPlayerId: string;
  readonly state: CastleRelocationState;
  readonly nowMs: number;
  readonly neighborTiles?: ReadonlyArray<PlotCheckTile>;
}): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  const { tile, myPlayerId, state, nowMs, neighborTiles = [] } = params;

  if (tile.terrain === "MOUNTAIN" || tile.terrain === "RIVER") {
    return { ok: false, reason: "산맥이나 강 타일에는 부지를 건설할 수 없습니다." };
  }
  if (tile.q === state.homeCoord.q && tile.r === state.homeCoord.r) {
    return { ok: false, reason: "현재 주성 위치에는 부지를 건설할 수 없습니다." };
  }
  if (tile.ownerPlayerId && tile.ownerPlayerId !== myPlayerId) {
    return { ok: false, reason: "무귀속 토지이거나 본인이 점령한 토지에서만 부지 건설이 가능합니다." };
  }
  const blockedNeighbor = neighborTiles.find(
    (n) => n.ownerPlayerId && n.ownerPlayerId !== myPlayerId
  );
  if (blockedNeighbor) {
    return { ok: false, reason: "인접 6칸 중 타 군주 소유 토지가 있어 부지를 건설할 수 없습니다." };
  }
  const plotCd = getRemainingCooldownMs(state.lastPlotBuiltAtMs, PLOT_BUILD_COOLDOWN_MS, nowMs);
  if (plotCd > 0) {
    return { ok: false, reason: `부지 건설 쿨타임이 ${formatDurationKorean(plotCd)} 남았습니다.` };
  }
  return { ok: true };
}

export function startRelocationPlot(params: {
  readonly state: CastleRelocationState;
  readonly q: number;
  readonly r: number;
  readonly nowMs: number;
  readonly speedMultiplier?: number;
}): CastleRelocationState {
  const dur = getEffectivePlotBuildDurationMs(params.speedMultiplier ?? 1);
  return {
    ...params.state,
    activePlot: {
      q: params.q,
      r: params.r,
      startedAtMs: params.nowMs,
      completesAtMs: params.nowMs + dur,
    },
    lastPlotBuiltAtMs: params.nowMs,
  };
}

export function completePlotImmediately(
  state: CastleRelocationState,
  nowMs: number
): CastleRelocationState {
  if (!state.activePlot) return state;
  return {
    ...state,
    activePlot: {
      ...state.activePlot,
      completesAtMs: nowMs,
    },
  };
}

export function cancelRelocationPlot(state: CastleRelocationState): CastleRelocationState {
  if (!state.activePlot) return state;
  return {
    ...state,
    activePlot: null,
  };
}

export function executeCastleRelocation(params: {
  readonly state: CastleRelocationState;
  readonly nowMs: number;
}):
  | { readonly ok: true; readonly nextState: CastleRelocationState; readonly destination: { readonly q: number; readonly r: number } }
  | { readonly ok: false; readonly reason: string } {
  const { state, nowMs } = params;
  if (!state.activePlot) {
    return { ok: false, reason: "먼저 월드맵 토지에 이전 부지를 건설해야 합니다." };
  }
  if (!isPlotReady(state.activePlot, nowMs)) {
    const rem = state.activePlot.completesAtMs - nowMs;
    return { ok: false, reason: `부지 건설이 완료되지 않았습니다 (${formatDurationKorean(rem)} 남음).` };
  }
  const relocCd = getRemainingCooldownMs(state.lastRelocationAtMs, RELOCATION_COOLDOWN_MS, nowMs);
  if (relocCd > 0) {
    return { ok: false, reason: `이전 쿨타임이 ${formatDurationKorean(relocCd)} 남았습니다.` };
  }
  const dest = { q: state.activePlot.q, r: state.activePlot.r };
  return {
    ok: true,
    destination: dest,
    nextState: {
      ...state,
      homeCoord: dest,
      activePlot: null,
      lastRelocationAtMs: nowMs,
    },
  };
}

export function validateResurgence(params: {
  readonly state: CastleRelocationState;
  readonly mode: ResurgenceMode;
  readonly hasAlliance: boolean;
  readonly targetRegionId?: StartRegionId;
  readonly nowMs: number;
}): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  const { state, mode, hasAlliance, targetRegionId, nowMs } = params;
  const cd = getRemainingCooldownMs(state.lastResurgenceAtMs, RESURGENCE_COOLDOWN_MS, nowMs);
  if (cd > 0) {
    return { ok: false, reason: `재기 쿨타임이 ${formatDurationKorean(cd)} 남았습니다.` };
  }
  if (mode === "SELECT_REGION") {
    if (hasAlliance) {
      return { ok: false, reason: "지역 선택 재기를 하려면 먼저 동맹에서 탈퇴해야 합니다." };
    }
    if (!targetRegionId) {
      return { ok: false, reason: "이전할 시작 지역을 선택해 주세요." };
    }
    if (targetRegionId === state.startRegionId) {
      return { ok: false, reason: "현재와 다른 시작 지역을 선택해 주세요." };
    }
  }
  return { ok: true };
}

export function executeResurgence(params: {
  readonly state: CastleRelocationState;
  readonly mode: ResurgenceMode;
  readonly hasAlliance: boolean;
  readonly targetRegionId?: StartRegionId;
  readonly nowMs: number;
  readonly seed?: number;
}):
  | {
      readonly ok: true;
      readonly nextState: CastleRelocationState;
      readonly destination: { readonly q: number; readonly r: number };
      readonly regionName: string;
      readonly enteredReorg: boolean;
    }
  | { readonly ok: false; readonly reason: string } {
  const check = validateResurgence(params);
  if (!check.ok) return check;

  const { state, mode, targetRegionId, nowMs } = params;
  const chosenRegionId: StartRegionId =
    mode === "SELECT_REGION" && targetRegionId ? targetRegionId : state.startRegionId;
  const region = START_REGIONS.find((r) => r.id === chosenRegionId) ?? START_REGIONS[0]!;

  // 현재 좌표와 다른 안전 좌표를 우선 선택
  const candidates = region.safeCoords.filter(
    (c) => c.q !== state.homeCoord.q || c.r !== state.homeCoord.r
  );
  const pool = candidates.length > 0 ? candidates : region.safeCoords;
  const idx = Math.abs(Math.floor(params.seed ?? nowMs)) % pool.length;
  const destination = pool[idx]!;
  const enteredReorg = mode === "SELECT_REGION";

  return {
    ok: true,
    destination,
    regionName: region.name,
    enteredReorg,
    nextState: {
      ...state,
      homeCoord: destination,
      startRegionId: chosenRegionId,
      activePlot: null,
      lastResurgenceAtMs: nowMs,
      reorgUntilMs: enteredReorg ? nowMs + REORG_STATE_DURATION_MS : state.reorgUntilMs,
    },
  };
}

export function formatDurationKorean(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return hours > 0 ? `${days}일 ${hours}시간` : `${days}일`;
  if (hours > 0) return mins > 0 ? `${hours}시간 ${mins}분` : `${hours}시간`;
  if (mins > 0) return secs > 0 ? `${mins}분 ${secs}초` : `${mins}분`;
  return `${secs}초`;
}
