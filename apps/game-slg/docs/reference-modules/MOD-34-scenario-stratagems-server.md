# MOD-34: 경기 전용 동맹 계책 5종 & 난세의 봉화 개인 능력 4종 실서버 DB 영속화

## 1. 배경 및 공식 레퍼런스
- 출처: `CHEONHA_BENCHMARK_DEV_SPEC.md:61-67` (《삼국지: 천하결전》 「한실의 융성」·「남군의 봉화」 시나리오 확장 계책)
  - **경기 전용 동맹 계책 5종** (동시 1종 활성 · 전공 200 · 30분 쿨타임): `급행군`, `침략의 불길`, `빠른 건설`, `절대 반격`, `긴급 징병(경기)`
  - **난세의 봉화 개인 능력 4종 확장** (매일 일일 2회 충전): `질주`, `연합`(전공 +150), `터득`(전법점 +400), `재편성`(예비병 +800)

## 2. 데이터 계약 (DB ↔ Domain ↔ UI)
- **DB 저장 키**: `vertical_game.players.buildings_json.scenario_stratagems` + `merit_points`, `tactic_points`, `reserve_troops`
- **도메인 모델**: `PlayerEntity.scenarioStratagems` (`game-models.ts`), `mapPlayer` (`mappers.ts`)
- **정책 SSOT**: `cheonha-scenario-stratagems-policy.ts`
- **서버 액션**: `activateScenarioAllianceStratagemAction`, `useScenarioPersonalAbilityAction` (`cheonha-mod34.actions.ts`)
- **UI 패널**: `ScenarioStratagemsPanel.tsx` (실서버 발동 버튼 및 쿨타임/일일 횟수 표시)

## 3. 검증 기준
- `cheonha-scenario-stratagems-policy.test.ts` (동맹 계책 쿨타임/예비병 지급 · 개인 능력 일일 횟수 차감/전법점 지급)
- `tsc --noEmit` exit=0, ESLint 0 errors, 전체 Jest 스위트 PASS
