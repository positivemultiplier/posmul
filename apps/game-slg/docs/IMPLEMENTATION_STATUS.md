> **[DEPRECATED / 구 스냅샷 문서]** 본 문서는 초기 커밋(`ffd4fb16`, 육각 타일 전환 직전) 기준 스냅샷으로 최신 구현 현황과 다릅니다. 사각 다이아몬드 전환 및 이후 27차 패치 기준 정본은 `SQUARE_TILE_SPEC.md` 및 최신 코드베이스를 참조하세요.

# PosMul Game-SLG 구현 현황 및 제약 사항 (`IMPLEMENTATION_STATUS.md`)

> - **기준 코드 커밋**: `ffd4fb16` (`ffd4fb16f54e9e0f03cdda13ad1b434e5b541c78`)
> - **기준 브랜치**: `develop`
> - **작성일**: 2026-12-15 (시즌 정본 72시간 3일천하 확정 반영)
> - **시즌 정본(SSOT)**: **72시간 3일천하** (Day 1 진출 · Day 2 공성 준비 · Day 3 최종 공성 · 기부 확정) · **시즌 1 삼국지 정통 전용** (타 문명은 차기 시즌 확장 유보) · **수익 정본: 구독 등급(사단장/연대장/소대장 + 공정 전력 상한) & 치장 과금 중심 (결제 미연동)**
> - **협업 용도**: 대표님 · Muse(기획) · Antigravity(구현) 간 현실 코드베이스 동기화 기준 문서

---

## 1. 문서·데이터 정본(SSOT) 규칙

1. **마스터 DB 정본(SSOT)**: `apps/game-slg/docs/master-db/POSMUL_SLG_MASTER_DB.json`
   - **파생 산출물**: 시트별 CSV (`apps/game-slg/docs/master-db/*.csv`, 11종) 및 열람용 엑셀 (`apps/game-slg/docs/POSMUL_SLG_MASTER_DB.xlsx`).
   - `.xlsx`와 텍스트 Export가 불일치할 경우 **항상 `POSMUL_SLG_MASTER_DB.json`이 정본**입니다. (상세: `docs/master-db/README.md`)
2. **기획 문서 위치 (`apps/game-slg/docs/`)**:
   - `GDD_V1_STUDIO_MASTER.md` — 스튜디오 마스터 GDD v1
   - `POSMUL_SLG_SKILL_AND_SEASON_DESIGN.md` — 72시간 3일천하 시즌 · 전법 · 상태이상 · 4대 메타 설계
   - `SLG_WORLD_MAP_ARCHITECTURE_V2.md` — 월드맵 · 권역 · 도로 · 3단 성채 구조
   - `SLG_HERO_CINEMATIC_MASTER.md` — 무장 키아트 · 시네마틱 제작 파이프라인
   - `SLG_V2_SIEGE_ROAD_BOWLING_SPEC.md` — v2.0 3일천하 · 공성 도로 · 1틱 공방 Limit · 볼링 스트라이크 산개 귀환 스펙
   - `IMPLEMENTATION_STATUS.md` — 본 문서 (실제 구현 상태 및 기술 제약 역보고)

---

## 2. 아키텍처 개요 (`@posmul/game-slg`)

- **프레임워크**: Next.js 15 (`react` 19) · TypeScript · Tailwind CSS · PixiJS 8 / HTML5 Canvas · Zustand · Zod · Supabase SSR
- **패턴**: Clean Feature Slice (`src/domain` → `src/application` → `src/infrastructure` / `src/app/actions` → `src/presentation`)
- **DB 스키마**: PostgreSQL **`vertical_game` 전용 스키마 격리** (`supabase/migrations/*` 총 16개 마이그레이션, `public` 신규 테이블 금지, RLS 적용)

---

## 3. 현재 구현 완료된 기능

