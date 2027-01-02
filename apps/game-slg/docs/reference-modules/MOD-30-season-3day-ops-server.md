# MOD-30: 72시간 3일천하 관료 보급·공병 · 핵심성 공성 · 공익 기부 원장 실서버 DB 영속화

## 1. 배경 및 해결한 빈 구멍
- 기존 `GameViewportClient.tsx`의 `Season3DayWarModal` 상태(`officerLogistics`, `coreSiegeState`, `donationLedger`, `lastSeasonReward`)가 모두 순수 클라이언트 `useState` 목으로만 동작해 새로고침 시 핵심성 공성 내구도·관료 보급·기부 약정 기록이 초기화되었다.
- `MOD-30`은 4종 3일천하 작전을 Supabase `vertical_game.players.buildings_json.season_3day_ops`에 실서버 영속화한다.

## 2. 데이터 계약 (DB ↔ Domain ↔ UI)
- **DB 저장 키**: `vertical_game.players.buildings_json.season_3day_ops`
- **도메인 모델**: `PlayerEntity.season3DayOps` (`game-models.ts`), `mapPlayer` (`mappers.ts`)
- **정책 SSOT**: `cheonha-season-3day-ops-policy.ts`
  - `hydrateSeason3DayOpsState(raw)` — `logistics`, `coreSiegeState`, `donationLedger`, `lastSeasonReward` 안전 복원
  - `applySeason3DayOpsMutation` — `TOGGLE_SUPPLY`, `TOGGLE_ENGINEERS`, `EXECUTE_CORE_SIEGE`, `RESET_CORE_SIEGE` 결정론 적용
- **서버 액션**: `executeSeason3DayOpsAction` (`src/app/actions/cheonha-mod30.actions.ts`)

## 3. UI 연결
- `GameViewportClient.tsx`: `snapshot.myPlayer?.season3DayOps` 기반 초기 복원 및 스냅샷 동기화.
- `Season3DayWarModal`의 4개 핸들러를 `handleSeason3DayOpsMutation` 단일 경로로 통합해 실서버 DB 저장.

## 4. 검증 기준
- `cheonha-season-3day-ops-policy.test.ts` (초기 폴백 · 보급선 토글 · 핵심성 공성 타격 · 초기화 결정론 검증)
- `tsc --noEmit` exit=0, ESLint 0 errors, 전체 Jest 스위트 PASS
