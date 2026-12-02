/**
 * 4대 타겟 페르소나 프리셋 & 초기 씨앗 시드 생성기
 * - 1호 버티컬: 주택관리사(EXAM_REVIEW / 사과나무)
 * - 독서(READING / 포도·올리브), 직장인 스킬업(SKILL_WORK / 해바라기·밀), 루틴(ROUTINE / 허브·라벤더)
 */

import type {
  BigTree,
  CropSpecies,
  DailyField,
  ProjectCategory,
  SeedProject,
  StudyUnit,
} from "@/domain/garden/types";
import { createEmptyDailyField } from "@/domain/garden/garden-rules";

export interface PersonaPresetTemplate {
  id: string;
  category: ProjectCategory;
  cropSpecies: CropSpecies;
  title: string;
  subtitle: string;
  targetRounds: number;
  defaultUnits: Array<{ title: string; estimatedMinutes: number; masteryMark?: "NONE" | "STAR" | "X" }>;
}

export const PERSONA_PRESET_TEMPLATES: PersonaPresetTemplate[] = [
  {
    id: "preset-housing-2nd",
    category: "EXAM_REVIEW",
    cropSpecies: "APPLE",
    title: "주택관리사 2차 관계법규 · 관리실무",
    subtitle: "69단원 기출 · O/★/X 취약 선지 집중 회독 (1호 버티컬)",
    targetRounds: 5,
    defaultUnits: [
      { title: "공동주택관리법 · 입주자대표회의 구성", estimatedMinutes: 40 },
      { title: "장기수선계획 수립 및 충당금 적립·사용", estimatedMinutes: 45, masteryMark: "STAR" },
      { title: "관리비 예치금 및 회계감사 기준", estimatedMinutes: 35 },
      { title: "승강기 · 소방시설 법정 안전점검 주기", estimatedMinutes: 30, masteryMark: "X" },
      { title: "하자담보책임기간 및 하자보수보증금", estimatedMinutes: 40 },
      { title: "건축법 · 주택법 용어 및 사업계획승인", estimatedMinutes: 35 },
    ],
  },
  {
    id: "preset-reading-deep",
    category: "READING",
    cropSpecies: "GRAPE_OLIVE",
    title: "사유의 독서 · 하루 10페이지 완독",
    subtitle: "책 속 문장을 씨앗으로 심고 나만의 언어로 남기기",
    targetRounds: 1,
    defaultUnits: [
      { title: "1장 · 문제의식과 저자의 핵심 질문", estimatedMinutes: 25 },
      { title: "2장 · 중심 논지와 인상 깊은 문장 채집", estimatedMinutes: 25 },
      { title: "3장 · 나의 경험과 연결해 3줄 사유하기", estimatedMinutes: 30 },
    ],
  },
  {
    id: "preset-skill-pro",
    category: "SKILL_WORK",
    cropSpecies: "SUNFLOWER_WHEAT",
    title: "프로 실무 스킬업 · 기술/도메인 마스터",
    subtitle: "강의 커리큘럼·기술 서적·사이드 프로젝트 완주",
    targetRounds: 3,
    defaultUnits: [
      { title: "핵심 아키텍처 개념 정리 및 요약", estimatedMinutes: 40 },
      { title: "실습 코드/케이스 스터디 직접 구현", estimatedMinutes: 50 },
      { title: "실무 적용 포인트 3줄 회고 작성", estimatedMinutes: 20 },
    ],
  },
  {
    id: "preset-routine-100",
    category: "ROUTINE",
    cropSpecies: "HERB_LAVENDER",
    title: "100일 꾸준함 루틴 · 글쓰기 & 쉐도잉",
    subtitle: "매일 작은 씨앗을 심어 거목으로 키우는 일상 습관",
    targetRounds: 100,
    defaultUnits: [
      { title: "아침 15분 영어 쉐도잉", estimatedMinutes: 15 },
      { title: "매일 한 문단 생각 기록 글쓰기", estimatedMinutes: 20 },
      { title: "저녁 스트레칭 & 하루 정리 10분", estimatedMinutes: 15 },
    ],
  },
];

export function getDefaultCropForCategory(category: ProjectCategory): CropSpecies {
  switch (category) {
    case "EXAM_REVIEW":
      return "APPLE";
    case "READING":
      return "GRAPE_OLIVE";
    case "SKILL_WORK":
      return "SUNFLOWER_WHEAT";
    case "ROUTINE":
      return "HERB_LAVENDER";
  }
}

/** 최초 진입 시 바로 체험 가능한 기본 정원(주택관리사 1호 프리셋 기반) 시드 생성 */
export function createStarterGardenSeed(params: {
  userId: string;
  todayISO: string;
  nowIso: string;
}): {
  projects: SeedProject[];
  units: StudyUnit[];
  trees: BigTree[];
  dailyField: DailyField;
} {
  const { userId, todayISO, nowIso } = params;
  const preset = PERSONA_PRESET_TEMPLATES[0];
  const treeId = "tree-starter-apple";
  const projectId = "proj-starter-housing";

  const starterTree: BigTree = {
    id: treeId,
    userId,
    projectId,
    title: "나의 첫 사과나무 (주택관리사 2차)",
    species: "APPLE",
    totalNutrients: 80,
    totalFocusMinutes: 65,
    branchCount: 3,
    fruitCount: 2,
    goldenFruitCount: 1,
    isWilting: false,
    stage: 1,
    isArchivedToForest: false,
    archivedAt: null,
  };

  const starterProject: SeedProject = {
    id: projectId,
    userId,
    category: preset.category,
    cropSpecies: preset.cropSpecies,
    title: preset.title,
    description: preset.subtitle,
    targetRounds: preset.targetRounds,
    isPublicTemplate: false,
    bigTreeId: treeId,
    legacyBookId: "housing-2nd-69",
    createdAt: nowIso,
  };

  const starterUnits: StudyUnit[] = preset.defaultUnits.map((item, idx) => ({
    id: `unit-starter-${idx + 1}`,
    projectId,
    parentId: null,
    orderIndex: idx,
    title: item.title,
    completedRounds: idx === 0 ? 1 : 0,
    targetRounds: preset.targetRounds,
    masteryMark: item.masteryMark ?? "NONE",
    estimatedMinutes: item.estimatedMinutes,
    scheduledDate: idx < 5 ? todayISO : null,
    lastReviewedAt: idx === 0 ? nowIso : null,
    nextForgettingReviewAt: item.masteryMark ? nowIso : null,
  }));

  const dailyField = createEmptyDailyField({
    id: `field-${todayISO}`,
    userId,
    date: todayISO,
    gridSize: 3,
    defaultSpecies: "APPLE",
  });

  // 초기 3x3 밭에 5칸(일반 3칸 + 잡초 복습 2칸) 자동 배치해 첫 화면부터 살아있는 정원 제공
  starterUnits.slice(0, 5).forEach((unit, idx) => {
    const isWeed = unit.masteryMark === "STAR" || unit.masteryMark === "X";
    dailyField.cells[idx] = {
      index: idx,
      projectId,
      studyUnitId: unit.id,
      title: unit.title,
      cellType: isWeed ? "WEED_REVIEW" : "NORMAL",
      cropSpecies: "APPLE",
      status: "PLANTED",
      harvestedAt: null,
    };
  });

  return {
    projects: [starterProject],
    units: starterUnits,
    trees: [starterTree],
    dailyField,
  };
}
