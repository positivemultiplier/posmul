# PosMul SLG 자율 개발 스튜디오 스프린트 보드 (`SPRINT_BOARD.md`)

> 최종 갱신: 2026-12-29 · 라이브 URL: `https://game.posmul.com` · 테스트 기준: **86/86 suites · 423/423 tests PASS**
> **단일 엔진 운영 헌법**: 모든 신규 기능·규칙은 `domain/services` (SSOT) + **실서버 권위 엔진(`use-cases` + Supabase)** 1곳에만 구현하고, 로컬 `guest-local-engine.ts`는 신규 기능 동결(Freeze)합니다. 개발/테스트는 상단 `⚡ 1클릭 실서버 DEV 입장` + 실서버 DEV 배속(`1×/5×/10×/30×`)으로 진행합니다.
> **운영 방식**: 5-스킬 자율형 SLG 개발 스튜디오 (`posmul-slg-studio` 총괄 + `posmul-slg-division` 기획/레드팀 + `posmul-slg-art-pipeline` 아트 + `posmul-slg-engineering` 엔지니어링 + `posmul-slg-qa-release` QA/배포)

## 1. 최신 타일형 삼국지 SLG 벤치마크 기준 (2026)

우리 스튜디오는 《삼국지: 전략판》, 《삼국지: 천하결전(삼국: 모정천하)》, 《율토지빈》의 검증된 최신 문법을 기준선으로 삼습니다.

1. **Zero-Burnout 편의성**: 자동 길작(연지 개척), 예약 공성, 결의 집결, 내성 자원 자동 수집, 심야 휴전(02:00~08:00 성지 공격 불가), 자원·가속·VIP 판매 전면 배제.
2. **6대 직업 역할 시너지**: 진군(주력) · 병참(보급) · 기좌(계략/함정) · 천공(공성병기) · 신행(정찰/기습) · 청낭(치료/지속).
3. **2:1 사각 다이아몬드 타일 전장 문법**: 1존(출생주) → 관문 → 2존(자원주) → 관문 → 3존(사예·낙양) 동심원 패권 경쟁, 주성막기, 영지 색상 투과형 3티어 오픈에어 자원지, 3중 전선 국경선.
4. **초보·소과금 친화 직관성**: 추천 전법·추천 스탯 가이드, 카운터 덱, 3초 전투 리포트 가독성, 3일천하(1위 독식 방지) + PosMul 단방향 공익 기부 연동.

## 2. 완료된 스프린트 이력 (2026-12-28 기준)

