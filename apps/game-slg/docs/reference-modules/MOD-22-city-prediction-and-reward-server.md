# MOD-22: 기부 성채 수성 승자 예측 투표 & 적중 보상 실서버 DB 영속화

## 1. 레퍼런스 근거
- **출처**: 《삼국지: 천하결전》 공성 관전/예측 규칙(공성 개시 전 마감) + PosMul 기부 성채 수성전 연동.
- **기존 문제**: `DonationSiegeModal.tsx`가 `window.localStorage` (`posmul_slg_city_predictions_v1`)에만 예측 투표를 저장해 기기 변경 시 초기화되고, 예측 적중 시 실제 보상 수령 루프가 없었음.

## 2. 실서버 DB 영속화 구조
- **저장 경로**: `vertical_game.players.buildings_json.city_predictions`
  - `picksByCityId: Record<string, "USER" | "AI_WEI" | "AI_WU" | "NEUTRAL">`
  - `claimedCityIds: string[]` (성채별 1회 멱등 수령 보장)
- **규칙 및 실지급**:
  - 공성 개시 전(`!isUnderSiege && status !== "HOLDING" && status !== "DONATED"`)에만 투표·변경 허용.
  - `DONATED` 확정 시 실제 수성 세력과 예측이 일치하면 황금 `+500`, 전공(`merit_points`) `+300` 즉시 실서버 지급.

## 3. 연결 파일
- 도메인 정책: `src/domain/services/cheonha-city-prediction-policy.ts`
- 단위 테스트: `src/domain/services/__tests__/cheonha-city-prediction-policy.test.ts`
- 서버 액션: `src/app/actions/cheonha-mod22.actions.ts` (`voteCityPredictionAction`, `claimCityPredictionRewardAction`)
- 엔티티/매퍼: `src/domain/entities/game-models.ts` (`PlayerEntity.cityPredictions`), `src/infrastructure/repositories/mappers.ts`
- 프레젠테이션: `src/presentation/components/DonationSiegeModal.tsx`
