# MOD-23: 무장 자유 스탯 분배(무력·지력·통솔·선공 · 10레벨 +10pt · 1~5홍성 +10pt · 무료 초기화) 실서버 DB 영속화

## 1. 레퍼런스 근거
- **출처**: 《삼국지: 천하결전》 공식 가이드(전투 교과서 · 무장 육성) — 무장 10레벨 상승마다 +10pt, 1~5홍성 돌파마다 +10pt의 자유 속성 포인트를 획득하며 무력/지력/통솔/선공에 배분하고 언제든 무료 초기화 가능.
- **기존 문제**: `GeneralStatAllocationPanel.tsx`가 `localStorage` (`posmul_slg_general_stat_alloc_v1`)에만 저장되고 `promotionTier: 1`로 하드코딩되어 있었으며, `GeneralTrainingPanel.tsx`에 마운트되지 않아 실전 육성 화면에서 접근 불가했음.

## 2. 실서버 DB 영속화 구조
- **저장 경로**: `vertical_game.players.buildings_json.general_stat_alloc_by_pg` (`Record<playerGeneralId, { FORCE, INTELLIGENCE, COMMAND, INITIATIVE }>`)
- **검증 규칙**: 서버에서 실제 `myGeneral.level`과 MOD-16의 `myGeneral.stars`(1~5홍성)를 합산해 총 가용 포인트(`floor(level/10)*10 + stars*10`)를 검증하고 초과·음수 배분을 차단.

## 3. 연결 파일
- 도메인 정책: `src/domain/services/cheonha-stat-allocation-policy.ts`
- 단위 테스트: `src/domain/services/__tests__/cheonha-stat-allocation-policy.test.ts`
- 서버 액션: `src/app/actions/cheonha-mod23.actions.ts` (`saveGeneralStatAllocationAction`)
- 엔티티/매퍼: `src/domain/entities/game-models.ts` (`PlayerEntity.generalStatAllocByPg`), `src/infrastructure/repositories/mappers.ts`
- 프레젠테이션: `src/presentation/components/GeneralStatAllocationPanel.tsx`, `src/presentation/components/GeneralTrainingPanel.tsx`
