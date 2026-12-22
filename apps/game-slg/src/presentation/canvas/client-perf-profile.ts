/**
 * 상용 AAA SLG 클라이언트 아키텍처 P0:
 * - 디바이스 GPU·코어·메모리 자동 감지 + 3단계 그래픽 등급 (HIGH / BALANCED / SAFE_LOW 30fps)
 * - render_crash_guard (비정상 종료·WebGL 컨텍스트 손실 시 다음 실행에서 안전 30fps 자동 복구)
 * - 동적 로딩 버짓 전환 (LOADING 20ms → IN_GAME 4ms)
 * - 런타임 FPS APM 워치독 (3초 연속 <22fps 시 자동 1단계 하향)
 */

export type ClientPerfTier = "HIGH" | "BALANCED" | "SAFE_LOW";
export type ClientPerfPreference = "AUTO" | ClientPerfTier;
export type LoadingPerfPhase = "LOADING" | "IN_GAME";

export interface ClientPerfConfig {
  readonly tier: ClientPerfTier;
  readonly targetFps: number;
  readonly minFrameIntervalMs: number;
  readonly pixiResolution: number;
  readonly overlayDprCap: number;
  readonly antialias: boolean;
  readonly enableParticles: boolean;
  readonly enableAtmosphere: boolean;
  readonly territoryLutScale: number;
  readonly spawnBudgetMsLoading: number;
  readonly spawnBudgetMsInGame: number;
  readonly maxSpawnsPerFrameLoading: number;
  readonly maxSpawnsPerFrameInGame: number;
}

export interface SimpleStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface HardwareHints {
  readonly rendererString: string | null;
  readonly hardwareConcurrency: number | null;
  readonly deviceMemoryGb: number | null;
  readonly recoveredFromCrash: boolean;
}

export const CRASH_GUARD_STORAGE_KEY = "posmul_slg_render_crash_guard_v1";
export const PERF_PREF_STORAGE_KEY = "posmul_slg_perf_pref_v1";
export const PERF_CHANGE_EVENT = "posmul-slg-perf-change";

export const PERF_TIER_CONFIGS: Readonly<Record<ClientPerfTier, ClientPerfConfig>> = {
  HIGH: {
    tier: "HIGH",
    targetFps: 60,
    minFrameIntervalMs: 0,
    pixiResolution: 1.5,
    overlayDprCap: 2,
    antialias: true,
    enableParticles: true,
    enableAtmosphere: true,
    territoryLutScale: 1.0,
    spawnBudgetMsLoading: 20,
    spawnBudgetMsInGame: 4,
    maxSpawnsPerFrameLoading: 48,
    maxSpawnsPerFrameInGame: 12,
  },
  BALANCED: {
    tier: "BALANCED",
    targetFps: 60,
    minFrameIntervalMs: 0,
    pixiResolution: 1.25,
    overlayDprCap: 1.35,
    antialias: true,
    enableParticles: true,
    enableAtmosphere: true,
    territoryLutScale: 0.75,
    spawnBudgetMsLoading: 16,
    spawnBudgetMsInGame: 3.2,
    maxSpawnsPerFrameLoading: 32,
    maxSpawnsPerFrameInGame: 8,
  },
  SAFE_LOW: {
    tier: "SAFE_LOW",
    targetFps: 30,
    minFrameIntervalMs: 33.3,
    pixiResolution: 1.0,
    overlayDprCap: 1.0,
    antialias: false,
    enableParticles: false,
    enableAtmosphere: false,
    territoryLutScale: 0.5,
    spawnBudgetMsLoading: 12,
    spawnBudgetMsInGame: 2.5,
    maxSpawnsPerFrameLoading: 24,
    maxSpawnsPerFrameInGame: 5,
  },
};

export const PERF_TIER_LABELS: Readonly<Record<ClientPerfTier, string>> = {
  HIGH: "고화질 60fps",
  BALANCED: "균형 60fps",
  SAFE_LOW: "안전 저사양 30fps",
};

function getBrowserStorage(): SimpleStorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * WebGL 부팅 직전 크래시 가드 시작:
 * 직전 세션이 안정화 전에 비정상 종료("1" 잔류)되었다면 recoveredFromCrash=true 반환
 */
export function beginRenderCrashGuard(
  storage: SimpleStorageLike | null = getBrowserStorage()
): { readonly recoveredFromCrash: boolean } {
  if (!storage) return { recoveredFromCrash: false };
  try {
    const prev = storage.getItem(CRASH_GUARD_STORAGE_KEY);
    storage.setItem(CRASH_GUARD_STORAGE_KEY, "1");
    return { recoveredFromCrash: prev === "1" };
  } catch {
    return { recoveredFromCrash: false };
  }
}

/** 안정 프레임(12프레임) 정상 렌더 도달 시 크래시 가드를 정상("0")으로 해제 */
export function markRenderStable(
  storage: SimpleStorageLike | null = getBrowserStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(CRASH_GUARD_STORAGE_KEY, "0");
  } catch {
    // 무시
  }
}

/** WebGL 컨텍스트 손실 발생 시 다음 부팅을 안전 모드로 유도하기 위해 "1" 기록 */
export function recordWebGlContextLost(
  storage: SimpleStorageLike | null = getBrowserStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(CRASH_GUARD_STORAGE_KEY, "1");
  } catch {
    // 무시
  }
}

