export type ClientTelemetryKind =
  | "JS_ERROR"
  | "PROMISE_REJECTION"
  | "CANVAS_RENDER_ERROR"
  | "FRAME_FREEZE";

export interface ClientTelemetryEvent {
  readonly kind: ClientTelemetryKind;
  readonly message: string;
  readonly stack?: string;
  readonly frameMs?: number;
  readonly zoom?: number;
  readonly tier?: string;
  readonly visibleTiles?: number;
  readonly url?: string;
  readonly timestamp?: string;
}

declare global {
  interface Window {
    __POSMUL_SLG_ERRORS__?: ClientTelemetryEvent[];
  }
}

const TELEMETRY_ENDPOINT = "/api/telemetry/client-error";
const DEFAULT_COOLDOWN_MS = 10_000;
const MAX_LOCAL_HISTORY = 20;

const lastSentByKey = new Map<string, number>();

export function shouldThrottleTelemetryEvent(
  sentMap: Map<string, number>,
  key: string,
  nowMs: number,
  cooldownMs: number = DEFAULT_COOLDOWN_MS
): boolean {
  const prev = sentMap.get(key);
  if (prev !== undefined && nowMs - prev < cooldownMs) {
    return true;
  }
  sentMap.set(key, nowMs);
  return false;
}

export function reportClientTelemetryEvent(event: ClientTelemetryEvent): void {
  if (typeof window === "undefined") return;
  const nowMs = Date.now();
  const dedupKey = `${event.kind}:${event.message.slice(0, 80)}`;
  if (shouldThrottleTelemetryEvent(lastSentByKey, dedupKey, nowMs)) return;

  const enriched: ClientTelemetryEvent = {
    ...event,
    url: event.url ?? window.location.pathname,
    timestamp: new Date(nowMs).toISOString(),
  };

  const list = window.__POSMUL_SLG_ERRORS__ ?? [];
  list.push(enriched);
  if (list.length > MAX_LOCAL_HISTORY) list.shift();
  window.__POSMUL_SLG_ERRORS__ = list;

  try {
    const body = JSON.stringify(enriched);
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon(TELEMETRY_ENDPOINT, blob);
    } else {
      void fetch(TELEMETRY_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
    }
  } catch {
    // 텔레메트리 전송 실패가 게임 루프를 방해하지 않도록 무시
  }
}

/** 전역 JS 에러 및 미처리 Promise 거부 수집기 등록 */
export function installClientErrorReporter(): () => void {
  if (typeof window === "undefined") return () => {};

  const onError = (e: ErrorEvent) => {
    reportClientTelemetryEvent({
      kind: "JS_ERROR",
      message: e.message || "Unhandled window error",
      stack: e.error instanceof Error ? e.error.stack : `${e.filename}:${e.lineno}:${e.colno}`,
    });
  };

  const onRejection = (e: PromiseRejectionEvent) => {
    const reason = e.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === "string"
          ? reason
          : "Unhandled promise rejection";
    reportClientTelemetryEvent({
      kind: "PROMISE_REJECTION",
      message,
      stack: reason instanceof Error ? reason.stack : undefined,
    });
  };

  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
