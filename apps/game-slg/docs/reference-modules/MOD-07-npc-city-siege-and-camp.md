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

## 2. 6단계 공성 상태 머신 (서버 권위)

1. **`FOUNDATION_NEUTRAL` (공성 부지 중심)**: 수비군 `100×1`. 누구나(개인·연맹) 클릭 시 `MOD-05` 미니카드(`[점령]` / `[행군]`) → `MOD-01` 도크로 출정해 점령한다.
2. **`FOUNDATION_OCCUPIED` (부지 점령 완료)**: 점령 주체가 부지를 클릭해 자원(정철 `4,000`, DEV/초기 테스트 할인 가능)을 투입해 **`[공성 대영]`**을 축성한다.
3. **`CAMP_BUILT` (공성 대영 완성)**: 해당 성채의 성문 또는 성채를 클릭하면 `MOD-05` 미니카드에 **`[⚔ 선전포고]`**가 활성화된다. 예약 카운트다운 프리셋(`즉시 10초` / `5분` / `15분` / `30분`)을 선택해 선포한다.
4. **`DECLARED_COUNTDOWN` (선전포고 · 위탁 집결 중)**: 공성 대영 클릭 시 `MOD-01` 하단 부대 도크에서 **`[주력 공견대]`**(수비군 격파) 또는 **`[공성 철거대]`**(성문 내구도 파괴) 역할을 선택해 부대를 위탁 집결한다.
5. **`SIEGE_ACTIVE` (일제 출진 & 4성문 교전)**: `now >= launchAtMs` 도달 시(폴링·액션·크론 중 최초 트리거 시 서버가 자동 결산) 위탁된 모든 부대가 일제 공성 웨이브를 실행한다. 주력대가 성문 수비군을 전멸시키면 철거대가 성문 내구도를 깎으며, **4성문 중 1개 성문 내구도가 0이 되는 즉시 성채 전체를 점령**한다.
6. **`CAPTURED` (성채 점령 완료)**: 성채 소유권(플레이어/연맹) 갱신, 전투·철거 기여도 전보 발행, 외곽 `[전출가능]` 구역 해금 및 PosMul 단방향 기부 트리거(`DonationSiegeModal`) 활성화.

---

## 3. 레드팀 방어 규칙 (4대 원칙)

1. **부지 알박기 방지**: `FOUNDATION_OCCUPIED` 상태에서 1시간 내 `공성 대영` 미건설 시 자동 중립화하며, 타 세력은 적 점령 공성 부지를 공격·탈취할 수 있다.
2. **선전포고 취소 스팸 차단**: 선전포고 취소 시 서버가 **5분 재선포 쿨다운**(`cancelCooldownUntilMs`)을 강제한다.
3. **오프라인·새로고침 정산 보장**: 예약 시각(`launchAtMs`)과 위탁 부대 목록은 서버 DB(`cities` / `season` 상태)에 저장되며, 클라이언트가 닫혀 있어도 다음 스냅샷 조회 또는 서버 틱 시 자동 결산된다.
4. **1인·소규모 테스트 보장**: 연맹이 없는 무소속 군주도 본인 소유 `공성 대영`을 세우고 `[즉시 개시(10초)]`로 저레벨 성채·관문 공성 루프를 완주할 수 있다.

---

## 4. 구현 파일 매핑

- **도메인**: `src/domain/services/npc-city-siege-camp.service.ts` (월드맵 4성문·공성 부지 좌표 SSOT + 상태 머신 + 웨이브 결산), `src/domain/services/cheongyeol-siege-camp.ts` (기존 공성 룰 재사용), `src/domain/services/cheonha-s1-world.service.ts` (성채 주변 공성 부지 지형 보호)
- **애플리케이션 / DB**: `src/app/actions/siege-camp.actions.ts` (부지 점령·대영 건설·선전포고·위탁·자동 결산 서버 액션), `src/application/use-cases/world-session.use-cases.ts` (스냅샷 로드 시 만기 공성 자동 결산)
- **UI / 캔버스**: `src/presentation/components/EmptyTileQuickOverlay.tsx` (공성 부지·성문 `MOD-05` 미니카드), `src/presentation/components/DispatchSquadDock.tsx` (`SIEGE_DELEGATE` 주력/철거 역할 선택), `src/presentation/components/NpcCityInspectorOverlay.tsx` (구형 `<select>` 제거 및 `MOD-01` 연동), `src/presentation/canvas/hud-overlay-renderer.ts` (월드맵 공성 부지·대영·선전포고 카운트다운 렌더링)
