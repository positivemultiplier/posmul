# MOD-19: 사창점병(1~10장) · 군략대(전략 카드 6종 쿨타임) · 연의(역사 사건 4종) 실서버 DB 영속화

## 1. 목적 및 레퍼런스 출처
- **출처**: 《삼국지: 천하결전》 공식 가이드 — 사창점병(沙場點兵 1~10장 전술 돌파), 군략대(軍略臺 6종 전략 카드), 연의(演義 시즌 역사 사건 4종).
- **목표**: `BattleDrillAndStrategyPanel.tsx`의 클라이언트 전용 `useState` 목 상태를 전면 제거하고, **Supabase `vertical_game.players.buildings_json.drill_strategy_romance`** 및 실제 자원/대장간 재료 보상으로 영속화한다.

## 2. 핵심 규칙 (SSOT: `cheonha-drill-strategy-romance-policy.ts`)
1. **사창점병 1~10장**: 최초 클리어 시 동전/황금 + 전법점(+150/+250) 실제 지급, 7~9장은 말 시장/대장간 재료(`상마령 +1`, `철영사 +2`, `연마석 +2`)까지 `forge_and_stable`에 연동 지급.
2. **군략대 6종 전략 카드**: 카드별 24h/48h 쿨타임 검증 후 `activeStrategyCardId`와 `strategyCooldownUntilById`를 DB 영속화.
3. **연의 역사 사건 4종**: 1회성 수령 검증 후 황금(+200~+600) 실제 지급 및 `claimedRomanceIds` 기록.

## 3. 실서버 데이터 흐름
- **액션**: `apps/game-slg/src/app/actions/cheonha-mod19.actions.ts` (`attemptBattleDrillStageAction`, `activateStrategyBoardCardAction`, `claimRomanceEventAction`)
- **DB 매핑**: `PlayerEntity.drillStrategyRomance` (`game-models.ts`, `mappers.ts`)
- **UI**: `BattleDrillAndStrategyPanel.tsx` ← `ExpeditionModal.tsx` (`player` prop 전달).
