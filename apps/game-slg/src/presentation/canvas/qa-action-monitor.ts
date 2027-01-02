/**
 * 실시간 QA 액션 & 에러 감시 링버퍼 (클라이언트 경량 진단 모니터)
 * - 유저가 무엇을 클릭했고(좌표·지형·명령), 어느 서버 액션/런타임에서 어떤 오류가 났는지 즉시 추적·복사
 */

export type QaMonitorEventKind = "ACTION" | "SERVER_OK" | "SERVER_ERR" | "TOAST_ERR" | "RUNTIME_ERR";

export interface QaMonitorEntry {
  readonly id: number;
  readonly timestampMs: number;
  readonly timeLabel: string;
  readonly kind: QaMonitorEventKind;
  readonly action: string;
  readonly detail: string;
}

const MAX_ENTRIES = 100;
const QA_MONITOR_EVENT = "posmul-slg-qa-monitor-updated";

let nextEntryId = 1;
let entries: QaMonitorEntry[] = [];
let globalHooksInstalled = false;

function formatTimeLabel(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const mmm = String(d.getMilliseconds()).padStart(3, "0");
  return `${hh}:${mm}:${ss}.${mmm}`;
}

function notifyListeners(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(QA_MONITOR_EVENT));
  }
}

export function recordQaMonitorEvent(
  kind: QaMonitorEventKind,
  action: string,
  detail: string
): QaMonitorEntry {
  const now = Date.now();
  // SERVER_ERR 직후(400ms 이내) 동일 사유의 TOAST_ERR 중복 카운트 방지
  if (kind === "TOAST_ERR" && entries.length > 0) {
    const latest = entries[0]!;
    if (
      latest.kind === "SERVER_ERR" &&
      now - latest.timestampMs < 400 &&
      latest.detail.includes(detail.slice(0, 24))
    ) {
      return latest;
    }
  }
  const entry: QaMonitorEntry = {
    id: nextEntryId++,
    timestampMs: now,
    timeLabel: formatTimeLabel(now),
    kind,
    action,
    detail,
  };
  entries = [entry, ...entries].slice(0, MAX_ENTRIES);
  notifyListeners();
  return entry;
}

export function getQaMonitorEntries(): ReadonlyArray<QaMonitorEntry> {
  return entries;
}

export function getQaMonitorErrorCount(): number {
  let count = 0;
  for (const e of entries) {
    if (e.kind === "SERVER_ERR" || e.kind === "TOAST_ERR" || e.kind === "RUNTIME_ERR") {
      count += 1;
    }
  }
  return count;
}

export function clearQaMonitorEntries(): void {
  entries = [];
  notifyListeners();
}

export function subscribeQaMonitor(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(QA_MONITOR_EVENT, listener);
  return () => window.removeEventListener(QA_MONITOR_EVENT, listener);
}

export function installGlobalQaErrorMonitor(): void {
  if (typeof window === "undefined" || globalHooksInstalled) return;
  globalHooksInstalled = true;

  window.addEventListener("error", (ev) => {
    const loc = ev.filename ? ` (${ev.filename.split("/").pop()}:${ev.lineno})` : "";
    recordQaMonitorEvent("RUNTIME_ERR", "window.error", `${ev.message || "Unknown error"}${loc}`);
  });

  window.addEventListener("unhandledrejection", (ev) => {
    const reason =
      ev.reason instanceof Error
        ? ev.reason.message
        : typeof ev.reason === "string"
          ? ev.reason
          : JSON.stringify(ev.reason ?? "Unhandled rejection");
    recordQaMonitorEvent("RUNTIME_ERR", "unhandledrejection", reason);
  });
}

export function formatQaMonitorReport(onlyErrors = false): string {
  const list = onlyErrors
    ? entries.filter((e) => e.kind === "SERVER_ERR" || e.kind === "TOAST_ERR" || e.kind === "RUNTIME_ERR")
    : entries;
  if (list.length === 0) return "[PosMul SLG QA 로그] 기록된 항목 없음";
  const header = `[PosMul SLG QA 로그] 총 ${list.length}건 (에러 ${getQaMonitorErrorCount()}건)`;
  const lines = list.map((e) => `[${e.timeLabel}] [${e.kind}] ${e.action} :: ${e.detail}`);
  return [header, ...lines].join("\n");
}