| 배포 ID | 커밋 | 핵심 완료 내역 |
| :--- | :--- | :--- |
| `deploy-360 ~ 364` | - | AAA 성채·주성·관문·야전 축성물·병종·공성병기 리마스터, 2:1 등각(`26.565°`) 캘리브레이션, 2×2/3×3/5×5 주성막기 기단 패드, 붕 뜬 그림자 전면 제거, 내성 파노라마(`v5`) 및 6대 건물 명패 좌표 보정 |
| `deploy-365 ~ 366` | `9e68bf4c` | 1존(Lv.1~7)·2존(Lv.4~9)·3존(Lv.6~10) 가중 자원 레벨 분포 개편 + 120×120 전수 Jest 테스트, 3티어 오픈에어 자원지 12종(`T1/T2/T3`) 완성 |
| `deploy-367` | `c272b534` | 영지 색상 선명도 상향, 적군 대각선 경고 빗금, 3중 국경선 + 아군-적군 교전 전선 황금 강조, 전략 줌아웃 영지 가시성(`0.78`), 4단계 자원 레벨 뱃지(`Lv.1~3 / 4~6 / 7~8 / 9~10`) |
| `deploy-368` | `5cc22868` | 남은 야전 축성물 3종(`wall`, `camp-construction`, `camp-destroyed`) + 특수 유닛 3종(`scout`, `convoy`, `engineer`) AAA 리마스터 완주(`v2.7.0`), 천하지도(`WORLD_ATLAS`) 1·2·3존 동심원 링·10주 권역명·9대 관문 이름표·벡터 성곽 심볼 적용 |
| `deploy-369 ~ 370` | `54d89471` | 심리스 대륙 초원(`v6`) & 4방향 무이음새 옥빛 강물 수면(`v3`) 텍스처 교체, 타일 교전·연참 2:1 등각 바닥 충격파·화살비 아크·전장 연기·고속 스파크 스트릭 VFX 고도화 |
| `deploy-371` | `pending` | 상대 주성(2×2) 공성 내구도·병종 공성 배율(공성기 2.4×)·함락 전리품 SSOT 추가, `resolveCastleFallAndExile` 실전 연결(2×2 소유권 이전·외곽 유배·보호막·전리품·전공), `TileInspectorSheet` 상대 주성 공성 브리핑 UI 고도화 |
| `deploy-372 ~ 374` | `deployed` | 신규 유저 1존(출생주) 진영별 `2×2` 부지 검증·스폰 SSOT(`new-player-spawn-policy.ts`) 신설, `JoinSeasonUseCase` 연동, DB 초기 영토 `isInsideMap(40)` 하드코딩 버그 제거 및 `2×2` 본체+발판 귀속 수정, 월드맵 신규/유배 주성 2:1 등각 보호막 돔 링·배지 연출 추가 |
| `deploy-375` | `deployed` | 전수 감사 회귀 패치: `ai-tick` 크론 `q,r < 40` 하드코딩 제거(`season.map_size` + `PASS` 보호), `bowling-strike-scatter`·`getProvinceForCoord` 기본 맵 크기 `40 → 120` 통일, 게스트 체험 내 주성 60분 신규 보호막 활성화 |
| `deploy-376` | `deployed` | 서버 권위 상대 주성 함락·유배 DB 영속화 (`buildServerCastleFallMutationPlan` SSOT + `world-session.use-cases.ts` 2×2 영토 이전·외곽 유배·60분 보호막·약탈 전리품·전공·전보 요약 반영) |
| `deploy-377` | `deployed` | 공성 Zero-Burnout 가시성 강화: `TileInspectorSheet`·`NpcCityInspectorOverlay`에 야간/심야 수면 보호(01~02시/02~08시) 경고 배지 및 현재 부대 병종별 철거 배율(`공성기 2.4× 추천`)·예상 성벽 피해 직결 |
| `deploy-378` | `deployed` | 4대 시즌 역할 실전 전투·공성·보급 패시브 SSOT(`getSeasonRoleCombatBonuses`: 주력 공격+8% · 공병 철거+25% · 운송 자원+15%/회수+5% · 수비 방어+10%/회수+10%) 신설 및 서버·게스트 엔진·공성 UI 전면 직결 |
| `deploy-379` | `37e3db77` | 동맹 집결 만료 자동 정산 엔진(`guestResolveDueRallies`) 신설 및 틱 루프 연결(목표 성채 합동 타격·공병 1.25×·동맹 전공·채팅 공지), 캔버스 만료 유령 집결 마커 이중 차단 |
| `deploy-380` | `fcbdab96` | 3초 전투 리포트 전략 진단 SSOT(`battle-report-verdict.ts`: 병종 상성·전과 교환비·카운터 병종/사기 즉각 처방) 및 `BattleResultOverviewTab` 직결, 게스트 NPC 성채 함락 시 야간 동결 반영 수성 타이머(`holdConfirmedAt`) 누락 수정 |
| `deploy-381` | `cd082137` | 부대 편성 병종 적성(S/A/B/C) 코칭 SSOT(`squad-aptitude-coach.ts`) 신설 및 `SquadBarracksModal` 저적성 경고·최적 병종 원클릭 전환·활성 시즌 역할군 패시브 배지 직결 |
| `deploy-382` | `17a103a3` | 월드맵 우측 부대 퀵 HUD 병종 1글자 컬러 배지(`기/방/궁/창/공`) · 저체력(`<20` 출진 불가) 경고 · 출진 준비 상태 SSOT(`squad-hud-badge-policy.ts`) 신설 및 `RightSquadsHud` 직결 |
| `deploy-383` | `860a1dd7` | 월드맵 좌측 실시간 작전 HUD(`ActiveMarchesHud`) 동맹 집결 경보 통합(`alliance-rally-hud-policy.ts` SSOT: 만료 유령 차단 · 내 동맹/임박 순 정렬 · 실시간 `MM:SS` · 원클릭 좌표 점프 & 합류) |
| `deploy-384` | `718e6447` | 원거리 자동 길작(연지 개척) 다단계 체력 완주 진단 SSOT(`auto-road-stamina-policy.ts`) 신설 및 `TileRoadAndReplaceNotice` · `TileInspectorSheet` 사전 경고 직결 |
| `deploy-385` | `e980a629` | 6대 직업 전장 스킬 실시간 쿨타임·시전 가능 배지 SSOT(`profession-skill-hud-policy.ts`) 신설 및 `ProfessionAndStratagemBar` 1초 실시간 카운트다운 직결 |
| `deploy-386` | `64dc8f08` | 개척 마일스톤 목표·보상 가시화 & 5장 완료 후 1→2→3존 패권 진행 배지 SSOT(`hegemony-milestone-policy.ts`) 신설 및 `SlgMilestoneHud` 직결 |
| `deploy-387` | `963e87d0` | 무장 자유 속성 분배 추천 가이드 & 원클릭 자동 배분 SSOT(`general-stat-allocation-policy.ts`) 신설 및 `GeneralStatAllocationPanel` `+1` 사각지대 해소·추천 자동 배분 직결 |
| `deploy-388` | `bd407913` | 월드맵 2D 엔진 리마스터(`biome-and-shoreline-policy.ts`): 황하·장강 이중 렌더링 및 내부 격자 제거(외곽 호안 전용 제방), 10주 대륙 바이옴 색조, 산맥 실루엣 다양화, `MapControlWidget` 4단 원클릭 줌 프리셋 직결 |
| `deploy-389` | `6c2bb02b` | P0 최대 줌아웃(`WORLD_ATLAS`) 프리즈 긴급 수정(`square-world-2d-engine`·`world-atlas-overlay`·`macro-region-and-road-overlay` 단일 배치 Path 최적화) + 클라이언트 에러/250ms 프리즈 서버 로그 수집(`/api/telemetry/client-error` · `client-error-reporter.ts`) |
| `deploy-390` | `f0d42fc8` | P0 전장의 안개(`fog-of-war-overlay.ts`) O(N×M) 연산·createRadialGradient 폭탄 제거(뷰포트 선행 컬링·시야원 사전 필터링·4버킷 배치 Path) + 전략 줌아웃 다이아몬드 마커(`hud-overlay-renderer.ts`) 색상별 배치화 |
| `deploy-391` | `dad5cc09` | 게임성 우선 초경량화: 월드맵 구름·전장의 안개(`drawWispyFogOfWarOverlay`), 화염·연기·불티·말발굽 먼지 파티클, 주간/야간 풀스크린 그라데이션·비네팅·야전 횃불 14,400타일 스캔, 내성↔월드맵 3겹 blur 구름 전환(`CloudMistTransition`) 전면 제거 및 즉시 전환·대기 렌더 주기 최적화 |
| `deploy-392` | `68100e68` | 부대 편성·장수 육성·3초 전투 리포트 게임성 고도화: `squad-readiness-audit.ts` SSOT 신설, 부대 편성 출진 전 육성 누락 진단 바 & 장수 육성 원클릭 점프, 장수 육성 `[육성 필요]` 필터·우선순위 배지, 3초 전보 아군 3장수 기여도(%) 비교 바 및 캐리/저활약 식별 직결 |
| `deploy-393` | `f9f31079` | P0 상대 주성 원거리 공격 시 100/100 풀체력에서도 '체력 부족'으로 영구 차단되던 버그 수정: `calculateLoopStaminaCost`에 `MAX_MARCH_STAMINA_COST=35`·`MAX_MOVE_STAMINA_COST=20` 상한 단일 출처(SSOT) 적용 및 `command-queue-policy`·`territory-policy`·UI·서버 출진 전면 통일 |
| `deploy-394` | `9a5c5cd3` | 상대 주성 함락 5단계 표준 규칙 구현(`castle-fall-exile-policy.ts`·`castle-assault-policy.ts`·`guest-local-engine.ts`·`world-session.use-cases.ts`·`hud-overlay-renderer.ts`): 15분 불탄 폐허·승리 깃발 초경량 렌더, 반경 3칸 영토 중립화(원거리 자원지 보존), 유배 2×2 귀속·예비병 50% 복구, 동일 대상 24시간 약탈/전공 어뷰징 쿨타임 |
| `deploy-395` | `cc0190fa` | P0 실서버 상대 주성 공격 시 일반 토지로 점령되고 주성이 날아가지 않던 치명 버그 수정(`world-session.use-cases.ts`·`command.use-cases.ts`·`territory-policy.ts`·`TileInspectorSheet.tsx`·`guest-local-engine.ts`): 타일 `ownerPlayerId` 대신 전체 시즌 군주 목록(`allPlayers`)의 2×2 `homeQ,homeR`로 적 주성 판정, 이미 선점된 적 주성 타일도 내 토지 UI로 오인하지 않고 즉시 `공성 출진` 및 5단계 함락·천도 실행 |
| `deploy-396` | `43e34c81` | SLG 단일 서버 엔진 전환(`runtime-mode-policy.ts` SSOT·`command.use-cases.ts`·`world-session.use-cases.ts`·`TopResourceBar.tsx`·`GameViewportClient.tsx`): 상단 `실서버 DEV / 실서버 LIVE / 로컬 체험(동결)` 구분 배지, `⚡ 1클릭 실서버 DEV 입장`, 실서버 DEV 테스트 샌드박스 배속(`1×/5×/10×/30×`) 실제 행군·대기열·자원 반영, `guest-local-engine.ts` 신규 기능 동결 선언 |
| `deploy-397` | `e878df0c` | 실서버 내부 숨은 게스트·로컬 우회 제거 1차(`dev-harness.actions.ts`·`game.actions.ts`·`runtime-mode-policy.ts`·`GameViewportClient.tsx`): DEV 자원 지급(+50,000)·예비병(+5,000)·전 무장 체력 100/100 회복 및 타일 도로 전환/해제를 Supabase DB 실서버 액션으로 직결(새로고침 영속화), `guestGrantDevResources`·`guestInstantRestoreAllStamina`·`guestConvertTileToRoad`·`guestCancelTileRoad` 프로덕션 호출 완전 제거 |
| `deploy-398` | `2d35b0f5` | 실서버 내부 게스트·로컬 우회 및 `useGuestPlayMode` 완전 제거(Phase 2-A/2-B, `GameViewportClient.tsx` 6,619→5,391줄, -1,264줄 순감): `guest-local-engine` 전체 import·`localCapturingTiles`·`localStaminaCarryRef`·`guestTileAction`·`guestAbandonTile`·`isGuestPreview` 분기 전면 삭제, 지령대열 드래프트 상태 경량화 유지, `/` 번들 410kB→348kB(-62kB) · First Load JS 583kB→520kB(-63kB) 절감 |
| `deploy-399` | `f60ad307` | Phase 3 잔여 게스트 엔진 완전 분리·미사용 파일 삭제·실서버 버그 2건 수정: `useGuestPlayMode.ts`(84KB)·`SlgMilestoneHud.tsx` 삭제, `castle-inner-land-engine`·`AiWarlordDiplomacyPanel`·`FirstSessionLoopOverlay`·`AllianceModal`·`GameModalLayer`에서 `guest-local-engine` 런타임 의존성 0건 달성, `MarchFormationModal` 실서버 DEV 배속 미반영 버그 수정, `useWorldMarch`·`GameViewportClient` 로컬 병력 캐시(`squadTroopsById`)가 DB 병력을 덮어쓰던 desync 및 로컬 전용 일괄보충 우회 제거 |
| `deploy-400` | `67da6ddc` | Phase 4 토지 개발(Lv.7~8) 실서버 DB 영속화(`developLandAction`: `hex_tiles.resource_level`·`squads.troops_count`·`battle_reports` 저장) 및 프론트엔드 전체 잔여 게스트 props·데드코드 완전 정리(13개 파일: `TopResourceBar`·`GameSettingsModal`·`CheongyeolSiegeCampModal`·`MultiplayerRoomModal`·`FirstSessionLoopOverlay`·`GameModalLayer`·`SeasonThreeDayModal`·`useCoreGameActions`·`useInnerCastleLand`·`useWorldMarch`·`GameViewportClient`·`page.tsx`), `SeasonThreeDayModal` 실서버 DEV 배속 동기화 통일 |
| `deploy-401` | `7e17ceff` | P0 빠른 로그인·계정 로그인 차단 긴급 수정(`sso-cookie.ts`·`client.ts`·`server.ts`·`dev-harness.actions.ts`·`AuthOnboardingModal.tsx`·`GameModalLayer.tsx`·`GameViewportClient.tsx`): `game.posmul.com` Host-Only 쿠키와 `.posmul.com` SSO 쿠키 충돌 제거(`posmul-web`과 동일 `Domain=.posmul.com` + 중복 Host-Only `sb-*` 자동 삭제), 익명 로그인 비활성화/Rate Limit 우회 서버 권위 1클릭 DEV 입장(`devQuickEnterAction`) 및 서버 Set-Cookie 이메일 로그인(`emailAuthServerAction`) 직결 |
| `deploy-402` | `9572ff6b` | `AuthOnboardingModal` Google·네이버 소셜 로그인 추가 (`sso-cookie.ts` `buildPosmulSocialLoginUrl`로 PosMul 통합 `.posmul.com` SSO OAuth 연동 및 리다이렉트 전 중복 Host-Only 쿠키 정리) |
| `deploy-406` | `5103cf1d` | `MOD-01` 하단 가로 부대 선택 & 예비군 충원 출정 도크(`DispatchSquadDock.tsx`) + 서버 스마트 충원 순수 계획(`planServerSmartRefill` · 5건 단위 테스트, `RecruitTroopsUseCase` 최소 징병 `100→1`명, `healWoundedAction` 연동), `posmul-slg-module-analyzer` 4단계 모듈화 워크플로우 구축 |
| `deploy-407` | `42d92d0d` | 월드맵 주성·성채·관문 레거시 선화/와이어프레임 폴백(`hud-overlay-renderer.ts` 2단 기와 집 그림, `square-world-structures-2d.ts` `drawSquareClusterFortressWall2D`·갈색 사각형) 및 영구 2×2/3×3/5×5 다이아몬드 테두리·4꼭짓점 점 전면 제거 |
| `deploy-408` | `49e9c1e8` | `MOD-02` 전체화면 4구역 부대 편성실 전면 개편: 장수별 개별 병력(`commanderTroops/vice1Troops/vice2Troops`, SQL 마이그레이션+무중단 폴백), 초보자 기간 외 퇴진 시 예비병 미반환·징병 군량 80% 반환(B안), `[전체보기]` 5×3 부대 일괄 스왑 보드, 팝업 진형/조합 보너스, 하단 3인 개별 슬라이더↔4축 필터 무장 트레이 전환 (`SquadEditorWorkspace` 외 4개 수직 분리 모듈, 단위 테스트 7건 추가) |
| `deploy-409` | `pending` | `MOD-02` UX 보완 3종: `[빠른 분배]` 미리보기 분리(`[병력 분배 확정]` 클릭 시 저장), 하단 트레이→3인 카드 슬롯 드래그 앤 드롭 배치, 우측 사이드 부대 아이콘 주성 대기(`IDLE`) 빠른 설정 팝오버(`주성 이동 · 재편성 · 빠른 보충`) |
| `deploy-410 ~ 418` | `c11c9447` | `MOD-03~07` 완주(120×120 Sparse Delta · 전황 4탭 · 미니카드 통일 · 외형/행군선 · NPC 성 공성 대영·4성문·2중 방어선) + 천하방주 1·2순위(전략지도 3계층/관문 4단계 봉인 · 투석차/충차 · 야간 휴전 · 선공 곡선/5단계 발동/합산증가·곱연산감소/외성25%·내성10% 사망률/8종 진형 인연 빛선) |
| `deploy-20270102-001` | `9326736e` | 《삼국지: 천하결전》 공식 게임가이드(`newslg-kr.biligames.com`) 통합 1차: `cheonha-official-guide-policy.ts` SSOT(개척 권장 레벨·`[적군이 너무 강합니다! → 향상 방법]`·체력 `200/240`·저레벨 길뚫기 `20/10/0` 차등 소모·닭구이/오미자·전법 동전 100% 반환·무장 레벨 치환 낮은 체력 승계·열세 동맹 `[배구일전]`·내성 둔전 20회 누적·시즌 결산 `80:20`·S1 공식 7대 조합·서버 사건 회고), 실서버 저레벨 길뚫기 체력 0 · PvP 휴군 스택 · `[배구일전]` 군량 50% 반환 · 체력 회복/레벨 치환 DB 영속화, 토지 미니카드·부대 편성실(`OfficialDeckPresetModal`)·천하지도 사건 회고·3초 전보 패배 가이드 직결 |
| `deploy-20270102-003` | `63464067` | 《삼국지: 천하결전》 공식 가이드 실서버 DB 완결 2차: 무장 **병법(兵法) 3슬롯 실서버 연구·재연구(10회 전용 천장)·장착**(`researchGeneralBingfaAction` + `buildings_json.bingfa_by_pg` + `GeneralBingfaSection.tsx`), 장수 육성 **전법 초기화 동전 100% 반환** 실서버 버튼 직결(`resetGeneralTacticsAction`), **시즌 정산 `80:20`**(개인 80% + 동맹 20%) 실서버 정산 요약 연동(`finalizeSeasonSettlementAction`), 내성 토지 **둔전 20회 누적** 상한 연동(`castle-inner-land-engine.ts`) |
| `deploy-20270102-006` | `df5080c9` | **MOD-08 · MOD-09** 레퍼런스 모듈 문서(`docs/reference-modules/MOD-08`, `MOD-09`, `INDEX.md`) 동기화 및 **MOD-09 실서버 DB 구현**: 예약 공성(60분 전 자동 출진) & 부대/징병 위탁(`saveSiegeDelegationAction` · `SiegeDelegationPanel.tsx`), 동맹 성지 6칸 내 천도·봉읍 해금·녹와(綠瓦) 일 5회 기부(`relocateToAllianceCityFiefAction` · `donateFiefGreenTileAction` · `AllianceFiefRelocationSection.tsx`), 외성 토지 개발 15/23칸 상한 SSOT(`cheonha-siege-and-fief-policy.ts` + 단위 테스트 5건) |
| `deploy-20270102-009` | `dd569fa2` | **MOD-10 · MOD-11** 모듈 문서(`MOD-10`, `MOD-11`, `INDEX.md`) 및 실서버 DB 영속화 완결: **도적 토벌 6회 누적 충전**(`executeBanditSubjugationAction` · `BanditSubjugationPanel.tsx`), **6대 직업 전장 스킬** 클라이언트 목 제거 → 실서버 DB 영속화(`castProfessionFieldSkillAction`), **동맹 혜택 일일 봉록 · 성지 점령 기념 보상**(`claimAllianceDailyStipendAction` · `claimAllianceCityRewardAction` · `AllianceBenefitsPanel.tsx`) |
| `deploy-20270102-010` | `843bb0a9` | **MOD-12** 모듈 문서(`MOD-12`, `INDEX.md`) 및 실서버 DB 영속화 완결: **주성 이전(부지 건설·즉시 완공·철거·천도 `home_q/home_r`) & 재기(본 지역/지역 선택 + 36h 정돈 상태)**, **6대 직업 선택**, **개인 계책 5종(풍작·긴급 징병·모병·돌진·첩자)** 클라이언트 목 제거 → Supabase 실서버 DB 영속화(`cheonha-mod12.actions.ts` · `cheonha-personal-stratagem-policy.ts` + 단위 테스트) |
| `deploy-20270102-011` | `b816e358` | **MOD-13** 모듈 문서(`MOD-13`, `INDEX.md`) 및 실서버 DB 영속화 완결: **동맹 계책 4종(매복·화공·군량차단·신속행군)** 전공 200·공유 30분 쿨타임·5분 지속 DB 영속화(`useAllianceStratagemAction`), **동맹 점령 성지 12종 건물 건설**(`constructAllianceCityBuildingAction` · `AllianceCityBuildingsPanel.tsx` 실서버 건설 버튼 직결) |
| `deploy-20270102-012` | `c24d5141` | **MOD-14** 모듈 문서(`MOD-14`, `INDEX.md`) 및 실서버 DB 영속화 완결: **동맹 4대 순환 루프** — **보급품 운송**(`dispatchAllianceSupplyAction`), **반란군 숙청·옥석 경매 배당**(`executeRebelPurgeAction`), **48h 동맹 원정**(`executeAllianceExpeditionAction`), **5인 결의 승급/오프라인 2부대 위탁**(`saveSwornBrotherhoodAction`), **건국(국책) 선포**(`foundAllianceNationAction`) |
| `deploy-20270102-014` | `22fadf0b` | **MOD-15** 모듈 문서(`MOD-15`, `INDEX.md`) 및 실서버 DB 영속화 완결: **대장간(제련·5회 연속 제련·연마)** & **말 시장(상마사 1~10급 상마·명마 번식·재료 동전 보충)** 클라이언트 목 제거 → Supabase `buildings_json.forge_and_stable` 실서버 영속화(`cheonha-mod15.actions.ts`, `cheonha-forge-and-stable-policy.ts`) |
| `deploy-20270102-016` | `19d2f1de` | **MOD-16** 모듈 문서(`MOD-16`, `INDEX.md`) 및 실서버 DB 영속화 완결: **무장 1~5홍성 돌파**(`breakthroughGeneralAction`, `vertical_game.player_generals.stars` + 자유스탯 `+10`/성 · 피해 `±2%`/성), **역사 인연 12종 실시간 보유 판정**, **공식 선공 70차 확정 선행 지표**(`GeneralBreakthroughAndBondsSection.tsx` → `GeneralTrainingPanel.tsx`) |
| `deploy-20270102-018` | `7ec818b3` | **MOD-17** 모듈 문서(`MOD-17`, `INDEX.md`) 및 실서버 DB 영속화 완결: **내성 6대 건물 실시간 건설 큐**(`saveLiveCastleUpgradeAction`) & **월드맵 NPC 성채 공성 대영·선전포고**(`saveWorldSiegeCampAction`) `localStorage` 단독 의존 제거 → Supabase `buildings_json.(live_castle_upgrade, siege_camps)` 실서버 영속화 |
| `deploy-20270102-019` | `a2a6efb8` | **MOD-18** 모듈 문서(`MOD-18`, `INDEX.md`) 및 실서버 DB 영속화 완결: **연무대회 3전 2선승(일 5회)·금낭 3종·예측 주화 정산**(`runYanwuBo3MatchAction`, `placeYanwuPredictionAction`) & **공적(전공) 상점 8종 주간 한도·실제 자원/대장간 재료 지급**(`buyMeritShopItemAction`) 클라이언트 목 제거 → Supabase DB 영속화 |
| `deploy-20270102-020` | `1853b23d` | **MOD-19** 모듈 문서(`MOD-19`, `INDEX.md`) 및 실서버 DB 영속화 완결: **사창점병 1~10장 최초 클리어 보상**(`attemptBattleDrillStageAction`), **군략대 6종 전략 카드 쿨타임 발동**(`activateStrategyBoardCardAction`), **연의 역사 사건 4종 보상 수령**(`claimRomanceEventAction`) 클라이언트 목 제거 → Supabase `buildings_json.drill_strategy_romance` 영속화 |
| `deploy-20270102-021` | `6cad42f3` | **MOD-20** 모듈 문서(`MOD-20`, `INDEX.md`) 및 실서버 DB 영속화 완결: **S2 8대 고급 병종 진급(Lv.35·동전5만)**(`promoteSquadAdvancedTroopAction`) & **병종 정통 장착(전용 1종+일반 5종 · Lv.40·동전3만)**(`equipSquadTroopMasteryAction`) → Supabase `buildings_json.advanced_troops_by_squad` 실서버 영속화 (`SquadAdvancedTroopServerPanel.tsx` → `SquadEditorWorkspace.tsx`) |
| `deploy-20270102-022` | `3af846a7` | **MOD-21** 모듈 문서(`MOD-21`, `INDEX.md`) 및 실서버 DB 영속화 완결: **S1 패업 한정 카드팩 6종 · 20회 5★ 천장 · 일일 무료(0금)/반값(195금)/단차(390금)/5연차(1,950금) · W2 제외 1+1**(`rollHegemonyPackAction`) 클라이언트 목 제거 → Supabase `buildings_json.hegemony_packs` + 황금 차감 + 전법점 실지급 영속화 (`HegemonyGachaPacksPanel.tsx` → `RecruitTavernModal.tsx`) |
| `deploy-20270102-023` | `7a6bb78e` | **MOD-22** 모듈 문서(`MOD-22`, `INDEX.md`) 및 실서버 DB 영속화 완결: **기부 성채 수성 승자 예측 투표 & 적중 보상(황금+500·전공+300)**(`voteCityPredictionAction`, `claimCityPredictionRewardAction`) `localStorage` 단독 의존 제거 → Supabase `buildings_json.city_predictions` + 실자원 지급 영속화 (`DonationSiegeModal.tsx`) |
| `deploy-20270102-024` | `20a8d7dd` | **MOD-23** 모듈 문서(`MOD-23`, `INDEX.md`) 및 실서버 DB 영속화 완결: **무장 자유 스탯 분배(무력·지력·통솔·선공 · 10레벨+10pt · 1~5홍성+10pt · 무료 초기화)**(`saveGeneralStatAllocationAction`) `localStorage` 제거 및 `GeneralTrainingPanel` 실전 마운트 → Supabase `buildings_json.general_stat_alloc_by_pg` 영속화 |
| `deploy-20270102-025` | `2f803911` | **MOD-24** 모듈 문서(`MOD-24`, `INDEX.md`) 및 실서버 DB 영속화 완결: **타일별 예약 공성 타이머(최대 10건)**(`saveScheduledTileSiegeAction`, `cancelScheduledTileSiegeAction`) & **모집 주점 3★/4★ 자동 분해·중복 승급 설정**(`saveGachaRecruitSettingsAction`) `localStorage` 제거 → Supabase `buildings_json.(scheduled_tile_sieges, gacha_recruit_settings)` 영속화 |
| `deploy-20270102-026` | `a4c92503` | **MOD-25** 모듈 문서(`MOD-25`, `INDEX.md`) 및 실서버 DB 영속화 완결: **낙양 4성문 공성 대영 · 전진 동맹 주둔지 · 성지 건물**(`saveLuoyangSiegeOpsAction`) `localStorage` 제거 + 정철 실서버 차감 → Supabase `buildings_json.luoyang_siege_ops` 영속화 (`CheongyeolSiegeCampModal.tsx`, `GameViewportClient.tsx`) |
| `deploy-20270102-027` | `6f44718a` | **MOD-26** 모듈 문서(`MOD-26`, `INDEX.md`) 및 실서버 DB 영속화 완결: **S1 성지 15종 패업표 실서버 결산 & 첫 점령 보상 수령**(`claimS1CityFirstCaptureRewardAction`) 하드코딩 기본값 제거 → 실시간 점령 현황·황금/전법점/전공 멱등 실지급 (`buildings_json.s1_city_first_capture_claimed`, `S1HegemonyAndSiegeBoard.tsx`) |
| `deploy-20270102-029` | `07a4ac53` | **MOD-27** 모듈 문서(`MOD-27`, `INDEX.md`) 및 실서버 전투 엔진 브리지 완결: **4대 육성 보너스(MOD-16 홍성 · MOD-19 군략대 · MOD-20 고급병종/정통 · MOD-23 자유스탯) 실전 전투 직결**(`resolveSquadProgressionCombatBonus` → `world-session.use-cases.ts` 공성/야전 양쪽 반영) |
| `deploy-20270102-030` | `525bb5b4` | **MOD-28 · MOD-29** 잔여 클라이언트 목/localStorage 실서버 DB 전환 완결: **외형(치장) 로드아웃**(`saveCosmeticsLoadoutAction`, `buildings_json.cosmetics_loadout`) 및 **3라인 산맥 전장 버프성·5연맹 배치·적 라인 정찰**(`executeThreeLaneOpsAction`, `buildings_json.three_lane_ops`) 실서버 영속화 |
| `deploy-20270102-031` | `e38f69f2` | **MOD-30** + **1:1 갭 매트릭스(`CHEONHA_GAP_MATRIX.md`)** 구축 및 실서버 전환: **72시간 3일천하 관료 보급·공병 · 핵심성 공성 · 공익 기부 원장**(`executeSeason3DayOpsAction`, `buildings_json.season_3day_ops`) 실서버 DB 영속화 |
| `deploy-20270102-032` | `pending` | **MOD-31 · MOD-32** 실서버 DB 영속화 완결: **1일 연무전 Bo3 전적·예측 적중·일일 보상**(`recordDailyArenaMatchAction`, `buildings_json.daily_arena_state`) 및 **「천하의 명성」 서버 열기치 5단계 마일스톤 보상 수령**(`claimServerHeatTierRewardAction`, `buildings_json.server_heat_claimed_tiers`) |

