# PosMul SLG 레퍼런스 모듈 인덱스 (`docs/reference-modules/INDEX.md`)

> 게임 플레이 스샷·영상 및 핵심 시스템 규약을 단일 목차(SSOT)로 관리합니다.
> - **규칙·화면·시스템 흐름** → 이 폴더(`reference-modules/MOD-XX.md`, 50~80줄 압축)
> - **무장·전법 개별 수치 데이터** → `docs/master-db/` (표/CSV/JSON)

| ID | 영역 | 모듈명 | 레퍼런스 출처 | 상태 | 연결 주요 파일 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **MOD-01** | `[출정/UI]` | [하단 가로 부대 선택 & 예비군 충원 출정 도크](./MOD-01-dispatch-squad-dock.md) | 《삼국지: 천하결전》 토지 클릭→부대 선택→빠른 보충→출정 영상 (15초) | 구현 완료 (`5103cf1d`) | `DispatchSquadDock.tsx`, `smart-refill-plan.ts`, `GameViewportClient.tsx`, `EmptyTileQuickOverlay.tsx`, `command.use-cases.ts` |
| **MOD-02** | `[편성/UI]` | [전체화면 부대 편성실 (개별 병력·5×3 스왑·팝업 진형·하단 트레이·빠른 분배 프리뷰·드래그)](./MOD-02-squad-editor-overhaul.md) | 《삼국지: 천하결전》 부대 편집 모드 & 사이드 부대 팝오버 영상 | 구현 완료 (`deploy-410`) | `squad-member-troops-policy.ts`, `SquadBarracksModal.tsx`, `SquadEditorWorkspace.tsx`, `SquadGeneralPickerTray.tsx`, `RightSquadsHud.tsx` |
| **MOD-03** | `[월드맵]` | [120×120 천하결전 월드맵 · Sparse Delta 지연 실체화 & 주성 연지 규약](./MOD-03-worldmap-sparse-delta.md) | Travian 좌표/경량 웹 SLG + 《삼국지 전략판·천하결전》 120×120 연지 개척 | 구현 완료 (`deploy-410`) | `cheonha-s1-world.service.ts`, `road-and-region-policy.ts`, `supabase-game-world.repository.ts`, `supabase-player.repository.ts`, `command.use-cases.ts`, `GameViewportClient.tsx` |
| **MOD-04** | `[전보/UI]` | [정통 [전황] 전보함 (개인·동맹 2축·시간순·좌표 필터·연전 아코디언) & 하단 4탭 뷰어](./MOD-04-war-report-inbox-and-4tab.md) | 《삼국지: 천하결전》 전황 인박스 & 4탭 전투 분석 영상 (00:08~01:17) | 구현 완료 (`deploy-414`) | `battle-report-inbox-policy.ts`, `BattleReportModal.tsx`, `BattleReportInboxList.tsx`, `BattleWarReportView.tsx`, `BattleTwoColumnLogTab.tsx`, `BattleChartsTab.tsx` |
| **MOD-05** | `[토지/UI]` | [토지 정보 미니 카드 다이어트 & [전황] 직행](./MOD-05-tile-mini-card-and-report-shortcut.md) | 《삼국지: 천하결전》 토지 클릭 정보 팝업 영상 (00:00~00:08) | 구현 완료 (`deploy-414`) | `EmptyTileQuickOverlay.tsx`, `GameViewportClient.tsx`, `GameModalLayer.tsx`, `BattleReportModal.tsx` |
| **MOD-06** | `[치장/연출]` | [외형(치장) 시스템 · 기본 행군선/깃발/주성/연참 통일 규약](./MOD-06-cosmetics-and-march-style.md) | 《삼국지: 천하결전》 외형(치장) 메뉴 영상 (53초) | 구현 완료 (`deploy-416`) | `cosmetics-catalog.ts`, `AppearanceModal.tsx`, `live-battle-march-overlay.ts`, `hud-overlay-renderer.ts`, `macro-region-and-road-overlay.ts` |
| **MOD-07** | `[공성/월드맵]` | [NPC 성 공성 대영 · 선전포고 · 4성문 공성 & 전출 루프](./MOD-07-npc-city-siege-and-camp.md) | 《삼국지: 천하결전》 15 형양 공성 부지·북성문 선전포고 & 11 평동 전출 영상 (29초) | 구현 완료 (`Phase 1`) | `npc-city-siege-camp.service.ts`, `SiegeCampQuickOverlay.tsx`, `siege-camp-canvas-overlay.ts`, `DispatchSquadDock.tsx`, `NpcCityInspectorOverlay.tsx`, `GameViewportClient.tsx` |
| **MOD-08** | `[개척/육성/전투]` | [공식 가이드 핵심 루프 (개척·체력 200/240·길뚫기 0·병법 3슬롯·전법 100% 반환·휴군·배구일전·80:20 정산)](./MOD-08-official-guide-pioneering-stamina-bingfa.md) | 《삼국지: 천하결전》 공식 H5 게임가이드 (`newslg-kr.biligames.com`) | 구현 완료 (`63464067`) | `cheonha-official-guide-policy.ts`, `cheongyeol-bingfa.ts`, `game.actions.ts`, `multiplayer.actions.ts`, `GeneralBingfaSection.tsx`, `OfficialDeckPresetModal.tsx`, `WorldAtlasModal.tsx` |
| **MOD-09** | `[공성/천도/토지]` | [예약 공성·부대/징병 위탁 & 동맹 성지 6칸 천도·봉읍·녹와 기부 & 외성 개발 15/23칸](./MOD-09-siege-delegation-and-fief-relocation.md) | 《삼국지: 천하결전》 공식 가이드 (예약 공성 · 천도 · 외성 토지 개발) | 구현 완료 (`df5080c9`) | `cheonha-siege-and-fief-policy.ts`, `cheonha-mod09.actions.ts`, `SiegeDelegationPanel.tsx`, `AllianceFiefRelocationSection.tsx`, `CastleRelocationModal.tsx`, `DonationSiegeModal.tsx` |
| **MOD-10** | `[토벌/직업/실서버]` | [도적 토벌 6회 누적 충전 & 6대 직업 전장 스킬 실서버 DB 영속화](./MOD-10-bandit-subjugation-and-profession-server.md) | 《삼국지: 천하결전》 공식 가이드 (도적 토벌 6회 누적 · 6대 직업 전장 스킬) | 구현 완료 (`dd569fa2`) | `cheonha-bandit-and-profession-policy.ts`, `cheonha-mod10.actions.ts`, `BanditSubjugationPanel.tsx`, `ExpeditionModal.tsx`, `GameViewportClient.tsx` |
| **MOD-11** | `[동맹/혜택/실서버]` | [동맹 혜택 (성지 점령 일일 봉록 수령 · 공성 참여/점령 보상)](./MOD-11-alliance-benefits-stipend-and-rewards.md) | 《삼국지: 천하결전》 공식 가이드 (`2033882340036730882`) | 구현 완료 (`dd569fa2`) | `cheonha-alliance-benefits-policy.ts`, `cheonha-mod11.actions.ts`, `AllianceBenefitsPanel.tsx`, `AllianceModal.tsx`, `GameViewportClient.tsx` |
| **MOD-12** | `[천도/재기/계책/실서버]` | [주성 이전(부지·천도)·재기(36h 정돈) & 6대 직업·개인 계책 5종 실서버 DB 영속화](./MOD-12-relocation-resurgence-and-stratagems-server.md) | 《삼국지: 천하결전》 공식 가이드 (주성 이전 · 재기 · 6대 직업 · 개인 계책) | 구현 완료 (`843bb0a9`) | `cheonha-personal-stratagem-policy.ts`, `cheonha-mod12.actions.ts`, `game-models.ts`, `mappers.ts`, `GameViewportClient.tsx` |
| **MOD-13** | `[동맹/계책/성지건물/실서버]` | [동맹 계책 4종(매복·화공·군량차단·신속행군) & 동맹 성지 12종 건물 건설 실서버 DB 영속화](./MOD-13-alliance-stratagems-and-city-buildings-server.md) | 《삼국지: 천하결전》 공식 가이드 (동맹 계책 · 성지 12종 건물) | 구현 중 (`deploy-20270102-011`) | `cheonha-alliance-stratagem-and-buildings-policy.ts`, `cheonha-mod13.actions.ts`, `AllianceCityBuildingsPanel.tsx`, `AllianceModal.tsx`, `GameModalLayer.tsx`, `GameViewportClient.tsx` |

## 운영 규칙
1. **1 기능 흐름 = 1 모듈 문서** (`MOD-XX-<kebab-slug>.md`, 50~80줄 이내 핵심 유지). 폴더를 영역별로 쪼개지 않고 `영역` 컬럼으로만 분류한다.
2. **분석·회의·문서화**와 **코딩·배포**는 반드시 턴을 분리하고, 대표님 확인(OK) 전에는 코딩하지 않는다.
3. 구현 완료 및 `STATUS: SUCCESS` 배포 확인 후 이 인덱스의 `상태` 컬럼을 `구현 완료 (배포 커밋 해시)`로 갱신한다.
