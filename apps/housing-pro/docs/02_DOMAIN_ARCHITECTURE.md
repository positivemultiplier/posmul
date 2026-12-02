# [문서 2] `02_DOMAIN_ARCHITECTURE.md` — DDD 도메인 모델 및 시스템 아키텍처 (Housing-Pro 믹싱 정본 v1.0)

> **기준일**: 2026-11-30 | **아키텍처 스타일**: Tier 2 Clean Feature Slice + Strangler Fig ([AGENTS.md](../AGENTS.md) 준수)

---

## 1. Bounded Contexts (6대 바운디드 컨텍스트 & 코드 매핑)

기존 대형 파일(`study-curriculum-store.ts`, `ypt-focus-overlay.tsx`, `study/planner/page.tsx`)에 새 기능을 직접 덧붙이지 않고(Strangler Fig), 아래 6개 컨텍스트를 순수 도메인(`src/domain/`), 서버 액션(`src/app/actions/`), 500줄 이하 UI(`src/components/`)로 분리합니다.

| Bounded Context | 핵심 책임 | 디렉토리 위치 |
| :--- | :--- | :--- |
| **`PlannerContext`** | 범용 프로젝트(`SeedProject`), 계층형 `StudyUnit`, 회독 로그, `O/★/X` 취약도, 망각곡선(`forgetting-curve.ts`), 4대 페르소나 프리셋 | `src/domain/planner/`, `src/components/planner/` |
| **`GardenContext`** | 일일 3×3/4×4 밭(`DailyField`, `PlotCell`), 수확·빙고·풍년·이월 규칙, 거목(`BigTree`) 4단계 진화, 잡초 생성기 | `src/domain/garden/`, `src/components/garden/` |
| **`StudyRoomContext`** | 집중 세션(`FocusSession`), Supabase Realtime Presence, 스마트 방 매칭, 반딧불이·이슬 방명록, 앰비언트 BGM | `src/domain/study-room/`, `src/components/study-room/` |
| **`AIGardenerContext`** | BYO-LLM v1.0 표준 프롬프트 빌더, Zod 검증 파서, 파싱 실패 재요청 프롬프트, 3회 개입 트리거, 향후 MCP 어댑터 | `src/domain/ai-gardener/`, `src/components/ai-gardener/` |
| **`ArchiveContext`** | 열매 메모리(`FruitMemory`), Markdown/JSON Exporter, 노력 증명서, 기존 기출 지식 그래프·합격 통계 통합 | `src/domain/archive/`, `src/components/archive/` |
| **`PosMulBridgeContext`** | `.posmul.com` SSO, `economy.grant_vertical_pmp_capped` 원장 적립, `posmul.com` 예측/힐링룸 포털 링크 (환경변수 기반) | `src/lib/auth-provision.ts`, `src/app/actions/study-economy.actions.ts` |

---

## 2. 핵심 도메인 엔티티 (Core Data Model)