### 3.1 순수 도메인 엔진 (`src/domain/`, 단위 테스트 12 suites / 76 tests 통과)
- **육각 월드 & 영토 정책**: 큐브/축 좌표 계산(`hex-coord.ts`), 인접 연지 판정(`territory-policy.ts`), 권역·도로망 정책(`road-and-region-policy.ts`), 3단 성채 및 풋프린트(`map-footprint-policy.ts`).
- **정통 SLG 전투 엔진 v4.0**: 제0~8회합 전투 시뮬레이터(`battle-simulator.service.ts`, `combat-v2-engine.ts`), 3인 1부대 전원 행동·부장 교차 콤보·6인 개별 병력/12종 상태이상, 진형·국가·영웅 인연 시너지(`synergy-and-formation.ts`), 4탭 [전황] 분석(`battle-analytics.service.ts`).
- **무장·전법·장비·가챠·성장**: 무장 육성/각성/초월(`general-progression.ts`), 공용·키전법 카탈로그(`tactics-catalog.ts`), 전설 장비·특기(`equipment-catalog.ts`), 패업 연동 카드팩·천장(`gacha-policy.ts`), 부상병·사기(`morale-and-wounded.ts`), 퀘스트·내정 정책(`quest-policy.ts`, `policy-and-tactics.ts`).
- **가변 배속 시계 · 72시간 3일천하 & 라운지/랭킹**: 72시간 3일천하 카운트다운·Day 1/2/3 단계(`season-clock.service.ts`), 시즌 시작 전 라운지·드래프트(세력 3종·역할 4종·공병/운송 무과금 우대 ×1.5 랭킹·다음 시즌 사전 등록 `season-macro-policy.ts`), 1x/5x/10x/30x 배속 누적 가상 시계, 활성 유저 수 비례 AI 예산 산출 및 중립 군벌 외교 카드 평가(`ai-ecosystem-policy.ts`).
- **공성·연전·주둔 돌파·v2.0 볼링 스트라이크**: 성채 수성/야간 동결/연전 피로(`city-siege-policy.ts`), 다중 주둔군 돌파(`garrison-stack-breakthrough.service.ts`), 공성병기 운송·1틱 공방 Limit·치장 스킨 4종 모델(`siege-convoy-and-limit.service.ts`), 360도 전방 막사 산개 퇴각 시나리오(`bowling-strike-scatter.service.ts`).
- **심화·편의 기능**: 연대기·월드 보스·집결(`chronicle-and-boss.ts`), 전술 모의전(`tactical-spar.service.ts`), 연참/자동 교체/QoL(`qol-and-rematch.ts`, `slg-depth-systems.ts`, `slg-mega-systems.ts`).

### 3.2 서버 액션 · API · Supabase 영속 계층
- **마이그레이션 16건 적용 설계**: `20261128010500_create_vertical_game_schema.sql` ~ `20261210042000_sprint10_virtual_clock_and_ai_ecosystem.sql`.
- **Server Actions (`src/app/actions/`)**:
  - `game.actions.ts`: 월드 스냅샷, 플레이어 초기화, 행군·타일 점령·공성·징병·내정 등 코어 액션
  - `social.actions.ts`: 연맹, 채팅, 월드 보스, 집결
  - `sprint5.actions.ts` / `sprint6.actions.ts`: 정찰, 관직·세금, 기술, 건축물, 우편·출석·전공 등 심화 루프
  - `ai-diplomacy.actions.ts`: AI 세력 및 중립 군벌 외교 상태 조회/카드 발송
  - `dev-harness.actions.ts`: 샌드박스 전용 1x/5x/10x/30x 배속 전환(`rpc_set_season_speed`) 및 가상 타임워프(`rpc_warp_season_time`)
- **Cron API (`src/app/api/cron/ai-tick/route.ts`)**: `rpc_claim_ai_tick_lease` CAS 리스로 중복 틱을 차단하며, 활성 유저 수·배속에 맞춰 AI 세력 틱을 처리.
- **실시간 동기화**: `useWorldRealtime.ts` 기반 Supabase Realtime 구독.

