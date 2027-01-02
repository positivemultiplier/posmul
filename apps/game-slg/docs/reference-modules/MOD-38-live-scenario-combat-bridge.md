# MOD-38: 실서버 시나리오 계책 · 요충지/부흥 · 연의 구휼 전투·행군 통합 브리지

> 기준 출처: `CHEONHA_BENCHMARK_DEV_SPEC.md` (경기 동맹 계책 5종 · 난세의 봉화 개인 능력 · 중립 요충지/[부흥의 시작] · 연의 전법 구휼)  
> 연동 대상: `command.use-cases.ts` (실서버 행군 출진) & `world-session.use-cases.ts` (실서버 전투 정산 & 예비병 회수)

## 1. 구현 범위 (실서버 엔진 직결 · Zero Mock)
- **단일 출처 브리지 (`src/domain/services/cheonha-live-scenario-modifiers.ts`)**
  - `resolveLiveScenarioModifiers({ player, nowMs, isCitySiege })`:
    - **행군 속도(`marchSpeedMult`)**: MOD-34 `급행군(+25%)` · `질주(+20%)` · MOD-35 `요충지 보급선(개당 +5%, 최대 +15%)` · `[부흥의 시작](+10%)` (상한 2.0×)
    - **공성 피해(`siegeDamageMult`)**: MOD-34 `침략의 불길(+15%)` (성채·적 주성 공성 시 적용)
    - **전투 방어(`defenseMult`)**: MOD-34 `절대 반격(+10%)` · MOD-35 야외 전술 구조물 소탕 사기(개당 +2%, 최대 +6%)
    - **부상병 회수율(`woundedRecoveryRatio`)**: MOD-37 `인덕 구휼(+4~12%)` · MOD-34 `절대 반격(+15%)` · MOD-35 `[부흥의 시작](+5%)` (상한 35%)
  - `computeRecoveredWoundedTroops`: 손실 병력 기반 예비병 즉시 회수량 산출
- **실서버 유스케이스 직결**
  - `command.use-cases.ts`: 출진 행군 소요 시간에 `scenarioMods.marchSpeedMult` 반영
  - `world-session.use-cases.ts`: 전투 `externalDefenseMult`·`externalSiegeMult` 반영, 전투 종료 후 `vertical_game.players.reserve_troops`에 부상병 즉시 회수 DB 업데이트, 전보 요약에 `⚡ [시나리오 버프: ... · 부상병 +N명 회수]` 자동 기록

## 2. 검증
- `src/domain/services/__tests__/cheonha-live-scenario-modifiers.test.ts` 단위 테스트
- `npx tsc --noEmit`, `npx eslint`, `npx jest --runInBand` 전체 통과