/** GPU 렌더러·CPU 코어·RAM·크래시 복구 여부를 종합해 권장 성능 등급 산출 */
export function detectHardwarePerfTier(hints: HardwareHints): ClientPerfTier {
  if (hints.recoveredFromCrash) return "SAFE_LOW";

  const renderer = (hints.rendererString ?? "").toLowerCase();
  if (
    /swiftshader|llvmpipe|software|angle.*basic|microsoft basic render/.test(renderer) ||
    (hints.deviceMemoryGb !== null && hints.deviceMemoryGb <= 2)
  ) {
    return "SAFE_LOW";
  }

  if (
    /mali-g5|mali-t|adreno\s*[45]\d\d|powervr|intel.*hd|intel.*uhd/.test(renderer) ||
    (hints.hardwareConcurrency !== null && hints.hardwareConcurrency <= 4) ||
    (hints.deviceMemoryGb !== null && hints.deviceMemoryGb <= 4)
  ) {
    return "BALANCED";
  }

  return "HIGH";
}

/** 브라우저 하드웨어 힌트를 안전하게 1회 탐지 (실패 시 null 반환) */
export function probeClientHardwareHints(recoveredFromCrash: boolean): HardwareHints {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      rendererString: null,
      hardwareConcurrency: null,
      deviceMemoryGb: null,
      recoveredFromCrash,
    };
  }

  let rendererString: string | null = null;
  try {
    const probeCanvas = document.createElement("canvas");
    const gl =
      probeCanvas.getContext("webgl2") ??
      probeCanvas.getContext("webgl") ??
      probeCanvas.getContext("experimental-webgl");
    if (gl && "getExtension" in gl && "getParameter" in gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info") as
        | { readonly UNMASKED_RENDERER_WEBGL: number }
        | null;
      if (ext) {
        const val = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        if (typeof val === "string") rendererString = val;
      }
    }
  } catch {
    rendererString = null;
  }

  const nav = navigator as Navigator & { readonly deviceMemory?: number };
  return {
    rendererString,
    hardwareConcurrency:
      typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : null,
    deviceMemoryGb: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
    recoveredFromCrash,
  };
}

export function loadPerfPreference(
  storage: SimpleStorageLike | null = getBrowserStorage()
): ClientPerfPreference {
  if (!storage) return "AUTO";
  try {
    const raw = storage.getItem(PERF_PREF_STORAGE_KEY);
    if (raw === "AUTO" || raw === "HIGH" || raw === "BALANCED" || raw === "SAFE_LOW") {
      return raw;
    }
  } catch {
    // 무시
  }
  return "AUTO";
}

export function savePerfPreference(
  pref: ClientPerfPreference,
  storage: SimpleStorageLike | null = getBrowserStorage()
): void {
  if (storage) {
    try {
      storage.setItem(PERF_PREF_STORAGE_KEY, pref);
    } catch {
      // 무시
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(PERF_CHANGE_EVENT, { detail: { pref } }));
  }
}

export function resolveEffectivePerfConfig(params: {
  readonly preference: ClientPerfPreference;
  readonly hardwareTier: ClientPerfTier;
  readonly recoveredFromCrash: boolean;
}): ClientPerfConfig {
  const { preference, hardwareTier, recoveredFromCrash } = params;
  if (preference !== "AUTO") {
    return PERF_TIER_CONFIGS[preference];
  }
  if (recoveredFromCrash) {
    return PERF_TIER_CONFIGS.SAFE_LOW;
  }
  return PERF_TIER_CONFIGS[hardwareTier];
}

/**
 * 런타임 FPS APM 워치독:
 * 1초 윈도우로 실측 FPS를 산출하고, 3초 연속 22fps 미만일 때 자동으로 1단계 하향 제안
 */
export class RuntimeFpsMonitor {
  private windowStartMs = 0;
  private framesInWindow = 0;
  private consecutiveLowWindows = 0;
  private lastDowngradeMs = 0;

  reset(): void {
    this.windowStartMs = 0;
    this.framesInWindow = 0;
    this.consecutiveLowWindows = 0;
  }

  recordRenderedFrame(
    nowMs: number,
    currentTier: ClientPerfTier
  ): { readonly fps: number | null; readonly downgradeTo: ClientPerfTier | null } {
    if (this.windowStartMs === 0) {
      this.windowStartMs = nowMs;
      this.framesInWindow = 1;
      return { fps: null, downgradeTo: null };
    }

    this.framesInWindow += 1;
    const elapsed = nowMs - this.windowStartMs;
    if (elapsed < 1000) {
      return { fps: null, downgradeTo: null };
    }

    const fps = Math.round((this.framesInWindow * 1000) / elapsed);
    this.windowStartMs = nowMs;
    this.framesInWindow = 0;

    // 1초간 최소 4프레임 이상 활성 렌더가 있었을 때만 저프레임으로 판정 (유휴 dirty-flag 대기 오탐 방지)
    if (fps >= 4 && fps < 22) {
      this.consecutiveLowWindows += 1;
    } else {
      this.consecutiveLowWindows = 0;
    }

    if (
      this.consecutiveLowWindows >= 3 &&
      currentTier !== "SAFE_LOW" &&
      nowMs - this.lastDowngradeMs >= 5000
    ) {
      this.consecutiveLowWindows = 0;
      this.lastDowngradeMs = nowMs;
      const downgradeTo: ClientPerfTier = currentTier === "HIGH" ? "BALANCED" : "SAFE_LOW";
      return { fps, downgradeTo };
    }

    return { fps, downgradeTo: null };
  }
}
