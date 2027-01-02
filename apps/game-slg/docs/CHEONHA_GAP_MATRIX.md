# 《삼국지: 천하결전》 공식 가이드 ↔ PosMul SLG 1:1 갭 매트릭스 (`CHEONHA_GAP_MATRIX.md`)

> **목적**: 중복 개발·무한반복을 원천 차단하고, 참고 사이트(`https://newslg-kr.biligames.com/gameguide/h5/#/`) 및 공식 벤치마크(`CHEONHA_BENCHMARK_DEV_SPEC.md`)의 모든 시스템을 우리 소스(`apps/game-slg/src/`)와 1:1로 대조·추적하는 단일 진실 공급원(SSOT).
> - 상태 범례: `✅ 실서버 완료` · `🟡 미연결(도메인만 있음)` · `🟠 로컬목(useState/localStorage)` · `❌ 미구현` · `🧹 데드코드`

---

## 1. 실서버 완료 모듈 현황 (`MOD-01 ~ MOD-29`)

| 영역 | 시스템 / 공식 가이드 항목 | 우리 소스 (도메인 · 액션 · UI) | 상태 | 비고 / 커밋 |
| :--- | :--- | :--- | :--- | :--- |
| 출정/편성 | 하단 부대 도크 · 스마트 충원 · 4구역 부대 편성실 · 5×3 스왑 | `DispatchSquadDock.tsx`, `SquadEditorWorkspace.tsx`, `smart-refill-plan.ts` | ✅ 실서버 완료 | `MOD-01~02` (`49e9c1e8`) |
| 월드맵/전보 | 120×120 Sparse Delta · 4탭 전황 인박스 · 토지 미니카드 | `cheonha-s1-world.service.ts`, `BattleReportModal.tsx`, `EmptyTileQuickOverlay.tsx` | ✅ 실서버 완료 | `MOD-03~05` (`c11c9447`) |
| 외형/치장 | 주성·행군선·깃발·연참 외형 로드아웃 DB 영속화 | `cheonha-cosmetics-persistence-policy.ts`, `cheonha-mod28.actions.ts`, `AppearanceModal.tsx` | ✅ 실서버 완료 | `MOD-06, MOD-28` (`525bb5b4`) |
| 개척/체력/병법 | 체력 200/240 · 길뚫기 0 · 병법 3슬롯(10회 천장) · 전법 100% 반환 · 배구일전 · 80:20 정산 | `cheonha-official-guide-policy.ts`, `GeneralBingfaSection.tsx`, `game.actions.ts` | ✅ 실서버 완료 | `MOD-08` (`63464067`) |
| 내성 토지 | 내성 6칸 개척 · 업그레이드 · 둔전 20회 누적 | `useInnerCastleLand.ts`, `syncInnerCastleLandAction` (`multiplayer.actions.ts`) | ✅ 실서버 완료 | 실서버 동기화 확인 |
| 내성 내정/큐 | 내성 6대 건물 실시간 건설 큐 · 내정 위탁 | `cheonha-mod17.actions.ts`, `CastleInteriorModal.tsx` | ✅ 실서버 완료 | `MOD-17` (`7ec818b3`) |
| 공성/천도/봉읍 | 예약 공성 · 동맹 성지 6칸 천도 · 봉읍 녹와 기부 · 외성 15/23칸 | `cheonha-mod09.actions.ts`, `cheonha-mod12.actions.ts`, `cheonha-mod24.actions.ts` | ✅ 실서버 완료 | `MOD-09, 12, 24` |
| 낙양 공성 대영 | NPC 성채 공성 대영 · 선전포고 · 낙양 4성문 · 전진 주둔지 | `cheonha-mod17.actions.ts`, `cheonha-mod25.actions.ts`, `CheongyeolSiegeCampModal.tsx` | ✅ 실서버 완료 | `MOD-07, 17, 25` (`a4c92503`) |
| 토벌/직업/계책 | 도적 토벌 6회 충전 · 6대 직업 전장 스킬 · 개인 계책 5종 | `cheonha-mod10.actions.ts`, `cheonha-mod12.actions.ts`, `BanditSubjugationPanel.tsx` | ✅ 실서버 완료 | `MOD-10, 12` (`843bb0a9`) |
| 동맹 혜택/루프 | 일일 봉록 · 성지 점령 보상 · 동맹 계책 4종 · 성지 건물 12종 · 보급/숙청경매/원정/5인결의/건국 | `cheonha-mod11.actions.ts`, `cheonha-mod13.actions.ts`, `cheonha-mod14.actions.ts` | ✅ 실서버 완료 | `MOD-11, 13, 14` (`c24d5141`) |
| 대장간/말시장 | 장비 제련·5연제련·연마 · 상마사 1~10급 · 명마 번식 | `cheonha-mod15.actions.ts`, `EquipmentForgeAndHorsesPanel.tsx` | ✅ 실서버 완료 | `MOD-15` (`22fadf0b`) |
| 무장 육성 | 1~5홍성 돌파 · 역사 인연 12종 · 선공 70차 · 자유 스탯 분배 | `cheonha-mod16.actions.ts`, `cheonha-mod23.actions.ts`, `GeneralTrainingPanel.tsx` | ✅ 실서버 완료 | `MOD-16, 23` (`20a8d7dd`) |
| 병종/전투엔진 | S2 8대 고급 병종·정통 · 상태이상 11종/버프 9종 · 4대 육성 보너스 전투 직결 | `cheonha-mod20.actions.ts`, `cheonha-progression-combat-bonus.ts`, `world-session.use-cases.ts` | ✅ 실서버 완료 | `MOD-20, 27` (`07a4ac53`) |
| 연무대회/공적상점 | 연무대회 Bo3(일 5회)·금낭·예측주화 · 공적 상점 8종 주간 한도 | `cheonha-mod18.actions.ts`, `YanwuArenaAndMeritShopPanel.tsx` | ✅ 실서버 완료 | `MOD-18` (`a2a6efb8`) |
| PVE/군략대/연의 | 사창점병 1~10장 · 군략대 6종 · 연의 역사 사건 4종 | `cheonha-mod19.actions.ts`, `BattleDrillAndStrategyPanel.tsx` | ✅ 실서버 완료 | `MOD-19` (`1853b23d`) |
| 패업/카드팩/예측 | S1 패업 한정 카드팩 6종(20회 천장) · 기부성채 승자예측 · S1 성지 15종 첫점령 보상 | `cheonha-mod21.actions.ts`, `cheonha-mod22.actions.ts`, `cheonha-mod26.actions.ts` | ✅ 실서버 완료 | `MOD-21, 22, 26` (`6f44718a`) |
| 3라인 전장 | 버프성 점령 · 4종 진영 버프 · 5연맹 배치 · 적 라인 정찰 | `cheonha-three-lane-ops-policy.ts`, `cheonha-mod29.actions.ts`, `GameViewportClient.tsx` | ✅ 실서버 완료 | `MOD-29` (`525bb5b4`) |
| 3일천하 전쟁 | 관료 보급·공병 · 핵심성 공성 · 공익 기부 약정 원장 | `cheonha-season-3day-ops-policy.ts`, `cheonha-mod30.actions.ts`, `GameViewportClient.tsx` | ✅ 실서버 완료 | `MOD-30` (`deploy-20270102-031`) |

