# MOD-07: NPC 성 공성 대영 · 선전포고 · 4성문 공성 & 전출 루프

- **영역**: `[공성/월드맵/UI]`
- **레퍼런스 출처**: 《삼국지: 천하결전(三国：谋定天下)》 `15 형양` 공성 부지 중심·북성문 선전포고 및 `11 평동` 전출가능 영상 (29초) + 공식 공성 공략
- **핵심 원칙**: 일반 토지 점령과 분리된 **공성 전용 6단계 루프**를 `120×120` 월드맵(`MOD-03`), `MOD-05` 미니카드, `MOD-01` 부대 출정 도크와 100% 통일하고 구형 `<select>` 성채 출진 UI를 청산한다.

---

## 1. 월드맵 좌표 예약 규약 (`MOD-03` 연동)

- 모든 NPC 성채(10주 주부 · 낙양)와 전략 관문(9관문)은 중심 `(centerQ, centerR)` 기준으로 공성 전용 구역을 사전 예약한다.
  - **4성문 (`NORTH / SOUTH / WEST / EAST`)**: 주부·관문은 중심에서 ±2칸, 낙양(황성)은 ±3칸 위치에 성문 상호작용 포인트를 배치한다.
  - **공성 부지 중심 (`SIEGE_FOUNDATION`, 4방위)**: 각 성문에서 바깥쪽 2칸(성채 중심에서 ±4칸, 낙양은 ±5칸)에 배치한다. 산맥·강물·자원지·유저 2×2 주성 스폰 금지 구역으로 보호한다.
  - **점령 후 전출 슬롯 (`RELOCATE_SLOT`)**: 성채 점령 완료 시 성곽 외곽 링에 `MIN_CASTLE_CENTER_CHEBYSHEV_DIST = 4`를 준수하는 고정 전출 부지 6~8석을 해금한다 (Phase 2).

---

## 2. 6단계 실타일·실행군 공성 상태 머신 (SSOT)

1. **`FOUNDATION_NEUTRAL` (공성 부지 중심 — Lv.1 실타일)**: 실제 월드맵 타일(`PLAIN`, Lv.1)이다. `[부지 점령]` 시 실제 부대가 `OCCUPY` 행군(연지 순차 점령 + 교전)으로 출진해 타일을 점령해야 하며, 실제 DB 타일 소유권(`tile.ownerPlayerId`)이 확보되는 즉시 `FOUNDATION_OCCUPIED`로 자동 동기화된다.
2. **`FOUNDATION_OCCUPIED` (부지 점령 완료)**: 점령 주체가 부지를 클릭해 정철(`4,000`, DEV 무료)을 투입해 **`[공성 대영]`**을 축성한다. 타일이 포기되거나 적군에게 탈취되면 대영도 즉시 동기화·초기화된다.
3. **`CAMP_BUILT` (공성 대영 완성)**: **`[⚔ 선전포고]`** 및 예약 카운트다운 프리셋(`즉시 10초` / `5분` / `15분` / `30분`)을 선택해 선포한다.
4. **`DECLARED_COUNTDOWN` (선전포고 · 실부대 행군 집결)**: **`[주력 공견대 위탁]`** 또는 **`[공성 철거대 위탁]`** 시 해당 부대가 실제로 `공성 대영` 좌표 `(camp.q, camp.r)`로 **`GARRISON` 행군**을 출진한다. 캔버스와 퀵 오버레이에서 `🏃 이동 중(도착 ETA)` → `✅ 집결 완료(GARRISONED)` 상태를 실시간 표시한다.
5. **`SIEGE_ACTIVE` (2중 성벽 방어선 전개 & 2단계 공성 교전)**:
   - **① 성지 주둔부대(驻守部队 · 1차 방어선)**: 성채 등급별로 대규모 다부대 수비군이 배치된다 (**1급 황성/낙양 24부대×1,500명=36,000명**, **2급 주부/관문 12부대×1,500명=18,000명**, **3급 군부/현성 8부대×1,000명=8,000명**). 선전포고·공성 시 성벽(`gateQ, gateR`)으로 주둔을 전개하며, 교전당 최대 2부대씩 웨이브 전투를 치러 `0 / N부대`가 될 때까지 성벽 내구도를 완벽히 보호한다.
   - **② 성방군(城防军 · 2차 방어선)**: `성지 주둔부대`가 `0부대`로 전멸한 뒤에도 매 내구도 공성마다 **성방군** (**1급 3,000명 / 2급 1,800명 / 3급 1,000명**)이 성벽에 자동 출격한다. 공성 철거대(`SIEGE_DEMOLITION`)는 반드시 `성방군`을 격파(`VICTORY`)해야만 성벽 내구도를 깎을 수 있어 100명 꼼수 철거를 차단한다.
   - **공격측 2진 출진**: 공성 주둔지에 도착(`GARRISONED`)한 부대들은 **1진 주력 공견대 → 2진 공성 철거대(0.7초 간격)** 순서로 **성벽(`gateQ, gateR`)**을 향해 실서버 `SIEGE` 행군을 발진한다.
