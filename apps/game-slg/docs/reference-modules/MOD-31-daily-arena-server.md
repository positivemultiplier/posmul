# MOD-31: 1일 연무전 Bo3 전적 · 승자 예측 · 일일 보상 실서버 DB 영속화

## 1. 배경 및 해결한 빈 구멍
- 기존 `ArenaAndStrategistModal.tsx:78-227`의 1일 연무전(블라인드 덱 제출 · 3분 승자 예측 티켓 · Bo3 경기 실행)은 순수 클라이언트 `useState` 목으로만 동작해 새로고침 시 승패 전적과 보상이 전혀 남지 않았다.
- `MOD-31`은 Bo3 경기 결산을 Supabase `vertical_game.players.buildings_json.daily_arena_state`에 영속화하고 일일 5회 한도 내 황금·전공을 실지급한다.

## 2. 데이터 계약 (DB ↔ Domain ↔ UI)
- **DB 저장 키**: `vertical_game.players.buildings_json.daily_arena_state` + `gold`, `merit_points`
- **도메인 모델**: `PlayerEntity.dailyArenaState` (`game-models.ts`), `mapPlayer` (`mappers.ts`)
- **정책 SSOT**: `cheonha-daily-arena-policy.ts`
  - 일일 5회 한도: 승리 황금 `+120` · 전공 `+150`, 패배 전공 `+40`, 예측 적중 전공 `+80` 보너스
  - 동일 `matchId` 중복 정산 멱등 차단
- **서버 액션**: `recordDailyArenaMatchAction` (`src/app/actions/cheonha-mod31.actions.ts`)

## 3. UI 연결
- `ArenaAndStrategistModal.tsx`: 헤더에 실서버 누적 전적(`승/패 · 예측 적중 · 일일 보상 n/5`) 표시, 경기 종료 시 `recordDailyArenaMatchAction` 호출 및 `onSnapshotUpdated` 동기화.

## 4. 검증 기준
- `cheonha-daily-arena-policy.test.ts` (날짜 변경 일일 횟수 리셋 · 승리+예측 보너스 지급 · 중복 matchId 차단)
- `tsc --noEmit` exit=0, ESLint 0 errors, 전체 Jest 스위트 PASS
