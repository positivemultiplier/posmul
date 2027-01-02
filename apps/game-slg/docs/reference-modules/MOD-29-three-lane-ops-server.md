# MOD-29: 3라인 산맥 전장 버프성 · 5연맹 배치 · 적 라인 정찰 실서버 DB 영속화

## 1. 배경 및 해결한 빈 구멍
- 기존 `GameViewportClient.tsx`의 3라인 전장 조작(`BuffCityQuickSheet`, `ThreeLaneCommandModal`의 버프성 점령, 4종 진영 버프 선택, 5연맹 자유 전략 배치, 적 라인 정찰)은 순수 클라이언트 `useState` 목으로만 동작해 새로고침 시 모든 전장 배치가 초기화되었다.
- `MOD-29`는 4대 3라인 전장 작전을 Supabase `vertical_game.players.buildings_json.three_lane_ops`에 실서버 영속화한다.

## 2. 데이터 계약 (DB ↔ Domain ↔ UI)
- **DB 저장 키**: `vertical_game.players.buildings_json.three_lane_ops`
- **도메인 모델**: `PlayerEntity.threeLaneOps` (`game-models.ts`), `mapPlayer` (`mappers.ts`)
- **정책 SSOT**: `cheonha-three-lane-ops-policy.ts`
  - `hydrateThreeLaneOpsState(raw)` — `cityOwners`, `buffCityStates`, `deployments`, `scoutedEnemyLanes` 안전 복원
  - `applyThreeLaneOpsMutation` — `CAPTURE_BUFF_CITY`, `SELECT_BUFF_OPTION`, `ASSIGN_FLEX_LANE`, `SCOUT_ENEMY_LANE` 4종 결정론적 적용
- **서버 액션**: `executeThreeLaneOpsAction` (`src/app/actions/cheonha-mod29.actions.ts`)

## 3. UI 연결
- `GameViewportClient.tsx`: `snapshot.myPlayer?.threeLaneOps` 기반 초기 복원 및 스냅샷 동기화.
- `BuffCityQuickSheet` 및 `ThreeLaneCommandModal`의 4개 핸들러를 `handleThreeLaneOpsMutation` 단일 경로로 통합해 실서버 DB 저장.

## 4. 검증 기준
- `cheonha-three-lane-ops-policy.test.ts` (초기 폴백 · 버프성 점령 → 버프 선택 → 적 라인 정찰 결정론 검증)
- `tsc --noEmit` exit=0, ESLint 0 errors, 전체 Jest 스위트 PASS
