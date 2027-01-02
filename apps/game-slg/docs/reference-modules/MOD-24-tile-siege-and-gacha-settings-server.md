# MOD-24: 타일별 예약 공성 타이머 & 모집 주점 자동 분해/중복 승급 설정 실서버 DB 영속화

## 1. 레퍼런스 근거
- **출처**: 《삼국지: 천하결전》 Zero-Burnout 편의성 루프 — 타일별 예약 공성(카운트다운 00:00 자동 출진) 및 모집 주점 3★/4★ 자동 분해·중복 장수 자동 돌파 설정.
- **기존 문제**: `TileInspectorSheet.tsx` (`posmul_slg_scheduled_siege_v1`)와 `RecruitTavernModal.tsx` (`posmul_slg_gacha_recruit_settings_v1`)가 `window.localStorage`에만 의존해 브라우저/기기 전환 시 예약 및 자동화 설정이 소실됨.

## 2. 실서버 DB 영속화 구조
- **타일별 예약 공성**: `vertical_game.players.buildings_json.scheduled_tile_sieges` (동시 최대 10건 상한, 등록·취소·자동 출진 완료 시 즉시 DB 동기화)
- **모집 주점 자동화 설정**: `vertical_game.players.buildings_json.gacha_recruit_settings` (`autoDismantle3Star`, `autoDismantle4Star`, `autoPromoteDuplicates`)

## 3. 연결 파일
- 도메인 정책: `src/domain/services/cheonha-qol-persistence-policy.ts`
- 단위 테스트: `src/domain/services/__tests__/cheonha-qol-persistence-policy.test.ts`
- 서버 액션: `src/app/actions/cheonha-mod24.actions.ts` (`saveScheduledTileSiegeAction`, `cancelScheduledTileSiegeAction`, `saveGachaRecruitSettingsAction`)
- 엔티티/매퍼: `src/domain/entities/game-models.ts`, `src/infrastructure/repositories/mappers.ts`
- 프레젠테이션: `src/presentation/components/TileInspectorSheet.tsx`, `src/presentation/components/RecruitTavernModal.tsx`