6. **`CAPTURED` (성채 점령 완료)**: 실서버 성벽 주둔부대 전멸 + 성방군 돌파 후 성벽 내구도가 0이 되어 함락되면 `CAPTURED`로 자동 전환되며 외곽 `[전출가능]` 구역이 해금된다.

---

## 3. 레드팀 방어 규칙 (4대 원칙)

1. **부지 알박기·가짜 상태 방지**: 실제 타일 소유권(`tile.ownerPlayerId`)과 100% 동기화되며, 1시간 내 대영 미건설 시 자동 중립화한다. 적군이 부지 타일을 빼앗으면 대영도 즉시 초기화된다.
2. **선전포고 취소 스팸 차단**: 선전포고 취소 시 **5분 재선포 쿨다운**(`cancelCooldownUntilMs`)을 강제한다.
3. **미도착 부대 허위 공성 차단**: 대영에 아직 이동 중(`EN_ROUTE`)인 부대는 공성 발진 대상에서 제외되며, 도착 완료(`ARRIVED`) 부대가 1부대 이상일 때만 `[즉시 개시]`가 활성화된다.
4. **100명 꼼수 철거 차단 & 1인 테스트 보장**: 주둔부대 전멸 후에도 `성방군(城防军)`이 매 공성마다 출격해 최소 병력을 갖춘 철거대만 내구도를 깎을 수 있으며, 무소속 군주도 공성 부지 타일을 점령하고 `즉시 10초` 선전포고로 전체 공성 루프를 완주할 수 있다.

---

## 4. 구현 파일 매핑

- **도메인**: `src/domain/services/city-siege-policy.ts` (`getCityDefenseForceSpec` 24/12/8부대 + 성방군 3,000/1,800/1,000명 2중 방어선 스펙), `src/domain/services/npc-city-siege-camp.service.ts` (`buildWorldSiegeFoundations` 실타일 동기화 + `buildCityWallGarrisonState` 성벽 주둔 전개), `src/domain/services/cheonha-s1-world.service.ts` (4방위 공성 부지 Lv.1 실타일 고정)
- **애플리케이션**: `src/application/use-cases/command.use-cases.ts` (`isOriginAtCitySiegeCamp` + `siegeGateCoord` 성벽 충돌 좌표 각인), `src/application/use-cases/world-session.use-cases.ts` (1차 주둔부대 웨이브전 + 2차 성방군 상시 방어전 판정)
- **UI / 캔버스**: `src/presentation/components/SiegeCampQuickOverlay.tsx` (① 주둔부대 · ② 성방군 실시간 표시), `src/presentation/canvas/siege-camp-canvas-overlay.ts` (평시·전시 성벽 다부대 방패 대형 + `주둔 X/Y부대 · 성방군 Z` 배지), `src/presentation/components/GameViewportClient.tsx` (실타일 `OCCUPY` · 집결 `GARRISON` · 일제 `SIEGE` 발진 연동), `src/presentation/components/NpcCityInspectorOverlay.tsx` (성채 2중 방어선 카드)
