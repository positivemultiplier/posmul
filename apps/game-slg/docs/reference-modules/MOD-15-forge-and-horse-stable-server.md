# MOD-15: 대장간(제련·연속 제련·연마) & 말 시장(상마사 1~10급·명마 번식) 실서버 DB 영속화

## 1. 목적 및 배경
- **출처**: 《삼국지: 천하결전》 공식 게임가이드 (대장간 제련·연속 제련·연마·전용 특기 & 말 시장 상마사·번식·시즌 이월 창고)
- **기존 문제**: `EquipmentForgeAndHorsesPanel.tsx`의 `gearList`, `ironSand`, `polishStone`, `horseTokens`, `stable`이 모두 클라이언트 `useState` 목(mock)으로만 관리되어 새로고침 시 모든 제련/연마/상마/번식 결과가 유실되었음.
- **목표**: 5개 실서버 액션(`cheonha-mod15.actions.ts`)으로 대장간·말 시장 전체 루프와 재료 동전 보충을 Supabase `vertical_game` DB에 영속화한다.

## 2. 핵심 규칙 (SSOT)
- `cheongyeol-equipment-horses.ts` + `cheonha-forge-and-stable-policy.ts`:
  - **제련 / 5회 연속 제련 (`refineForgeGearAction`)**: 철영사 소모, 연속 제련 시 기존보다 높은 수치만 자동 유지 / 낮은 수치는 자동 포기, 시즌 이월 장비는 제련 불가.
  - **연마 (`polishForgeGearAction`)**: 연마석 소모, 전용 특기(반석·무성·풍운) 보존 + 일반 특기 15종 / 이펙트 19종 갱신.
  - **상마 (`appraiseStableHorseAction`)**: 상마사 1~10급 공식 확률표 적용, 상마령 1개 소모 → 탈것 마구간(`stable`, 최대 12필) 저장.
  - **명마 번식 (`breedStableHorsesAction`)**: 영웅/전설 등급 탈것 2필 소모 → 상위/특성 계승 자손 명마 생성.
  - **재료 동전 보충 (`buyForgeMaterialsAction`)**: `300 동전`으로 철영사 +5 / 연마석 +5 / 상마령 +3 즉시 보충.

## 3. DB 스키마 & 매핑 (No SQL Migration)
- `vertical_game.players.buildings_json.forge_and_stable` → `PlayerEntity.forgeAndStable`
- 재료 보충 시 `vertical_game.players.gold` `-300` 차감.

## 4. 연결 주요 파일
- 정책 & 테스트: `cheonha-forge-and-stable-policy.ts`, `cheonha-forge-and-stable-policy.test.ts`
- 서버 액션: `apps/game-slg/src/app/actions/cheonha-mod15.actions.ts`
- UI: `EquipmentForgeAndHorsesPanel.tsx`, `BackpackModal.tsx`, `AcademyAndForgePanel.tsx`
