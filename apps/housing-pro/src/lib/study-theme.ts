/**
 * Housing-Pro Study v2.0 미니멀 컬러 토큰 및 포맷 유틸리티
 * - 사용자 지정 커스텀 컬러 최우선 존중
 * - 구버전 형광 원색(#FF5A36 등)만 저채도 뮤트 팔레트로 자동 정규화
 */

export const MUTED_SUBJECT_PALETTE: ReadonlyArray<{ keywords: string[]; hex: string }> = [
  { keywords: ["민법"], hex: "#4E89E8" },
  { keywords: ["회계"], hex: "#E07A5F" },
  { keywords: ["시설"], hex: "#2FA87E" },
  { keywords: ["법규", "관계법규"], hex: "#8B74D6" },
  { keywords: ["실무", "관리실무"], hex: "#D49B38" },
];

const FALLBACK_MUTED_HEXES = [
  "#2FA87E",
  "#4E89E8",
  "#E07A5F",
  "#8B74D6",
  "#D49B38",
  "#2CA6B8",
  "#D96B8A",
  "#6B9E59",
] as const;

/** 단원별 분산용 세련 12색 팔레트 (눈이 편안하면서도 10분 타임라인에서 또렷하게 구분) */
export const TOPIC_MUTED_PALETTE = [
  "#2FA87E", // 시그니처 에메랄드
  "#4E89E8", // 코발트 블루
  "#E07A5F", // 웜 코랄
  "#8B74D6", // 소프트 바이올렛
  "#D49B38", // 골드 앰버
  "#2CA6B8", // 오션 틸
  "#D96B8A", // 로즈 핑크
  "#6B9E59", // 프레시 올리브
  "#5D7CE2", // 인디고 스카이
  "#C9825B", // 시나몬 테라코타
  "#469C8B", // 민트 제이드
  "#A274C4", // 오키드 퍼플
] as const;

const LEGACY_BRIGHT_COLORS = new Set([
  "#FF5A36",
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#A855F7",
  "#06B6D4",
  "#C4E538",
  "#F97316",
  "#7C3AED",
  "#F43F5E",
]);

/**
 * 과목 색상을 반환합니다.
 * 1순위: 사용자가 지정한 유효한 커스텀 색상 (형광 레거시 색 제외)
 * 2순위: 과목명 기반 기본 뮤트 색상
 * 3순위: 인덱스 기반 뮤트 폴백 색상
 */
export function getMutedSubjectColor(subjectTitle: string, customHex?: string, index = 0): string {
  const normalizedCustom = (customHex || "").trim().toUpperCase();
  if (
    /^#[0-9A-F]{6}$/.test(normalizedCustom) &&
    !LEGACY_BRIGHT_COLORS.has(normalizedCustom)
  ) {
    return customHex!.trim();
  }

  const clean = (subjectTitle || "").trim();
  for (const entry of MUTED_SUBJECT_PALETTE) {
    if (entry.keywords.some((kw) => clean.includes(kw))) {
      return entry.hex;
    }
  }
  return FALLBACK_MUTED_HEXES[Math.abs(index) % FALLBACK_MUTED_HEXES.length];
}

/**
 * 단원별 색상 반환:
 * 1순위: 사용자가 단원에 직접 지정한 유효한 커스텀 색상
 * 2순위: 단원 순번 기반 기본 분산 저채도 뮤트 컬러 (단원마다 서로 다른 색)
 */
export function getMutedTopicColor(customHex?: string, topicIndex = 0): string {
  const normalized = (customHex || "").trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(normalized) && !LEGACY_BRIGHT_COLORS.has(normalized)) {
    return customHex!.trim();
  }
  return TOPIC_MUTED_PALETTE[Math.abs(topicIndex) % TOPIC_MUTED_PALETTE.length];
}

/** 초 단위를 HH:MM:SS 형태로 포맷 */
export function formatClockHHMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 분 단위를 '3h 20m' 또는 '45m' 형태로 간결 포맷 */
export function formatCompactMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h <= 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** 초 단위를 '3:20:05' 또는 '0:45:10' 형태로 포맷 */
export function formatShortClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 닉네임에서 깔끔한 1~2글자 아바타 이니셜 추출 (이모지 미사용) */
export function getMemberInitials(name: string): string {
  const clean = (name || "").replace(/\s+/g, "").trim();
  if (!clean) return "HP";
  if (/^[A-Za-z0-9]/.test(clean)) {
    return clean.slice(0, 2).toUpperCase();
  }
  return clean.slice(0, 2);
}
