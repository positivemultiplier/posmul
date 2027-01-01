# MOD-08: 《삼국지: 천하결전》 공식 가이드 핵심 루프 (개척·체력·병법·전법·휴군·배구일전·정산)

- **영역**: `[개척/육성/전투/실서버]`
- **레퍼런스 출처**: 《삼국지: 천하결전》 공식 H5 게임가이드 (`https://newslg-kr.biligames.com/gameguide/h5/#/`)
- **상태**: 구현 완료 (`9326736e`, `63464067`)

## 1. 핵심 규약 (재구현 SSOT)
1. **개척 권장 레벨 & 패배 향상 가이드**
   - Lv.5→15 / Lv.6→20 / Lv.7→25 / Lv.8→30 (초보 +1~3 권장).
   - 전투 패배 또는 난이도 위험 시 `[적군이 너무 강합니다! → 향상 방법]`(레벨업·전법 강화·진형·병종 상성·장비) 바로가기 제공.
2. **체력 `200/240` · 저레벨 길뚫기 `20/10/0` · 닭구이/오미자**
   - 기본 체력 상한 `200` (진군 직업 `240`), 자연 회복 `1pt / 3분`, 마이너스 체력(`<0`) 시 귀환 외 모든 행동 잠금.
   - 중립 저레벨 토지 길뚫기 체력 차등 소모 (`20 / 10 / 0`), PvP `20`.
   - `닭구이`(+60, 부대 내 Lv.30 이상 무장 포함 시 불가) · `오미자`(일 3회 제한, 레벨 무관) 실서버 DB 영속화(`buildings_json.omiza_daily`).
3. **전법 초기화(동전 100% 반환) · 무장 레벨 치환(낮은 체력 승계)**
   - 보조 전법 2슬롯 해제 시 투자 동전 100% 반환(`resetGeneralTacticsAction`).
   - 무장 치환 시 `level/exp` 교환 + 두 무장 중 `Math.min(staminaA, staminaB)` 승계, 초보자 보호 외 금화 100(`swapGeneralLevelsAction`).
4. **병법(兵法) 3슬롯 · 10회 전용 천장**
   - 슬롯1 `Lv.25 / 10,000` · 슬롯2 `Lv.30 / 30,000` · 슬롯3 `Lv.35 / 50,000`, 재연구 5,000 동전.
   - 10회차 전용 병법 확정(이후 3회마다 보장), 10회 초과 잔편 제외, 20회 초과 수기 제외, 3지선다 선택 후 `buildings_json.bingfa_by_pg` DB 영속화.
5. **PvP 휴군(休軍) 스택 · 열세 동맹 `[배구일전]` · 내성 둔전 20회 · 시즌 `80:20` 정산**
   - PvP 중상 시 휴군 +3스택(스택당 10분, 최대 20스택, 중상 시간 `+스택분`), `buildings_json.pvp_rest_fatigue` 저장.
   - 출생주(`STARTING`) 패업치 `< 150` 열세 동맹 PvP 손실 병력의 50% 군량 자동 반환.
   - 내성 둔전 누적 최대 `20회`, 시즌 정산 `개인 80% + 동맹 20%`, S1 공식 7대 조합 원클릭 편성 및 천하지도 `사건 회고` 타임라인.

## 2. 연결 파일 맵 (재구축 체크리스트)
- **SSOT**: `src/domain/services/cheonha-official-guide-policy.ts`, `src/domain/services/cheongyeol-bingfa.ts`, `src/domain/services/castle-inner-land-policy.ts`
- **실서버 엔진/액션**: `src/application/use-cases/command.use-cases.ts`, `src/application/use-cases/world-session.use-cases.ts`, `src/app/actions/game.actions.ts`, `src/app/actions/multiplayer.actions.ts`, `src/infrastructure/repositories/mappers.ts`
- **UI**: `OfficialDeckPresetModal.tsx`, `GeneralBingfaSection.tsx`, `GeneralTrainingPanel.tsx`, `SquadEditorWorkspace.tsx`, `EmptyTileQuickOverlay.tsx`, `BattleResultOverviewTab.tsx`, `WorldAtlasModal.tsx`
- **테스트**: `src/domain/__tests__/cheonha-official-guide-policy.test.ts`, `src/__tests__/cheongyeol-bingfa.test.ts`
