# MOD-18: 연무대회(3전 2선승 · 금낭 3종 · 예측 주화) & 공적(전공) 상점 8종 실서버 DB 영속화

## 1. 목적 및 레퍼런스 출처
- **출처**: 《삼국지: 천하결전》 공식 게임가이드(`newslg-kr.biligames.com`) — 연무대회(3부대 Bo3 · 7라운드 금낭 3종 · 전지역 토너먼트 예측 주화) & 공적(전공) 상점 8종 주간 한도.
- **목표**: `YanwuArenaAndMeritShopPanel.tsx`에 남아 있던 클라이언트 전용 `useState` 목 상태(`merit=2400`, `boughtMap`, `rankPoints`, `predictionCoins`)를 전면 제거하고 **Supabase `vertical_game.players`** 실서버 DB로 영속화한다.

## 2. 핵심 규칙 (SSOT: `cheonha-yanwu-and-merit-shop-policy.ts`)
1. **연무대회 Bo3**: 일일 최대 5회(`YANWU_DAILY_MATCH_LIMIT`, KST 일일 초기화), 승리 시 승점 +40·전공 +450·황금 +120, 패배 시 승점 +10.
2. **예측 주화**: 기본 6,000주화, 적중 시 `×1.5`, 실패 시 `×0.7` 환급 후 `buildings_json.yanwu_and_merit_shop.predictionCoins`에 영속화.
3. **공적 상점 8종 실제 지급**: `vertical_game.players.merit_points` 차감 + ISO 주간 한도(`weekKey`) 검증 후 실제 자원(`gold`/`stone`/`food`/`tactic_points`) 및 대장간/말시장 재료(`buildings_json.forge_and_stable`의 철영사·연마석·상마령)까지 즉시 지급.

## 3. 실서버 데이터 흐름
- **액션**: `apps/game-slg/src/app/actions/cheonha-mod18.actions.ts` (`runYanwuBo3MatchAction`, `placeYanwuPredictionAction`, `buyMeritShopItemAction`)
- **DB 매핑**: `PlayerEntity.yanwuAndMeritShop` (`game-models.ts`, `mappers.ts`)
- **UI**: `YanwuArenaAndMeritShopPanel.tsx` ← `ArenaAndStrategistModal.tsx` (`player` prop 전달).