## 3. 다음 자율 스프린트 백로그 (우선순위순)

- [ ] **Sprint 16 (1순위): 장수 초상화·부대 편성·3초 전투 리포트 AAA UI 통일**
  - 목표: 핵심 UI(부대 편성, 장수 카드, 3초 전보 리포트)의 다크·황금 삼국지 테마 통일 및 추천 전법/상성 뱃지 가독성 강화.
- [ ] **Sprint 16 (2순위): Zero-Burnout 편의성 루프 (심야 휴전 · 자동 길작 · 예약 공성 UI)**
  - 목표: 02:00~08:00 심야 성지 보호 배지/정책, 원거리 클릭 시 자동 길작 경로 실행 안정화, 연맹 예약 공성 타이머 연동.
- [ ] **Sprint 17 (3순위): 6대 직업 역할 시너지 & 카운터 덱 가이드**
  - 목표: 진군·병참·기좌·천공·신행·청낭 직업별 전장 스킬/버프 시인성 강화 및 초보자 추천 전법 가이드 노출.
- [ ] **Sprint 18 (4순위): 3라인 성 점령 · 3일천하 · PosMul 단방향 기부 실연동 (Phase 2)**
  - 목표: 72시간 3일천하 시즌 루프와 성채 점령 시 K-물품/온기 지도 단방향 기부 트리거 연결.
