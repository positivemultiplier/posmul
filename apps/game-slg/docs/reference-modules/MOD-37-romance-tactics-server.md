# MOD-37: 《한실의 융성》 연의 전법 (6종 중 4종 장착 · 특성 포인트 분배 · 실서버 전투 직결)

> 기준 출처: `CHEONHA_BENCHMARK_DEV_SPEC.md` (한실의 융성 · 연의 전법 6종 중 4종 선택 + 특성 포인트)  
> 영속화 경로: `vertical_game.players.buildings_json.romance_tactics`

## 1. 구현 범위 (실서버 SSOT · Zero Mock)
- **도메인 정책 (`src/domain/services/cheonha-romance-tactics-policy.ts`)**
  - 6종 연의 전법 카탈로그 (`화공 연환`, `철벽 방진`, `질풍 돌격`, `파성 공성술`, `인덕 구휼`, `매복 역습`)
  - 최대 4종 동시 장착(`MAX_EQUIPPED_ROMANCE_TACTICS = 4`), 각 전법 특성 Lv.1~3 강화/회수, 무료 초기화
  - 특성 포인트 서버 산출(`computeAvailableRomanceTraitPoints`): 기본 8pt + 연의 사건 클리어·전공 해금(최대 12pt)
- **실서버 액션 (`src/app/actions/cheonha-mod37.actions.ts`)**
  - `updateRomanceTacticsAction`: `TOGGLE_EQUIP` / `UPGRADE` / `DOWNGRADE` / `RESET` 처리 후 `buildings_json.romance_tactics` DB 영속화 및 최신 `WorldSnapshotDto` 반환
- **실서버 전투 엔진 직결 (`cheonha-progression-combat-bonus.ts` → `world-session.use-cases.ts`)**
  - 장착·강화된 연의 전법의 공격력(`offenseMult`), 방어력(`defenseMult`), 공성 피해(`siegeMult`) 보너스가 실서버 야전 및 성채 공성 전투에 즉시 합산
- **UI (`src/presentation/components/RomanceTacticsPanel.tsx` → `ArenaAndStrategistModal.tsx`)**
  - AI 군사/시나리오 탭에 6종 카드, `장착 N/4`·`특성 N/12pt`·`무료 초기화` 및 실시간 합산 전투 보너스 바 배치

## 2. 검증
- `src/domain/services/__tests__/cheonha-romance-tactics-policy.test.ts` 단위 테스트
- `npx tsc --noEmit`, `npx eslint`, `npx jest --runInBand` 전체 통과
