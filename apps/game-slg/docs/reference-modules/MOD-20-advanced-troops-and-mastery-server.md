# MOD-20: S2 8대 고급 병종 진급(Lv.35·동전5만) & 병종 정통(Lv.40·동전3만) 실서버 DB 영속화

## 1. 목적 및 레퍼런스 출처
- **출처**: 《삼국지: 천하결전》 공식 가이드(#3669) — 4대 병종 × 2 고급 진급(중방패·검방패·단창·장창·경기·중기·장궁·석궁) & 병종 정통(전용 1종 + 일반 5종).
- **목표**: 부대 편성실(`SquadEditorWorkspace.tsx`)에서 각 부대의 고급 병종 진급과 병종 정통 장착을 **Supabase `vertical_game.players.buildings_json.advanced_troops_by_squad`** 실서버 DB로 영속화한다.

## 2. 핵심 규칙 (SSOT: `cheonha-advanced-troops-policy.ts`)
1. **고급 병종 진급**: 부대 내 최고 무장 `Lv.35+` · 동전 `50,000` 소모, 현재 부대 기본 병종(`SHIELD`/`SPEAR`/`CAVALRY`/`ARCHER`)과 일치하는 2종 중 선택 진급.
2. **병종 정통 장착**: 진급 완료 부대 + 최고 무장 `Lv.40+` · 동전 `30,000` 소모, 전용 정통 1종(`★`) 또는 해당 병종 일반 정통 5종 중 장착.

## 3. 실서버 데이터 흐름
- **액션**: `apps/game-slg/src/app/actions/cheonha-mod20.actions.ts` (`promoteSquadAdvancedTroopAction`, `equipSquadTroopMasteryAction`)
- **DB 매핑**: `PlayerEntity.advancedTroopsBySquad` (`game-models.ts`, `mappers.ts`)
- **UI**: `SquadAdvancedTroopServerPanel.tsx` → `SquadEditorWorkspace.tsx` 직결.
