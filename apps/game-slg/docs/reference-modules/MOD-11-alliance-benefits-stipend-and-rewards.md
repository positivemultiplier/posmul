# MOD-11: 동맹 혜택 (성지 점령 일일 봉록 수령 · 공성 참여/점령 보상 · 동맹 공헌)

- **영역**: `[동맹/혜택/실서버]`
- **레퍼런스 출처**: 《삼국지: 천하결전》 공식 가이드 — 동맹 혜택(`2033882340036730882`)
- **상태**: 구현 중 (`deploy-20270102-008`)

## 1. 핵심 규약 (재구현 SSOT)
1. **동맹 성지 점령 일일 봉록(세금) 수령**
   - 소속 동맹이 점령 중인 성지 등급별 일일 봉록 합산:
     - `Tier 1 (주도/낙양)`: 4대 자원 `+3,000` · 동전 `+1,500`
     - `Tier 2 (군성/요충지)`: 4대 자원 `+1,500` · 동전 `+800`
     - `Tier 3 (현성/관문)`: 4대 자원 `+700` · 동전 `+400`
     - 성지 미보유 동맹도 기본 동맹 격려 봉록(4대 자원 `+500` · 동전 `+300`) 지급.
   - 1일 1회 실서버 수령(`players.buildings_json.alliance_benefits.lastStipendDayKey`).
2. **동맹 성지 점령/공성 참여 보상 (성지별 1회 수령)**
   - 소속 동맹이 보유 중인 각 성지마다 공성 참여/점령 기념 보상(`금화 +1,000 · 전공 +250`)을 성지별 1회 수령 가능(`buildings_json.alliance_benefits.claimedCityRewardIds`).

## 2. 연결 파일 맵 (재구축 체크리스트)
- **SSOT**: `src/domain/services/cheonha-alliance-benefits-policy.ts`
- **실서버 DB 모델/매퍼**: `src/domain/entities/game-models.ts` (`PlayerAllianceBenefitsState`), `src/infrastructure/repositories/mappers.ts`
- **실서버 액션**: `src/app/actions/cheonha-mod11.actions.ts` (`claimAllianceDailyStipendAction`, `claimAllianceCityRewardAction`)
- **UI**: `AllianceBenefitsPanel.tsx` (`AllianceModal.tsx` 연동), `GameModalLayer.tsx`, `GameViewportClient.tsx`
- **테스트**: `src/domain/__tests__/cheonha-alliance-benefits-policy.test.ts`
