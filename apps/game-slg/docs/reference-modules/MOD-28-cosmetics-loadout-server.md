# MOD-28: 외형(치장) 로드아웃 실서버 DB 영속화

## 1. 배경 및 해결한 빈 구멍
- 기존 `MOD-06` 외형(치장) 시스템(`AppearanceModal.tsx`, `cosmetics-catalog.ts`)은 주성 외관·행군 깃발·부대별 행군선·연참 이펙트를 `window.localStorage`에만 저장해 기기/브라우저 전환 시 초기화되는 문제가 있었다.
- `MOD-28`은 외형 로드아웃을 Supabase `vertical_game.players.buildings_json.cosmetics_loadout`에 실서버 영속화하고, 로그인 시 DB 상태를 최우선 복원한다.

## 2. 데이터 계약 (DB ↔ Domain ↔ UI)
- **DB 저장 키**: `vertical_game.players.buildings_json.cosmetics_loadout`
- **도메인 모델**: `PlayerEntity.cosmeticsLoadout` (`game-models.ts`), `mapPlayer` (`mappers.ts`)
- **정책 SSOT**: `cheonha-cosmetics-persistence-policy.ts`
  - `hydrateServerCosmeticsLoadout(raw)` — 카탈로그 SSOT(`sanitizeCosmeticsLoadout`) 기준으로 유효하지 않은 스킨 ID 제거 및 기본값 보정
  - `serializeServerCosmeticsLoadout(loadout)` — DB 저장 전 정규화
- **서버 액션**: `saveCosmeticsLoadoutAction` (`src/app/actions/cheonha-mod28.actions.ts`)

## 3. UI 및 캔버스 동기화 흐름
1. `GameViewportClient.tsx`는 `snapshot.myPlayer?.cosmeticsLoadout` 존재 시 DB 값을 최우선으로 `cosmeticsLoadout` 상태에 반영한다.
2. `AppearanceModal.tsx`에서 외형 장착/전체 적용 시 즉시 캔버스 미리보기 이벤트를 갱신함과 동시에 `onSaveCosmeticsLoadout` → `saveCosmeticsLoadoutAction`을 호출해 Supabase DB에 영속화한다.

## 4. 검증 기준
- `cheonha-cosmetics-persistence-policy.test.ts` (잘못된 페이로드 폴백 및 유효/무효 스킨 ID 정화)
- `tsc --noEmit` exit=0, ESLint 0 errors, 전체 Jest 스위트 PASS
