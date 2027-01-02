# MOD-32: 「천하의 명성」 서버 열기치 5단계 마일스톤 보상 실서버 DB 수령

## 1. 배경 및 해결한 빈 구멍
- 기존 `ServerHeatAndStructureModal.tsx`의 `ServerHeatPill`은 《삼국지: 천하결전》 공식 이벤트 「천하의 명성」 5단계(2,000만~1억)와 PosMul PMC 기부 풀을 읽기 전용으로만 표시하고, 단계 달성 보상을 수령하는 실서버 액션이 없었다.
- `MOD-32`는 각 단계 달성 시 황금·전법점·전공을 실서버 DB에 멱등 지급하고 수령 완료 상태를 영속화한다.

## 2. 데이터 계약 (DB ↔ Domain ↔ UI)
- **DB 저장 키**: `vertical_game.players.buildings_json.server_heat_claimed_tiers` + `gold`, `tactic_points`, `merit_points`
- **도메인 모델**: `PlayerEntity.serverHeatClaimedTiers` (`game-models.ts`), `mapPlayer` (`mappers.ts`)
- **정책 SSOT**: `cheonha-server-heat-reward-policy.ts`
  - 1~5단계: 황금 `150~600` · 전법점 `300~1,500` · 전공 `100~500`
  - 미달성 단계 차단 + 중복 수령 멱등 차단
- **서버 액션**: `claimServerHeatTierRewardAction` (`src/app/actions/cheonha-mod32.actions.ts`)

## 3. UI 연결
- `ServerHeatAndStructureModal.tsx`: `ServerHeatPill` 각 단계 행에 `[보상 수령]` 실서버 버튼 및 `[수령 완료]` 배지 추가.
- `GameViewportClient.tsx`: `snapshot.myPlayer?.serverHeatClaimedTiers` 및 `claimServerHeatTierRewardAction` 핸들러 직결.

## 4. 검증 기준
- `cheonha-server-heat-reward-policy.test.ts` (유효 티어 정화 · 미달성 차단 · 지급 · 중복 차단)
- `tsc --noEmit` exit=0, ESLint 0 errors, 전체 Jest 스위트 PASS
