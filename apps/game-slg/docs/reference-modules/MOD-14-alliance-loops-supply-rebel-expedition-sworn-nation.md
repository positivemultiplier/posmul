# MOD-14: 동맹 4대 순환 루프(보급품 운송 · 반란군 숙청/옥석 경매 · 48h 원정 · 5인 결의/건국 국책) 실서버 DB 영속화

## 1. 목적 및 배경
- **출처**: 《삼국지: 천하결전》 공식 게임가이드 (보급품 운송 · 반란군 숙청 & 동맹 경매 배당 · 원정 48h · 5인 결의 오프라인 2부대 위탁 · 건국 국책)
- **기존 문제**: `AllianceCityBuildingsPanel.tsx` 하단의 4대 동맹 루프 카드가 정적 시뮬레이션 계산기만 노출하고 실제 DB 보상 지급·쿨타임·상태 영속화가 연결되지 않았음.
- **목표**: 5개 실서버 액션(`cheonha-mod14.actions.ts`)으로 동맹 핵심 순환 루프를 Supabase `vertical_game` DB에 완전 영속화한다.

## 2. 핵심 규칙 (SSOT: `cheonha-alliance-loops-policy.ts`)
1. **보급품 운송 (`dispatchAllianceSupplyAction`)**: 4시간 쿨타임(관청 건설 시 -25% = 3시간), 4자원 각 `+600` (창고 건설 시 +40% = `+840`) + 전공 `+80`.
2. **반란군 숙청 · 옥석 경매 배당 (`executeRebelPurgeAction`)**: 일일 1회(UTC 키), 옥석 경매 80% 균등 황금/동전 배당(최소 300동전) + 전공 `+150` (종군 막사 건설 시 `+172`).
3. **동맹 원정 (`executeAllianceExpeditionAction`)**: 48시간 1회 회복(최초 1회 즉시 가능), 주성 예비병 손실 0, 동전 `+900` · 전공 `+180`.
4. **5인 결의 창설/승급 & 오프라인 2부대 위탁 (`saveSwornBrotherhoodAction`)**: 결의명 + 최대 2부대 위탁 슬롯 저장, Lv.2(800동전) · Lv.3(1,600동전) 승급.
5. **건국(국책) 선포 (`foundAllianceNationAction`)**: T1/T2 주부급 성지 보유 동맹만 선포 가능, 국호 저장 및 동맹 계책 → 국책 승격 + 기념 전공 `+500`.

## 3. DB 스키마 & 매핑 (No SQL Migration)
- `vertical_game.players.buildings_json.alliance_loops` → `PlayerEntity.allianceLoops`
- 보상/비용: `players.food/wood/iron/stone`, `players.gold`, `players.merit_points` 직접 갱신.

## 4. 연결 주요 파일
- 정책 & 테스트: `cheonha-alliance-loops-policy.ts`, `cheonha-alliance-loops-policy.test.ts`
- 서버 액션: `apps/game-slg/src/app/actions/cheonha-mod14.actions.ts`
- UI: `AllianceCityBuildingsPanel.tsx`, `AllianceModal.tsx`, `GameModalLayer.tsx`, `GameViewportClient.tsx`
