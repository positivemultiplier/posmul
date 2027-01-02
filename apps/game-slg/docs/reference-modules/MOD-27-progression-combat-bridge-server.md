# MOD-27: 실서버 전투 엔진 4대 육성 보너스 합산 브리지 (홍성·고급병종·군략대·자유스탯)

## 1. 레퍼런스 근거
- **출처**: 《삼국지: 천하결전》 공식 전투 교과서 — 무장 홍성 돌파, S2 고급 병종/정통, 군략대 전략 카드, 자유 속성 분배가 실제 필드·공성 전투력에 직접 합산되는 구조.
- **기존 문제**: MOD-16(홍성 돌파)·MOD-19(군략대)·MOD-20(고급 병종/정통)·MOD-23(자유 스탯)이 DB에 저장되었으나 `world-session.use-cases.ts` 실서버 전투 시뮬레이션(`executeEnemyCastleAssaultSequence` / `simulateBattleWithV3`) 입력 배율 및 장수 보너스 스탯에 직접 합산되지 않았음.

## 2. 실서버 전투 연동 구조
- `resolveSquadProgressionCombatBonus({ player, squadId, generals })`:
  - **MOD-16**: 부대 평균 홍성(`stars`) × `2%` 공·방 배율 합산
  - **MOD-19**: 군략대 활성 전략 카드 적용 시 공·방 `+4%`
  - **MOD-20**: 고급 병종 진급(`+6% 공 / +5% 방`) + 병종 정통 장착(`+4% 공 / +3% 방`)
  - **MOD-23**: 무장별 자유 스탯(`FORCE/INTELLIGENCE/COMMAND/INITIATIVE`)을 `bonusMight/bonusIntellect/bonusLeadership/bonusSpeed`에 직접 주입하고 전투 배율 반영
  - 안전 상한: 공격 배율 최대 `+45%`, 방어 배율 최대 `+40%` 클램프

## 3. 연결 파일
- 도메인 브리지: `src/domain/services/cheonha-progression-combat-bonus.ts`
- 단위 테스트: `src/domain/services/__tests__/cheonha-progression-combat-bonus.test.ts`
- 실서버 전투 유스케이스: `src/application/use-cases/world-session.use-cases.ts`
