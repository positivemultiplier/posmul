# MOD-33: 《삼국지: 천하결전》 시즌 신규 전법 4대 훅 (`combat-v3` 직결)

## 1. 배경 및 공식 레퍼런스
- 출처: `CHEONHA_BENCHMARK_DEV_SPEC.md:73-79` (공식 시즌 신규 무장·전법 4대 핵심 메커니즘)
  1. **누적 병력 피해 트리거** (`검소한 소복`, `사생결의`): 누적 병력 피해 기반 공방 보정 (`+6%`)
  2. **출혈 스택 임계치 결산** (`자오의 묘책`, `출혈`): 스택 임계치 즉시 결산 (`+8%`)
  3. **속성 탈취** (`권력의 상징`, `남방의 칼날`): 아군 `+5%` · 적군 `-5%` 동시 보정
  4. **후반 폭딜 지연 지휘** (`심연의 잠룡`): 4·6·8턴 지연 폭딜 보정 (`+7%`)

## 2. 구현 및 전투 엔진 연결
- **정책 SSOT**: `src/domain/services/cheonha-season-tactic-hooks.ts` (`evaluateSeasonTacticHooks`)
- **전투 엔진 직결**: `src/domain/services/combat-v3-battle-adapter.ts` (`simulateBattleWithV3`의 `atkFinalMult`, `defFinalMult` 및 전보 `ruleNotes` 배지 반영)

## 3. 검증 기준
- `cheonha-season-tactic-hooks.test.ts` 3건 PASS (중립 폴백 · 출혈+속성탈취 양방향 보정 · 누적피해+후반폭딜)
- `tsc --noEmit` exit=0, ESLint 0 errors, 전체 Jest 스위트 PASS
