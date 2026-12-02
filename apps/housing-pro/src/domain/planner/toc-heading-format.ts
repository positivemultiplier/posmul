/**
 * 스캔 교재 및 표준 목차의 구조화 제목 파싱 유틸
 * - "PART 01 | 주택법" -> { badge: "PART 01", label: "주택법" }
 * - "CHAPTER 01 | 시설관리" -> { badge: "CH 01", label: "시설관리" }
 * - 일반 제목("총칙") -> { badge: null, label: "총칙" }
 */

export interface ParsedHeading {
  badge: string | null;
  label: string;
}

const PIPE_HEADING_RE = /^(PART|CHAPTER|CH|UNIT|SECTION|제\s*\d+\s*[편부장과절])\s*([0-9IVX]+)?\s*[|｜:·-]\s*(.+)$/i;
const SPACE_HEADING_RE = /^(PART|CHAPTER)\s*([0-9IVX]+)\s+(.+)$/i;

function normalizeBadge(prefix: string, num?: string): string {
  const upper = prefix.trim().toUpperCase();
  const cleanNum = num ? num.trim() : "";
  if (upper === "CHAPTER" || upper === "CH") {
    return cleanNum ? `CH ${cleanNum}` : "CH";
  }
  if (upper === "PART") {
    return cleanNum ? `PART ${cleanNum}` : "PART";
  }
  return cleanNum ? `${prefix.trim()} ${cleanNum}` : prefix.trim();
}

export function parseStructuredHeading(rawTitle: string): ParsedHeading {
  const trimmed = (rawTitle || "").trim();
  if (!trimmed) return { badge: null, label: "" };

  const pipeMatch = trimmed.match(PIPE_HEADING_RE);
  if (pipeMatch) {
    const [, prefix, num, rest] = pipeMatch;
    const cleanRest = rest.trim();
    if (cleanRest) {
      return {
        badge: normalizeBadge(prefix, num),
        label: cleanRest,
      };
    }
  }

  const spaceMatch = trimmed.match(SPACE_HEADING_RE);
  if (spaceMatch) {
    const [, prefix, num, rest] = spaceMatch;
    const cleanRest = rest.trim();
    if (cleanRest) {
      return {
        badge: normalizeBadge(prefix, num),
        label: cleanRest,
      };
    }
  }

  return { badge: null, label: trimmed };
}

/**
 * 10분 타임라인 엑셀 시트 블록에 표시할 깔끔한 세부 단원명 추출
 * - "CHAPTER 01 | 시설관리" -> "시설관리"
 * - "01. 주택법 총칙" -> "주택법 총칙"
 * - "[망각복습 45%] 장기수선계획" -> "장기수선계획"
 */
export function formatTimelineBlockLabel(rawLabel: string): string {
  const cleanedPrefix = (rawLabel || "")
    .trim()
    .replace(/^\[[^\]]+\]\s*/, "")
    .replace(/^\d+\.\s*/, "");
  const parsed = parseStructuredHeading(cleanedPrefix);
  return parsed.label || cleanedPrefix || rawLabel.trim();
}
