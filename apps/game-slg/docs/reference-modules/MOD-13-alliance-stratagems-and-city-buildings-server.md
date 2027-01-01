# MOD-13: 동맹 계책 4종(매복·화공·군량차단·신속행군) & 동맹 성지 12종 건물 건설 실서버 DB 영속화

## 1. 목적 및 배경
- **출처**: 《삼국지: 천하결전》 공식 게임가이드 (동맹 계책 · 동맹 성지 12종 건물 건설)
- **기존 문제**:
  - `AllianceModal.tsx`에 동맹 계책 4종 UI가 구현되어 있었으나 `GameViewportClient.tsx`에서 `onUseStratagem` 콜백과 서버 상태가 미연결되어 화면에 노출·실행되지 않았음.
  - `AllianceCityBuildingsPanel.tsx`의 성지 12종 건물이 정적 시뮬레이터로만 동작하고 실제 동맹 점령 성지 기준 건설/DB 영속화가 없었음.
- **목표**: 동맹 계책 4종 발동과 동맹 성지 12종 건물 건설을 Supabase `vertical_game` DB 실서버 액션(`cheonha-mod13.actions.ts`)으로 영속화한다.

## 2. 핵심 규칙 (SSOT)
1. **동맹 계책 4종 (`cheonha-alliance-stratagem-and-buildings-policy.ts`, `operations-and-events-policy.ts`)**
   - `AMBUSH`(매복: 방어 손실 -10%), `FIRE_ATTACK`(화공: 공성 성벽 피해 +5%, 1틱 마무리 불가), `CUT_SUPPLY`(군량차단: 적 행군 +20% 지연), `RAPID_MARCH`(신속행군: 아군 행군 -15% 단축).
   - 동맹 소속 필수, 전공 `200` 소모, 공유 쿨타임 `30분(1,800초)`, 지속 시간 `5분(300초)`, 동일 대상 중복 적용 차단, 전력 +0% 공정 상한 유지.
2. **동맹 성지 12종 건물 건설 (`cheonha-alliance-stratagem-and-buildings-policy.ts`, `cheongyeol-alliance-buildings.ts`)**
   - 점령 성지 등급을 공식 성지 레벨로 환산: `T1(낙양)=Lv.20(제단 해금)`, `T2=Lv.15`, `T3=Lv.10`.
   - 해금 조건(최소 성지 레벨 + 낙양 전용 여부) 검증, 건물당 `500 동전` 소모, 기본 성지당 1개 제한(단 `IRONWORKS` 제철소는 공식 권장 4개까지 건설 가능).

## 3. DB 스키마 & 매핑 (No SQL Migration)
- `vertical_game.players.merit_points`: 동맹 계책 발동 시 `-200` 차감
- `vertical_game.players.gold`: 성지 건물 건설 시 `-500` 차감
- `vertical_game.players.buildings_json.alliance_stratagems` → `PlayerEntity.allianceStratagems`
- `vertical_game.players.buildings_json.alliance_city_buildings` → `PlayerEntity.allianceCityBuildings`

## 4. 연결 주요 파일
- 정책 SSOT & 테스트: `cheonha-alliance-stratagem-and-buildings-policy.ts`, `cheonha-alliance-stratagem-and-buildings-policy.test.ts`
- 서버 액션: `apps/game-slg/src/app/actions/cheonha-mod13.actions.ts`
- 엔티티/매퍼: `game-models.ts`, `mappers.ts`
- UI 연동: `AllianceCityBuildingsPanel.tsx`, `AllianceModal.tsx`, `GameModalLayer.tsx`, `GameViewportClient.tsx`
