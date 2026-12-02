/**
 * pro.posmul.com 범용 성장 엔진 핵심 도메인 타입 정의
 * (외부 프레임워크 의존성 0 — 순수 TypeScript)
 */

export type ProjectCategory = "EXAM_REVIEW" | "READING" | "SKILL_WORK" | "ROUTINE";
export type CropSpecies = "APPLE" | "GRAPE_OLIVE" | "SUNFLOWER_WHEAT" | "HERB_LAVENDER";
export type MasteryMark = "NONE" | "O" | "STAR" | "X";
export type PlotCellType = "NORMAL" | "WEED_REVIEW" | "CARRYOVER";
export type PlotCellStatus =
  | "EMPTY"
  | "PLANTED"
  | "WILTING"
  | "HARVESTED"
  | "GOLDEN_HARVESTED";
export type StudyRoomType =
  | "SAME_TREE"
  | "NIGHT_OWL"
  | "CAMPFIRE_CRAM"
  | "OPEN_QUIET"
  | "SOLO";
export type FruitGrade = "NORMAL" | "GOLDEN";
export type TreeStage = 1 | 2 | 3 | 4;

export interface SeedProject {
  id: string;
  userId: string;
  category: ProjectCategory;
  cropSpecies: CropSpecies;
  title: string;
  description?: string;
  targetRounds: number;
  isPublicTemplate: boolean;
  bigTreeId: string;
  legacyBookId?: string;
  createdAt: string;
}

export interface StudyUnit {
  id: string;
  projectId: string;
  parentId: string | null;
  orderIndex: number;
  title: string;
  completedRounds: number;
  targetRounds: number;
  masteryMark: MasteryMark;
  estimatedMinutes: number;
  scheduledDate: string | null;
  lastReviewedAt: string | null;
  nextForgettingReviewAt: string | null;
  legacyTopicId?: string;
}

export interface PlotCell {
  index: number;
  projectId: string | null;
  studyUnitId: string | null;
  title: string;
  cellType: PlotCellType;
  cropSpecies: CropSpecies;
  status: PlotCellStatus;
  harvestedAt: string | null;
}

export interface DailyField {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD (KST 04:00 논리 일자)
  gridSize: 3 | 4;
  selfPredictedCount: number | null;
  selfCalibrationClaimed: boolean;
  cells: PlotCell[];
  bingoLinesCompleted: number;
  isFullHarvest: boolean;
}

export interface BigTree {
  id: string;
  userId: string;
  projectId: string | null;
  title: string;
  species: CropSpecies;
  totalNutrients: number;
  totalFocusMinutes: number;
  branchCount: number;
  fruitCount: number;
  goldenFruitCount: number;
  isWilting: boolean;
  stage: TreeStage;
  isArchivedToForest: boolean;
  archivedAt?: string | null;
}

export interface FocusSession {
  id: string;
  userId: string;
  roomId: string;
  roomType: StudyRoomType;
  studyUnitId: string | null;
  targetCellIndex: number | null;
  bgmSource: { type: "HEALING_ROOM" | "DEFAULT"; trackId: string };
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  firefliesReceived: number;
  firefliesSent: number;
}

export interface FruitMemory {
  id: string;
  userId: string;
  projectId: string | null;
  studyUnitId: string | null;
  unitTitle: string;
  focusSessionId: string | null;
  cropSpecies: CropSpecies;
  grade: FruitGrade;
  aiPromptQuestion: string;
  userReflection: string;
  aiSummaryTags: string[];
  createdAt: string;
}

export interface StudyRoomDewNote {
  id: string;
  roomId: string;
  logicalDate: string;
  authorNickname: string;
  message: string;
  createdAt: string;
}

export interface UserPlanCapabilities {
  plan: "FREE_OPEN_BETA" | "PRO_FUTURE";
  maxGridSize: 3 | 4;
  enableMcpBridge: boolean;
  enableTimelapseExport: boolean;
}

export const DEFAULT_USER_PLAN: UserPlanCapabilities = {
  plan: "FREE_OPEN_BETA",
  maxGridSize: 4,
  enableMcpBridge: false,
  enableTimelapseExport: true,
};

export interface CropMeta {
  species: CropSpecies;
  label: string;
  category: ProjectCategory;
  categoryLabel: string;
  fruitColor: string;
  accentColor: string;
  leafColor: string;
  shortDesc: string;
}

export const CROP_META_MAP: Record<CropSpecies, CropMeta> = {
  APPLE: {
    species: "APPLE",
    label: "사과나무",
    category: "EXAM_REVIEW",
    categoryLabel: "수험 · 자격증",
    fruitColor: "#E5484D",
    accentColor: "#FF8566",
    leafColor: "#3D9A50",
    shortDesc: "단단한 기본기와 다회독의 상징",
  },
  GRAPE_OLIVE: {
    species: "GRAPE_OLIVE",
    label: "포도 · 올리브",
    category: "READING",
    categoryLabel: "독서 · 사유",
    fruitColor: "#7E57C2",
    accentColor: "#B388FF",
    leafColor: "#5C8D58",
    shortDesc: "매일의 문장과 깊은 사유의 기록",
  },
  SUNFLOWER_WHEAT: {
    species: "SUNFLOWER_WHEAT",
    label: "해바라기 · 밀",
    category: "SKILL_WORK",
    categoryLabel: "직장인 스킬업",
    fruitColor: "#F59E0B",
    accentColor: "#FDE047",
    leafColor: "#4D7C0F",
    shortDesc: "실무 역량과 커리어 생산성의 축적",
  },
  HERB_LAVENDER: {
    species: "HERB_LAVENDER",
    label: "허브 · 라벤더",
    category: "ROUTINE",
    categoryLabel: "습관 · 루틴",
    fruitColor: "#8B5CF6",
    accentColor: "#C4B5FD",
    leafColor: "#2F855A",
    shortDesc: "100일 꾸준함이 만드는 평온한 향기",
  },
};

export interface StudyRoomMeta {
  roomType: StudyRoomType;
  roomId: string;
  title: string;
  subtitle: string;
  sceneTone: "forest" | "night" | "campfire" | "greenhouse" | "solo";
}

export const STUDY_ROOM_CATALOG: StudyRoomMeta[] = [
  {
    roomType: "SAME_TREE",
    roomId: "room-same-tree-housing",
    title: "같은 나무 방",
    subtitle: "주택관리사 · 같은 목표를 키우는 이웃",
    sceneTone: "forest",
  },
  {
    roomType: "NIGHT_OWL",
    roomId: "room-night-owl",
    title: "심야 · 새벽 방",
    subtitle: "고요한 밤 스탠드 불빛 아래 함께 몰입",
    sceneTone: "night",
  },
  {
    roomType: "CAMPFIRE_CRAM",
    roomId: "room-campfire-cram",
    title: "마감 임박 캠프파이어",
    subtitle: "시험·마감 직전 타닥이는 모닥불 동행",
    sceneTone: "campfire",
  },
  {
    roomType: "OPEN_QUIET",
    roomId: "room-open-quiet",
    title: "조용한 온실 방",
    subtitle: "누구나 말없이 앉아 쉬고 집중하는 공간",
    sceneTone: "greenhouse",
  },
  {
    roomType: "SOLO",
    roomId: "room-solo-desk",
    title: "혼자 보기 (나만의 서재)",
    subtitle: "오직 나의 책상과 타이머에만 온전히 집중",
    sceneTone: "solo",
  },
];