```typescript
export type ProjectCategory = "EXAM_REVIEW" | "READING" | "SKILL_WORK" | "ROUTINE";
export type CropSpecies = "APPLE" | "GRAPE_OLIVE" | "SUNFLOWER_WHEAT" | "HERB_LAVENDER";
export type MasteryMark = "NONE" | "O" | "STAR" | "X";

export interface SeedProject {
  id: string;
  userId: string;
  category: ProjectCategory;
  cropSpecies: CropSpecies;
  title: string;
  description?: string;
  targetRounds: number;        // 예: 10회독, 완독(1), 100일 루틴
  isPublicTemplate: boolean;   // 목차 템플릿 공유 여부
  bigTreeId: string;           // 연결된 장기 거목
  legacyBookId?: string;       // 기존 housing-pro 교재/과목 프리셋 연동 키
  createdAt: string;
}

export interface StudyUnit {
  id: string;
  projectId: string;
  parentId: string | null;     // 계층형 트리 지원
  orderIndex: number;
  title: string;
  completedRounds: number;
  targetRounds: number;
  masteryMark: MasteryMark;    // NONE / O / STAR / X
  estimatedMinutes: number;
  scheduledDate: string | null;
  lastReviewedAt: string | null;
  nextForgettingReviewAt: string | null; // 에빙하우스 1/3/7/14/30일 잡초 트리거
}

export interface DailyField {
  id: string;
  userId: string;
  date: string;                // YYYY-MM-DD (KST 04:00 논리 일자 기준)
  gridSize: 3 | 4;             // 기본 3x3, 확장 4x4
  selfPredictedCount: number | null; // 아침 자기 예측(Self-Calibration)
  selfCalibrationClaimed: boolean;
  cells: PlotCell[];
  bingoLinesCompleted: number;
  isFullHarvest: boolean;
}

export interface PlotCell {
  index: number;               // 0~8 (또는 0~15)
  projectId: string | null;
  studyUnitId: string | null;
  title: string;
  cellType: "NORMAL" | "WEED_REVIEW" | "CARRYOVER";
  cropSpecies: CropSpecies;
  status: "EMPTY" | "PLANTED" | "WILTING" | "HARVESTED" | "GOLDEN_HARVESTED";
  harvestedAt: string | null;
}

export interface BigTree {
  id: string;
  userId: string;
  projectId: string | null;
  title: string;
  species: CropSpecies;
  totalNutrients: number;      // 밭 수확 + 빙고 + 고급 거름 누적치
  totalFocusMinutes: number;
  branchCount: number;         // 완료 단위마다 가지 성장
  fruitCount: number;          // 목표 달성 시 과일 생성
  goldenFruitCount: number;    // 초과 달성 / 잡초 복습 / 고급 거름
  isWilting: boolean;          // 전날 미완료 이월 시 가뭄 상태 (익일 완료 시 회복)
  stage: 1 | 2 | 3 | 4;        // 씨앗~새싹 -> 어린 묘목 -> 풍성한 과수 -> 거목·세계수
  isArchivedToForest: boolean; // 완주 후 '나의 숲' 이관 여부
}

export interface FocusSession {
  id: string;
  userId: string;
  roomId: string;
  roomType: "SAME_TREE" | "NIGHT_OWL" | "CAMPFIRE_CRAM" | "OPEN_QUIET" | "SOLO";
  targetCellIndex: number | null;
  studyUnitId: string | null;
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
  grade: "NORMAL" | "GOLDEN";
  aiPromptQuestion: string;
  userReflection: string;
  aiSummaryTags: string[];
  createdAt: string;
}

// 미결 항목(TBD) BM 스텁: 현재 전 기능 개방
export interface UserPlanCapabilities {
  plan: "FREE_OPEN_BETA" | "PRO_FUTURE";
  maxGridSize: 3 | 4;
  enableMcpBridge: boolean;
  enableTimelapseExport: boolean;
}
```

---

## 3. DB 스키마 설계 (`vertical_housing` 확장 — 결정 2-A)

PosMul 헌법의 **Schema-per-BC** 원칙을 준수하여 `public` 스키마를 오염시키지 않고, 기존 `vertical_housing` 스키마에 범용 성장 테이블 6종과 이슬 방명록 테이블 1종을 추가합니다. 모든 테이블은 RLS 활성화 및 `(select auth.uid()) = user_id` 정책을 강제합니다.

1. `vertical_housing.seed_projects` — 범용 학습/성장 씨앗 프로젝트
2. `vertical_housing.big_trees` — 영구 누적 거목 (4단계 진화, 나의 숲 이관)
3. `vertical_housing.study_units` — 계층형 목차 단위 & `O/★/X` 숙련도 & 망각곡선 예정일
4. `vertical_housing.daily_fields` — 일일 3×3/4×4 밭(JSONB `cells`, 자기 예측, 빙고·풍년 상태)
5. `vertical_housing.focus_sessions` — 스터디룸 집중 세션 및 반딧불이 교감 기록
6. `vertical_housing.fruit_memories` — 열매 아카이브 (소크라테스식 회고 & 태그 지식 카드)
7. `vertical_housing.study_room_dew_notes` — 스터디룸 이슬 방명록 (날짜 키 기반 아침 초기화)

---

## 4. 경제·보상 흐름 및 보안 계약 (Economic & Security Contract)

- **PMP 채굴 원천 (v3.0 헌법 준수 — `PMC` 직접 지급 전면 금지):**
  - 일일 밭 수확 (`+10 PMP`), 잡초 복습 (`+15 PMP`), 빙고 완성 보너스 (`+20 PMP`), 아침 자기 예측 적중 (`+25 PMP`), 타이머 종료 고급 거름 회고 (`+15 PMP`), 기존 AI 스캔 (`+40 PMP`)·O/X (`+10 PMP`)·문제풀이 (`+5 PMP`).
- **원자적 일일 한도 통제:** 모든 보상은 반드시 서버 세션(`supabase.auth.getUser()`) 확인 후 `economy.grant_vertical_pmp_capped` 단일 DB RPC로 적립하며, **일일 최대 300 PMP Hard Cap**과 `economy.pmp_pmc_transactions` 원장 기록을 보장합니다.
- **PMP → PMC 전환:** `pro.posmul.com`에서는 오직 `PMP`만 채굴하며, 본진 `posmul.com` 예측 마켓 참여를 통해서만 `PMC`로 전환됩니다.
- **어뷰징 방지 정책:** 복잡한 가짜 타이머 감지 휴리스틱은 초기 보류하되, 서버 인증·IDOR 차단(`params.userId` 폴백 금지)·일일 300 PMP Hard Cap은 상시 가동하며 이벤트 파이프라인을 확장 가능하게 유지합니다.
