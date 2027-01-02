# MOD-25: 낙양 4성문 공성 대영 · 전진 동맹 주둔지 · 성지 건물 실서버 DB 영속화

## 1. 레퍼런스 근거
- **출처**: 《삼국지: 천하결전》 공식 가이드 — 낙양 4성문(북·남·서·동문) 외곽 공성 대영 건설, 선전포고 카운트다운, 부대 위탁 집결, 자동 공성 웨이브, 전진 동맹 주둔지 전출 및 성지 건물 버프.
- **기존 문제**: `CheongyeolSiegeCampModal.tsx`가 `window.localStorage` (`slg-cheongyeol-siege-v1`)에만 상태를 저장하고 정철 차감이 클라이언트 델타(`setLoopResourceDelta`)에만 머물렀음.

## 2. 실서버 DB 영속화 구조
- **저장 경로**: `vertical_game.players.buildings_json.luoyang_siege_ops`
  - `tick`, `gates`, `campByDir`, `allianceCamps`, `builtCityBuildings`, `battleLog` (최근 10건)
- **실자원 연동**: 공성 주둔지 건설·성지 건물 건설 시 `vertical_game.players.iron` 실시간 검증 및 차감.

## 3. 연결 파일
- 도메인 정책: `src/domain/services/cheonha-luoyang-siege-ops-policy.ts`
- 단위 테스트: `src/domain/services/__tests__/cheonha-luoyang-siege-ops-policy.test.ts`
- 서버 액션: `src/app/actions/cheonha-mod25.actions.ts` (`saveLuoyangSiegeOpsAction`)
- 엔티티/매퍼: `src/domain/entities/game-models.ts` (`PlayerEntity.luoyangSiegeOps`), `src/infrastructure/repositories/mappers.ts`
- 프레젠테이션: `src/presentation/components/CheongyeolSiegeCampModal.tsx`, `src/presentation/components/GameViewportClient.tsx`
