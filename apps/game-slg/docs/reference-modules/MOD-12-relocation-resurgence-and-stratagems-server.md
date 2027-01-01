# MOD-12: 주성 이전(부지 건설·천도) · 재기(36h 정돈) & 6대 직업 · 개인 계책 5종 실서버 DB 영속화

## 1. 목적 및 배경
- **출처**: 《삼국지: 천하결전》 공식 게임가이드 (`주성 이전`, `재기`, `6대 직업`, `개인 계책`)
- **기존 문제**: `GameViewportClient.tsx`에서 주성 이전(부지 건설/완공/철거/천도), 재기(본 지역/지역 선택 + 36시간 정돈 상태), 6대 직업 선택, 개인 계책 5종(`풍작`, `긴급 징병`, `모병`, `돌진`, `첩자`)이 `localStorage` 및 클라이언트 `setSnapshot(...)` 목(mock)으로만 동작해 새로고침·재접속 시 DB `home_q`/`home_r`·자원·예비병·부대 병력이 모두 초기화되는 문제가 있었음.
- **목표**: 위 4개 시스템의 모든 상태 전이를 Supabase `vertical_game` DB 실서버 액션(`cheonha-mod12.actions.ts`)으로 전환하여 클라이언트 목 코드를 완전 제거한다.

## 2. 핵심 규칙 (SSOT)
1. **주성 이전 (`castle-relocation-policy.ts`)**
   - 선택 타일 및 인접 6칸이 무귀속 또는 본인 점령 토지(산/강·현재 주성 제외)일 때 부지 건설 가능.
   - 부지 건설 시간 `30분` (시즌 배속 반영), 부지 건설 쿨타임 `4시간`, 이전 쿨타임 `24시간`.
   - 완공 후 이전 실행 시 DB `players.home_q`, `players.home_r` 및 `buildings_json.relocation_state` 원자적 갱신.
2. **주성 재기 (`castle-relocation-policy.ts`)**
   - 자원·점령 토지·건물 일체 보존, 쿨타임 `72시간` (단, W2 동일 진영 본 지역 재기는 즉시 지원).
   - `SELECT_REGION`(지역 선택) 시 동맹 탈퇴 필수, 시작 지역 변경 및 **36시간 `정돈` 상태**(유저전 피해 `-50%`) 부여.
3. **6대 직업 선택 (`pioneering-rules.ts`)**
   - `LOGISTICS`(병참) / `VANGUARD`(진군) / `STRATEGIST`(기좌) / `ENGINEER`(천공) / `HEALER`(청낭) / `RANGER`(신행) 선택을 `buildings_json.profession_id`에 영속화.
4. **개인 계책 5종 (`cheonha-personal-stratagem-policy.ts`)**
   - UTC 일자 키(`YYYY-MM-DD`) 기준 매일 횟수 초기화 (`SPY: 3`, `CHARGE/RAPID_RECRUIT/HARVEST/REINFORCE: 각 2`).
   - `HARVEST`: 4자원 각 `+1,200` (병참 `+25%` = `+1,500`, 창고 상한 적용) → `players.food/wood/iron/stone` 반영.
   - `RAPID_RECRUIT`: 예비병 `+1,500` (진군 `+25%` = `+1,875`) → `players.reserve_troops` 반영.
   - `REINFORCE`: 제1부대 병력 `+500` (청낭 `+30%` = `+650`, `maxTroops` 상한) → `squads.troops_count` 반영.
   - `CHARGE`: 다음 출진/점령 행군 속도 `+40%` (신행 `+55%`) → `buildings_json.personal_stratagems.chargeBoostActive = true`.
   - `SPY`: 무료 정찰 횟수 차감 → `buildings_json.personal_stratagems` 저장.

## 3. DB 스키마 & 매핑 (No SQL Migration)
- `vertical_game.players.home_q`, `home_r`: 주성 천도/재기 좌표 영속화
- `vertical_game.players.buildings_json.relocation_state` → `PlayerEntity.relocationState`
- `vertical_game.players.buildings_json.profession_id` → `PlayerEntity.professionId`
- `vertical_game.players.buildings_json.personal_stratagems` → `PlayerEntity.personalStratagems`

## 4. 연결 주요 파일
- 정책 SSOT: `apps/game-slg/src/domain/services/cheonha-personal-stratagem-policy.ts`, `castle-relocation-policy.ts`
- 테스트: `apps/game-slg/src/domain/services/cheonha-personal-stratagem-policy.test.ts`
- 엔티티/매퍼: `apps/game-slg/src/domain/entities/game-models.ts`, `apps/game-slg/src/infrastructure/repositories/mappers.ts`
- 서버 액션: `apps/game-slg/src/app/actions/cheonha-mod12.actions.ts`
- UI 연동: `apps/game-slg/src/presentation/components/GameViewportClient.tsx`