---

## 2. 감사로 확인된 실제 남은 갭 (`🟠 로컬목` · `❌ 미구현` · `🧹 데드코드`)

> 아래 항목만 신규 `MOD-30+` 착수 대상입니다. 착수 전 해당 파일·라인을 재확인하고, 완료 시 1번 표로 이동합니다.

| 우선순위 | 예정 ID | 영역 | 기능 / 공식 가이드 항목 | 코드 근거 (현재 파일·라인) | 상태 | 구현 목표 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1순위** | **MOD-31** | `[연무전/예측]` | **1일 연무전 블라인드 덱 제출 · 3분 승자 예측 티켓 · Bo3 경기 전적** | `ArenaAndStrategistModal.tsx:78-200` (`setBlindHash`, `setTicket`, `setSeriesResult` 클라이언트 `useState` 전용) | 🟠 로컬목 | `buildings_json.daily_arena_state` 실서버 DB 영속화 (`cheonha-mod31.actions.ts`) |
| **2순위** | **MOD-32** | `[서버열기치]` | **서버 열기치(「천하의 명성」 5단계 2,000만~1억) & PosMul 기부 마일스톤 연동** | `CHEONHA_BENCHMARK_DEV_SPEC.md:85` · `ServerHeatAndStructureModal.tsx` 실서버 누적 미연동 | ❌ 미구현 | `buildings_json.server_heat_progress` 실서버 영속화 + 5단계 명예 보너스 실지급 |
| **3순위** | **MOD-32** | `[전투훅/메타]` | **`combat-v3` 시즌 신규 전법 4대 훅 (누적 피해 트리거 · 출혈 스택 결산 · 속성 탈취 · 지연 폭딜)** | `CHEONHA_BENCHMARK_DEV_SPEC.md:73-79` · `combat-v3-battle-adapter.ts` 미반영 | ❌ 미구현 | 신규 전법 메커니즘 4종 엔진 훅 + 결정론 단위 테스트 |
| **4순위** | **MOD-33** | `[계책/경기]` | **경기 전용 동맹 계책 5종 (`급행군·침략의 불길·빠른 건설·절대 반격·긴급 징병`) & 개인 능력 4종 확장 (`질주·연합·터득·재편성`)** | `CHEONHA_BENCHMARK_DEV_SPEC.md:61-67` (기존 MOD-12/13은 기본 5종/4종만 포함) | ❌ 미구현 | `cheonha-mod12/13` 확장 또는 `MOD-33` 실서버 영속화 |
| **5순위** | **MOD-34** | `[시나리오/전장]` | **중립 요충지(무선포 보급 거점) & 성지 연소·폐허 타임어택 (`[부흥의 시작]`)** | `CHEONHA_BENCHMARK_DEV_SPEC.md:18` | ❌ 미구현 | 도메인 정책 + 실서버 상태 + 월드맵 인스펙터 연동 |
| **정리** | **CLEAN-01** | `[데드코드]` | 미사용 레거시 `BingfaResearchPanel.tsx` (`localStorage` 잔재, import 0건) | `src/presentation/components/BingfaResearchPanel.tsx` | 🧹 데드코드 | MOD-08 `GeneralBingfaSection.tsx`로 완전 대체됨 → 삭제 대상 |
