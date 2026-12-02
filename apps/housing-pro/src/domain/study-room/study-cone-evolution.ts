/**
 * 스터디룸 시간 경과 실시간 진화 스터디콘 도메인 엔진
 * - 세션 몰입 시간(초) 또는 누적 집중 시간에 따라 Lv.1 -> Lv.4 단계별 자동 진화
 * - 원형 프로그레스 링 진행률 및 다음 진화까지 남은 시간 계산
 */

export type StudyConeStageLevel = 1 | 2 | 3 | 4;

export interface StudyConeStageSpec {
  level: StudyConeStageLevel;
  title: string;
  subtitle: string;
  requiredSeconds: number;
  artSrc: string;
  ringColor: string;
  glowColor: string;
  badgeClass: string;
  deskPerk: string;
}

export const STUDY_CONE_STAGES: StudyConeStageSpec[] = [
  {
    level: 1,
    title: "도토리 새싹 부엉이",
    subtitle: "집중의 첫 불씨를 지피는 시간",
    requiredSeconds: 0,
    artSrc: "/art/cone-lv1.jpg",
    ringColor: "#4ADE80",
    glowColor: "rgba(74, 222, 128, 0.35)",
    badgeClass: "bg-emerald-500/20 border-emerald-300/50 text-emerald-200",
    deskPerk: "기본 원목 책상 · 새싹 연필",
  },
  {
    level: 2,
    title: "안경 낀 필기 부엉이",
    subtitle: "몰입 15분 돌파 · 깊은 필기 리듬",
    requiredSeconds: 15 * 60,
    artSrc: "/art/cone-lv2.jpg",
    ringColor: "#FBBF24",
    glowColor: "rgba(251, 191, 36, 0.45)",
    badgeClass: "bg-amber-400/20 border-amber-300/55 text-amber-200",
    deskPerk: "따뜻한 스탠드 오라 · 노트북 펼침",
  },
  {
    level: 3,
    title: "불꽃 현자 부엉이",
    subtitle: "몰입 45분 돌파 · 타오르는 집중력",
    requiredSeconds: 45 * 60,
    artSrc: "/art/cone-lv3.jpg",
    ringColor: "#FB923C",
    glowColor: "rgba(251, 146, 60, 0.55)",
    badgeClass: "bg-orange-500/25 border-orange-300/60 text-orange-200",
    deskPerk: "불꽃 스파클 오라 · 빨간 사과 2개",
  },
  {
    level: 4,
    title: "황금 세계수 마스터",
    subtitle: "몰입 90분 돌파 · 전설의 사과 수호자",
    requiredSeconds: 90 * 60,
    artSrc: "/art/cone-lv4.jpg",
    ringColor: "#FDE047",
    glowColor: "rgba(253, 224, 71, 0.72)",
    badgeClass: "bg-yellow-300/25 border-yellow-200/75 text-yellow-100",
    deskPerk: "황금 월계관 회전 오라 · 반딧불이 축복",
  },
];

export interface StudyConeProgressSnapshot {
  current: StudyConeStageSpec;
  next: StudyConeStageSpec | null;
  progressPct: number;
  remainingSeconds: number;
  isMaxLevel: boolean;
}

/** 현재 유효 집중 시간(초)으로 스터디콘 진화 단계 및 다음 진화까지 진행률 계산 */
export function resolveStudyConeProgress(
  effectiveSeconds: number,
  previewLevel?: StudyConeStageLevel | null
): StudyConeProgressSnapshot {
  if (previewLevel) {
    const idx = Math.max(0, Math.min(STUDY_CONE_STAGES.length - 1, previewLevel - 1));
    const current = STUDY_CONE_STAGES[idx];
    const next = STUDY_CONE_STAGES[idx + 1] ?? null;
    return {
      current,
      next,
      progressPct: next ? 62 : 100,
      remainingSeconds: next ? Math.max(60, next.requiredSeconds - current.requiredSeconds) : 0,
      isMaxLevel: !next,
    };
  }

  const safeSec = Math.max(0, Math.floor(effectiveSeconds));
  let currentIdx = 0;
  for (let i = STUDY_CONE_STAGES.length - 1; i >= 0; i -= 1) {
    if (safeSec >= STUDY_CONE_STAGES[i].requiredSeconds) {
      currentIdx = i;
      break;
    }
  }

  const current = STUDY_CONE_STAGES[currentIdx];
  const next = STUDY_CONE_STAGES[currentIdx + 1] ?? null;
  if (!next) {
    return {
      current,
      next: null,
      progressPct: 100,
      remainingSeconds: 0,
      isMaxLevel: true,
    };
  }

  const span = Math.max(1, next.requiredSeconds - current.requiredSeconds);
  const gained = Math.max(0, safeSec - current.requiredSeconds);
  const progressPct = Math.min(100, Math.round((gained / span) * 100));

  return {
    current,
    next,
    progressPct,
    remainingSeconds: Math.max(0, next.requiredSeconds - safeSec),
    isMaxLevel: false,
  };
}
