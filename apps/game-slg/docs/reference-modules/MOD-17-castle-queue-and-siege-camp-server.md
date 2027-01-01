# MOD-17: 내성 6대 건물 실시간 건설 큐 & 월드맵 NPC 성채 공성 대영·선전포고 실서버 DB 영속화

## 1. 목적 및 레퍼런스 출처
- **출처**: 《삼국지: 천하결전》 공식 가이드 — 내성 건물 건설 대기열 & NPC 성채 4성문 공성 부지·대영·선전포고(MOD-07 연동).
- **목표**: `GameViewportClient.tsx`에 잔존하던 마지막 로컬 전용 게임플레이 상태 2종(`liveCastleUpgStorageKey`, `siegeCampStorageKey`)을 **Supabase `vertical_game.players.buildings_json`**에 실서버 영속화하여 기기 변경·새로고침 시에도 100% 동기화되도록 전환한다.

## 2. 핵심 규칙 (SSOT: `cheonha-queue-and-siege-camp-policy.ts`)
1. **내성 6대 건물 건설 큐 (`live_castle_upgrade`)**:
   - `main_hall | barracks | warehouse | farm | academy | market` 6종 키 및 `targetLevel > fromLevel` 검증 후 저장/해제.
2. **월드맵 NPC 공성 대영 (`siege_camps`)**:
   - 최대 40개 공성 대영 상태 저장, 만료된 공성 부지(`WORLD_SIEGE_FOUNDATION_EXPIRE_MS = 1h`) 자동 정리(`sweepExpiredSiegeFoundations`).

## 3. 실서버 데이터 흐름
- **액션**: `apps/game-slg/src/app/actions/cheonha-mod17.actions.ts` (`saveLiveCastleUpgradeAction`, `saveWorldSiegeCampAction`)
- **DB 매핑**: `PlayerEntity.liveCastleUpgrade` / `PlayerEntity.siegeCamps` (`game-models.ts`, `mappers.ts`)
- **클라이언트 연동**: `GameViewportClient.tsx`에서 초기 로드 시 서버 DB 상태를 우선 복원하고, 변경 시 즉시 실서버 DB에 저장한다.
