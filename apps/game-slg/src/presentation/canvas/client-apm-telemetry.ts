import type { ClientPerfTier } from "./client-perf-profile";

/**
 * 상용 AAA SLG 클라이언트 아키텍처 P0 (§6.3 부팅 퍼널 + 실시간 성능 APM):
 * - 부팅 구간별 소요 시간(cost_time ms) 기록
 * - 최근 FPS, 적용 성능 등급, 크래시 복구 여부, 스프라이트 풀 상태, JS 힙 메모리(MB) 스냅샷
 */

export type BootFunnelPhase =
  | "boot_start"
  | "webgl_init"
  | "textures_ready"
  | "world_first_render"
  | "interactive";

export interface ClientApmSnapshot {
  readonly tier: ClientPerfTier;
  readonly recoveredFromCrash: boolean;
  readonly currentFps: number | null;
  readonly avgFps: number | null;
  readonly pendingSpawns: number;
  readonly activeSprites: number;
  readonly pooledSprites: number;
  readonly heapUsedMb: number | null;
  readonly bootTotalMs: number | null;
  readonly bootPhases: Readonly<Partial<Record<BootFunnelPhase, number>>>;
}

interface PerformanceWithMemory extends Performance {
  readonly memory?: {
    readonly usedJSHeapSize: number;
  };
}

declare global {
  interface Window {
    __POSMUL_SLG_APM__?: ClientApmSnapshot;
  }
}

export class SlgClientApmTracker {
  private bootOriginMs: number | null = null;
  private readonly bootPhases: Partial<Record<BootFunnelPhase, number>> = {};
  private readonly fpsRing: number[] = [];
  private tier: ClientPerfTier = "HIGH";
  private recoveredFromCrash = false;
  private pendingSpawns = 0;
  private activeSprites = 0;
  private pooledSprites = 0;

  private now(): number {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  }

  markPhase(phase: BootFunnelPhase): void {
    const t = this.now();
    if (phase === "boot_start" || this.bootOriginMs === null) {
      this.bootOriginMs = t;
      this.bootPhases.boot_start = 0;
      if (phase === "boot_start") {
        this.publish();
        return;
      }
    }
    if (this.bootPhases[phase] === undefined) {
      this.bootPhases[phase] = Math.max(0, Math.round(t - this.bootOriginMs));
      this.publish();
    }
  }

  recordRuntimeSample(sample: {
    readonly fps?: number | null;
    readonly tier: ClientPerfTier;
    readonly recoveredFromCrash: boolean;
    readonly pendingSpawns: number;
    readonly activeSprites: number;
    readonly pooledSprites: number;
  }): void {
    this.tier = sample.tier;
    this.recoveredFromCrash = sample.recoveredFromCrash;
    this.pendingSpawns = sample.pendingSpawns;
    this.activeSprites = sample.activeSprites;
    this.pooledSprites = sample.pooledSprites;
    if (typeof sample.fps === "number" && Number.isFinite(sample.fps) && sample.fps > 0) {
      this.fpsRing.push(sample.fps);
      if (this.fpsRing.length > 30) this.fpsRing.shift();
    }
    this.publish();
  }

  getSnapshot(): ClientApmSnapshot {
    const currentFps =
      this.fpsRing.length > 0 ? this.fpsRing[this.fpsRing.length - 1] ?? null : null;
    const avgFps =
      this.fpsRing.length > 0
        ? Math.round(this.fpsRing.reduce((acc, v) => acc + v, 0) / this.fpsRing.length)
        : null;
    const perfWithMem =
      typeof performance !== "undefined" ? (performance as PerformanceWithMemory) : null;
    const heapUsedMb =
      perfWithMem?.memory?.usedJSHeapSize !== undefined
        ? Math.round((perfWithMem.memory.usedJSHeapSize / (1024 * 1024)) * 10) / 10
        : null;
    const bootTotalMs =
      this.bootPhases.interactive ??
      this.bootPhases.world_first_render ??
      this.bootPhases.textures_ready ??
      null;

    return {
      tier: this.tier,
      recoveredFromCrash: this.recoveredFromCrash,
      currentFps,
      avgFps,
      pendingSpawns: this.pendingSpawns,
      activeSprites: this.activeSprites,
      pooledSprites: this.pooledSprites,
      heapUsedMb,
      bootTotalMs,
      bootPhases: { ...this.bootPhases },
    };
  }

  private publish(): void {
    if (typeof window !== "undefined") {
      window.__POSMUL_SLG_APM__ = this.getSnapshot();
    }
  }
}

export const slgClientApm = new SlgClientApmTracker();