### 3.3 UI · Canvas/PixiJS 렌더러 · 에셋
- **월드맵 & 오버레이 (`src/presentation/canvas/`)**: `HexMapCanvas.tsx` + `pixi-world-engine.ts` + 지형/권역/도로/성채/행군 화살표/보스·집결/주둔 연참/볼링 스트라이크·인월드 연참 빌보드 VFX(`inworld-killstreak-vfx.ts`, `siege-bowling-vfx-overlay.ts`).
- **주요 UI 모듈 (`src/presentation/components/`)**: 4탭 [전황] 리포트, 가챠 연출(`/gacha-lab` 포함), 부대 편성·시너지 보드, 내정/관직, 무장·전법 도감, 연맹/채팅, 기부 성채 모달, 개발자 테스트 드로어(`DevTestSuiteDrawer.tsx`).
- **보유 에셋 현황 (`public/assets/`)**:
  - 무장 키아트: `generals/` 27종, `generals-v2/` 32종, `generals-motion/` 9종 (여포 `LU_BU` 시네마틱 완전체 포함)
  - 맵·프롭: `map/` 34종 (신규 v2.0 공성·도로·막사·부두·수비NPC·공병·누선 프롭 8종 포함), `map-v2/` 4종
  - 전법 18종, 장비 9종, UI 18종, 가챠 영상 2종, 오디오(BGM/SFX) 19종

---

## 4. 현재 제약 사항 및 미구현 영역 (기획 시 필수 인지)

### 4.1 PosMul 코어 경제·예측·기부 브리지 — **Phase 1 스텁 상태**
- 위치: `src/infrastructure/adapters/phase1-bridges.ts`
- `SupabaseAuthAdapter`는 실동작하지만, 아래 3개 브리지는 아직 스텁입니다:
  - `Phase1EconomyStubAdapter`: `grantActivityPmp()`가 `granted: 0` 반환 (Phase 2 `@posmul/auth-economy-sdk` 실연동 예정)
  - `Phase1PredictionStubAdapter`: `publishCitySiegePrediction()`이 `predictionGameId: null` 반환 (PosMul 예측 마켓 실연동 예정)
  - `Phase1DonationStubAdapter`: `recordCityDonationVictory()`가 단순 `recorded: true` 반환 (실제 기부 원장 연동 예정)
- **기획 제약**: 위 브리지 실연동 전까지는 PMP/예측/기부 흐름을 게임 내부 UI·스텁 계약 단위로 설계하고, 코어 원장 연동은 Phase 2 이슈로 분리해야 합니다.

### 4.2 v2.0 공성 도로 · 1틱 공방 Limit · 볼링 스트라이크 — **클라이언트 아레나/도메인까지 구현 (DB 영속화 미착수)**
- Sprint 13에서 도메인 서비스(`siege-convoy-and-limit.service.ts`, `bowling-strike-scatter.service.ts`)와 클라이언트 시뮬레이션/VFX(`useSiegeBowlingArena.ts`, `DevTestSuiteDrawer.tsx`)가 구현되었습니다.
- **미구현(서버 영속화)**: 전방 막사(`막사 0~8`), 공성 도로 건설 진행도, 공성병기 운송 부대 스택, 성벽 1틱 공방 Limit 상태, 치장 스킨 4종 보유/장착 상태의 **`vertical_game` DB 테이블·원자 RPC·Realtime 동기화**는 아직 마이그레이션이 없습니다.

