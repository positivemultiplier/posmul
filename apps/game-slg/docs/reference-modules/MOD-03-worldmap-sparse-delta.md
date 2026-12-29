# MOD-03: 120×120 천하결전 월드맵 · Sparse Delta 지연 실체화 & 주성 연지 규약

> **영역**: `[월드맵]` · **상태**: 구현 완료 (`deploy-20261230-410`)
> **단일 진실(SSOT)**: `cheonha-s1-world.service.ts` (`resolveCheonhaS1Tile`, `buildProceduralHexTileSeed`)

## 1. 핵심 아키텍처 원칙 (경량 웹 SLG)
1. **120×120 대륙 단일 좌표계 (`0 <= q, r < 120`)**:
   - 클라이언트(`resolveSingleCheonhaS1HexTile`)와 서버(`buildProceduralHexTileSeed`)는 **동일한 순수 도메인 수식**으로 지형·자원 레벨·수비군 전력을 산출한다.
   - 구형 40×40(1,600칸) 고정 시드나 14,400칸 전체 DB 적재를 금지한다.
2. **Sparse Delta(델타 전용) 스냅샷 전송**:
   - `SupabaseGameWorldRepository.getTilesBySeason()`은 무주지 기본 타일을 제외하고 **실제 변화가 있는 타일(`owner_player_id`, `owner_alliance_id`, `city_id`, `is_road`, `building_type`)만** 1,000행 단위 동적 페이징(상한 20,000행)으로 조회한다.
   - 2,000행 하드 캡을 제거하고, 폴링 JSON 트래픽을 기존 40×40 대비 5~10배 경량화한다.
3. **지연 실체화 (Lazy Materialization)**:
   - `SupabaseGameWorldRepository.getTile(seasonId, q, r)`는 DB에 행이 없더라도 유효 좌표(`0..119`)이면 `buildProceduralHexTileSeed()`로 `vertical_game.hex_tiles`에 멱등 `UPSERT(onConflict: "season_id,q,r", ignoreDuplicates: true)` 후 반환한다.
   - 기존 DB 전투 정산 RPC(`rpc_apply_battle_and_capture`)의 `SELECT ... FOR UPDATE` 및 자동 도로 개척(`paveRoadPathAtomic`)이 DB 스키마 변경 없이 120×120 전역에서 정상 작동한다.

## 2. 주성 연지(인접 점령) & 자동 길작 규약
- **주성 2×2 상시 기점 보장**: `DispatchMarchUseCase`는 `getMainCastleFootprintCoords(player.homeQ, player.homeR)` 4칸을 항상 `friendlyKeys`에 포함해, 기존 생성 계정도 DB 초기화 없이 주성 인접 토지를 즉시 점령할 수 있다.
- **신규 군주 초기 영토 실체화**: `SupabasePlayerRepository.createPlayer`는 `buildStarterTerritoryCoords` 좌표를 먼저 `upsert(ignoreDuplicates: true)`한 뒤 `owner_player_id`를 부여한다.
- **Sparse Delta 자동 길작 BFS**: `findAutoRoadPath`는 `resolveTileFallback`을 지원해 중간 무주지 타일이 스냅샷에 없어도 경로를 탐색하며, 출정 시 `roadSteps` 타일을 먼저 지연 실체화한 뒤 도로를 개척한다.

## 3. 미니맵 · 주성 위치 UX 규약
- 우하단 미니맵 상단 바의 주성 복귀 버튼은 **`내 주성 · {주 이름}({q},{r})`** 형식으로 현재 주성 행정 권역과 좌표를 상시 표기한다.

## 4. 연결 주요 파일
- `src/domain/services/cheonha-s1-world.service.ts` (`buildProceduralHexTileSeed`)
- `src/domain/services/road-and-region-policy.ts` (`findAutoRoadPath` Sparse Delta 폴백)
- `src/infrastructure/repositories/supabase-game-world.repository.ts` (`getTilesBySeason`, `getTile`)
- `src/infrastructure/repositories/supabase-player.repository.ts` (`createPlayer` 스타터 실체화)
- `src/application/use-cases/command.use-cases.ts` (`DispatchMarchUseCase`)
- `src/presentation/components/GameViewportClient.tsx` (주성 권역·좌표 배지)
- `src/domain/__tests__/worldmap-sparse-delta.test.ts`
