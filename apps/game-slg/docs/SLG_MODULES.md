# PosMul SLG 모듈 지도 및 리팩토링 로드맵 (`SLG_MODULES.md`)

> 최종 갱신: 2026-12-25 · 대상 앱: `apps/game-slg`
> **목적**: "어느 파일이 뭘 담당하고, 데이터가 어디에 저장되는지" 1분 안에 파악하기 위한 기술 지도입니다.

---

## 1. 현재 코드베이스 실측 진단 (복잡도의 원인)

- 전체 규모: UI 컴포넌트 **79개**, 도메인 서비스 **62개**, 서버 액션 **7개**, 훅 **8개**
- **비대화 병목 파일 Top 4** (`AGENTS.md` 권장 기준: UI 500줄 이하):
  1. `src/presentation/components/GameViewportClient.tsx` — **218 KB (~4,700줄)** ← 모든 상태·폴링·모달·게스트/실서버 분기가 집중됨
  2. `src/application/guest-local-engine.ts` — **241 KB** ← 게스트 로컬 시뮬레이션 전체
  3. `src/presentation/components/TileInspectorSheet.tsx` — **93 KB** ← 타일 클릭 인스펙터
  4. `src/presentation/hooks/useGuestPlayMode.ts` — **76 KB** ← 게스트 모드 상태 관리

---

## 2. 4대 핵심 모듈 파일 매핑

| 모듈 | 도메인 규칙 (`src/domain/services/`) | 애플리케이션 (`src/application/`) | 서버 액션 (`src/app/actions/`) | 주요 UI (`src/presentation/components/`) |
| :--- | :--- | :--- | :--- | :--- |
| **A. 진입 & 편성** | `season-macro-policy.ts`, `squad-composition-v3.ts`, `roster-30-generals-v3.ts`, `general-progression.ts` | `guest-preview-snapshot.ts` | `game.actions.ts` (`joinSeasonAction`, `configureSquadAction`) | `AuthOnboardingModal.tsx`, `SquadBarracksModal.tsx`, `HeroDetailSheet.tsx`, `RightSquadsHud.tsx` |
| **B. 내성 성장** | `castle-buildings-policy.ts`, `castle-inner-land-policy.ts`, `morale-and-wounded.ts` | `castle-inner-land-engine.ts` | `game.actions.ts` (`upgradeBuildingAction`, `recruitTroopsAction`), `multiplayer.actions.ts` (`syncInnerCastleLandAction`) | `CastleInteriorModal.tsx`, `CastleInnerLandPanel.tsx`, `TopResourceBar.tsx` |
| **C. 월드맵 & v3 전투** | `combat-v3-simulator.ts`, `combat-v3-battle-adapter.ts`, `combat-v3-tactics.ts`, `combat-v3-effects.ts`, `combat-v3-replay-timeline.ts`, `territory-policy.ts` | `guest-local-engine.ts` | `game.actions.ts` (`dispatchMarchAction`, `abandonTileAction`), `multiplayer.actions.ts` (`startServerCommandQueueAction`) | `HexMapCanvas.tsx` (`presentation/canvas/`), `TileInspectorSheet.tsx`, `BattleReplayStage.tsx`, `BattleReportModal.tsx`, `ActiveMarchesHud.tsx` |
| **D. PosMul 시즌·기부** | `mountain-3lane-map.service.ts`, `season-3day-timeline.service.ts`, `siege-donation-ledger.service.ts`, `faction-lane-buff.service.ts` | — | `multiplayer.actions.ts`, `social.actions.ts` | `ThreeLaneCommandModal.tsx`, `Season3DayWarModal.tsx`, `DonationSiegeModal.tsx`, `AllianceModal.tsx` |

> **공통 오케스트레이터**: `GameViewportClient.tsx` + `GameModalLayer.tsx` + `BottomCommandDock.tsx` + `LeftRailIconsHud.tsx`

---

## 3. 데이터 저장 위치 (Supabase DB vs `localStorage` 한눈에 보기)

| 데이터 항목 | 로그인(실서버) 저장 위치 | 게스트 모드 저장 위치 | 비고 |
| :--- | :--- | :--- | :--- |
| 플레이어 자원·전각·부상병 | Supabase `vertical_game.players` | `localStorage` (`guest-local-engine`) | 3초 폴링(`getWorldSnapshotAction`)으로 동기화 |
| 내성 토지 (레벨·자원변환·둔전) | Supabase `vertical_game.players.buildings_json.inner_land` + `localStorage` 캐시 | `localStorage` (`slg_inner_land_v2_*`) | `syncInnerCastleLandAction`으로 DB 영구 동기화 완료 |
| 무장 레벨·경험치·체력 | Supabase `vertical_game.player_generals` | `localStorage` | 내성 전투/둔전 결과도 `syncInnerCastleLandAction` 반영 |
| 부대 병력·편성 | Supabase `vertical_game.squads` | `localStorage` | `configureSquadAction` / `syncInnerCastleLandAction` |
| 세력 라운지·사전등록 | Supabase `vertical_game.players` (`lounge_faction` 등) | `localStorage` | `saveLoungeSelectionAction` |
| 120×120 3라인 확장 타일 오버레이 | 메모리 Ref (`threeLaneLocalOverlayRef`) | `localStorage` | **주의**: 실서버 DB 40×40 스냅샷과 분리돼 있음 (추후 통합 대상) |
| 내성 전투 v3 리플레이 기록 | `localStorage` (`innerLandLedger.battleReports`, 최근 15건) | `localStorage` | DB `battle_reports` 테이블 통합은 추후 과제 |

---

## 4. `GameViewportClient.tsx` 단계별 다이어트 로드맵

> **원칙**: 각 단계는 **기능 변화 0**인 순수 리팩토링 턴으로 진행하고, 매 단계 `tsc → test → lint` 통과를 확인합니다.

- [x] **Step 1 — 내성 토지 훅 분리 (`useInnerCastleLand.ts`)**
  - `GameViewportClient.tsx`에서 `innerLandLevels`, `innerLandTypes`, `innerLandTuntianUsed`, `innerLandLedger`, `persistInnerLandState`, `handleBattleInnerLand`, `handleExecuteInnerLandTuntian`, `handleConvertInnerLand`를 별도 훅으로 추출.
- [x] **Step 2 — HUD 보류 버튼 Feature Flag 분리 (`SLG_FEATURE_FLAGS`)**
  - `SLG_SCOPE.md`의 Phase 2 보류 모달 버튼들을 `SLG_FEATURE_FLAGS.ENABLE_PHASE2_PANELS` 플래그 뒤로 숨기고 중복 내성 버튼을 제거해 메인 화면을 핵심 기둥 중심으로 단순화 완료.
- [x] **Step 3 — 월드맵 행군/오버레이 훅 분리 (`useWorldMarch.ts`)**
  - `threeLaneLocalOverlayRef`, `persistThreeLaneOverlay`, `refreshWorld`, 3초 폴링, 실시간 구독 로직을 독립 훅으로 추출 완료.
- [x] **Step 4 — `TileInspectorSheet.tsx` 분할**
  - 내 점령 영토 관리 블록(소탕·둔전·막사·축성·토지 개발·전보 확인·도로 전환/취소·포기)을 `TileOwnedActionsPanel.tsx`로 분리 완료.