### 4.3 v2.0 Macro 스펙 (`SLG_V2_SIEGE_ROAD_BOWLING_SPEC.md` 1장) — **최소 구현 완료 · 결제/서버 영속화 대기**
- **구현 완료 (클라이언트/도메인 최소 구현)**: 72시간 3일천하 상단 카운트다운 및 Day 1/2/3 목표, 시즌 시작 전 라운지·드래프트(세력 선택 · 역할 선택[주력/공병/운송/수비] · 공병/운송 무과금 우대 랭킹 반영), 시즌 종료 기부 확정 배너·기부처·랭킹 및 다음 시즌 예고(문명 확장 힌트 포함)·사전 등록, **시즌 1 삼국지 정통 로스터 통일**, **구독 등급(사단장/연대장/소대장)·시즌 공정 상한·무과금 역할 우대 비중첩 규칙 및 연참/막사/패배 낙인 치장 스킨 목록·미리보기 UI (결제 미연동)**.
- **미구현 (후속 과제)**: 라운지/사전 등록 서버 영속화, 차기 시즌 타 문명 확장(시즌 2+ 유보), 구독/치장 실결제 및 EAT 정산 파이프라인.

### 4.4 AI 두뇌(LLM) & 대규모 트래픽 아키텍처
- `/api/cron/ai-tick`은 룰 기반 손발 엔진 + 결정론적 선포 문구(`RULE_PROCLAMATIONS`)로 동작하며, **Gemini Flash-Lite 외교/선포 LLM 호출**은 아직 미연결 상태입니다.
- 현재 인프라는 Supabase 단일 DB + Realtime 기준입니다. 600~1,800명 대규모 대전용 AOI 구역 구독 및 Redis 전투 큐는 미구현(Phase 3~4 과제)입니다.

### 4.5 마스터 DB 동기화 및 에셋 갭
- `docs/master-db/POSMUL_SLG_MASTER_DB.json`과 TypeScript 런타임 카탈로그(`tactics-catalog.ts`, `equipment-catalog.ts`, `seed` SQL) 간 자동 코드젠은 아직 없습니다(PR 단위 수동 동기화).
- `scripts/export-master-db-xlsx.ps1`은 아직 스크립트 내장 배열 기반으로 `.xlsx`를 생성합니다(향후 JSON 정본 → CSV/XLSX 일괄 생성 스크립트로 통합 필요).
- 무장 고유스킬 시네마틱은 여포(`LU_BU`) 완전체만 적용되었고, 제갈량·주유·장비·관우·초선 등 나머지 Tier S 무장 시네마틱과 `map-v2` 일부 프롭(`FOREST`/`QUARRY`)은 제작 대기 중입니다.
- `apps/game-slg/AGENTS.md` 기준 UI/Canvas 컴포넌트 500줄 상한 규칙이 있으나, 일부 대형 훅(`useSiegeBowlingArena.ts` 745줄 등)은 추후 리팩터링 분할 대상입니다.

---

## 5. 절대 변경 불가 가드레일 (Never Break)

Muse가 신규 기획 PR/Issue를 작성할 때 아래 원칙은 예외 없이 유지되어야 합니다.

1. **경제 헌법**: 게임 활동 보상은 `PMP`만 지급(일일 Hard Cap 적용). **`PMC` 직접 지급·환금 전면 금지**(오직 PosMul `Prediction` 예측 성공 보상으로만 발행).
2. **예측 공정성**: 성채 공성 예측은 공성 개시 전 마감, 참가자의 타 세력 역베팅 원천 차단.
3. **P2W 0% & 기부 무결성**: 치장 스킨·구독은 공정 상한선을 넘지 않으며, AI는 성채 `DONATED` 확정 주체가 될 수 없음. 성채 보상은 개인 경품이 아닌 제3자 공익기관 기부로 명시.
4. **서버 권위 & 스키마 격리**: 모든 영속 게임 상태는 `vertical_game` 스키마 + PostgreSQL 원자 RPC(`FOR UPDATE`)로 커밋, 클라이언트 연산 신뢰 금지.
5. **IP 준수**: 삼국지연의·정사/역사·신화 기반 자체 AI 아트 및 자체 전법명만 사용.
