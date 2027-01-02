# MOD-35: 성지 연소·폐허 타임어택 (`[부흥의 시작]`) & 중립 요충지/야외 전술 구조물 실서버 DB 영속화

## 1. 레퍼런스 근거 및 감사 배경
- **출처**: 《삼국지: 천하결전》 공식 가이드 「한실의 융성」 불타는 경기·폐허 룰 & 중립 `[요충지]`/야외 전술 구조물 (`battlefield-structures.ts:188-233`)
- **해결한 갭**:
  1. 기존 `GameViewportClient.tsx:999-1045`의 `handleTacticalStructureAction`이 클라이언트 `setSnapshot`으로만 자원/점령 상태를 변경해 새로고침 시 초기화되던 로컬 목 제거.
  2. 도메인에만 존재하던 `evaluateCityBurnState` (30분 연소 타임어택 → `[부흥의 시작]` 징병+20%·동원+40% vs `[폐허]`)를 실서버 DB 및 `NpcCityInspectorOverlay`에 직결.

## 2. 실서버 DB 영속 스키마
- 저장 위치: `vertical_game.players.buildings_json.city_burn_and_structures`
- 필드:
  - `capturedKeypointIds: string[]` (점령 완료된 중립 요충지 ID 목록 · 멱등성 보장)
  - `destroyedStructureIds: string[]` (파괴 완료된 적 화살탑·거마 ID 목록 · 멱등성 보장)
  - `cityBurnByCityId: Record<cityId, { declaredAtMs, capturedAtMs, ruinedAtMs }>` (성지별 연소 타임어택 기록)

## 3. 서버 액션 & UI 직결
- `resolveTacticalStructureAction`: 중립 요충지 점령(4자원 지급) · 적 화살탑/거마 파괴(목·철·석 지급) DB 실반영 → `GameViewportClient.tsx`
- `declareCityBurnAction` / `completeCityBurnCaptureAction`: 30분 성지 연소 선전포고 및 `[부흥의 시작]`(전공 +250 · 예비병 +600 · 징병+20%/동원+40%) 확정 → `NpcCityInspectorOverlay.tsx`

## 4. 단위 테스트
- `src/domain/services/__tests__/cheonha-city-burn-and-structures-policy.test.ts` (3건): 요충지/화살탑 멱등성·투영, 30분 내 부흥 확정, 30분 초과 폐허 판정.
