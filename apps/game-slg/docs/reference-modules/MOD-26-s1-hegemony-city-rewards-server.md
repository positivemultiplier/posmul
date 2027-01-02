# MOD-26: S1 성지 15종 패업표 실서버 결산 & 첫 점령 보상 수령

## 1. 레퍼런스 근거
- **출처**: 《삼국지: 천하결전》 공식 가이드(998번 동맹 공성 · 965번 시즌별 단계) — S1 15종 성지(현성 Lv.4 ~ 낙양 Lv.20) 첫 점령 동전·황금·책자(전법점)·패업 점수 보상 및 실시간 패업 vs 축록 결산.
- **기존 문제**: `S1HegemonyAndSiegeBoard.tsx`가 하드코딩 기본값(`allianceServerRank=1, capturedCapitalQuota=10, playerRankInAlliance=1`)과 읽기 전용 표만 노출하고 있었음.

## 2. 실서버 DB 영속화 구조
- **저장 경로**: `vertical_game.players.buildings_json.s1_city_first_capture_claimed` (`string[]`)
- **실서버 연동**: `summarizeEndgameHegemonyProgress`로 실제 보유 영토·점령 성채·낙양 점령 여부를 계산해 해금 조건을 검증하고, 조건 달성 시 `gold`·`tactic_points`·`merit_points`를 성지별 1회 멱등 지급.

## 3. 연결 파일
- 도메인 정책: `src/domain/services/cheonha-s1-hegemony-rewards-policy.ts`
- 단위 테스트: `src/domain/services/__tests__/cheonha-s1-hegemony-rewards-policy.test.ts`
- 서버 액션: `src/app/actions/cheonha-mod26.actions.ts` (`claimS1CityFirstCaptureRewardAction`)
- 엔티티/매퍼: `src/domain/entities/game-models.ts` (`PlayerEntity.s1CityFirstCaptureClaimed`), `src/infrastructure/repositories/mappers.ts`
- 프레젠테이션: `src/presentation/components/S1HegemonyAndSiegeBoard.tsx`, `src/presentation/components/ChronicleAndBossModal.tsx`
