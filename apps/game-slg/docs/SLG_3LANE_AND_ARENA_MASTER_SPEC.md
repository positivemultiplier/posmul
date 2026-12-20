# PosMul Game-SLG 마스터 기획 · 아키텍처 명세서 (v3.0 — 3라인 산맥 3일천하 × 1일 연무전)

- **문서 용도**: 대표님(기획) · Gemini(QA/아트/리뷰) · Antigravity IDE(구현/DB/빌드) 간 단일 진실 공급원(SSOT)
- **저장 경로**: `apps/game-slg/docs/SLG_3LANE_AND_ARENA_MASTER_SPEC.md`
- **기준 앱**: `@posmul/game-slg` (`game.posmul.com`)
- **절대 가드레일**: `apps/game-slg/AGENTS.md` 100% 준수 (P2W 0% · 공정 상한 +0% · `vertical_game` 스키마 격리 · PMC 직접 지급 전면 금지)

---

## 1. 한 줄 요약 & 핵심 차별점

PosMul Game-SLG는 LoL처럼 거대 산맥으로 갈린 **탑·미드·바텀 3라인 맵**에서 두 진영(5연맹 vs 5연맹, 목표 최대 2,000명)이 **72시간(3일천하)** 동안 성채를 격파하며 승부를 가리고, 성채 함락이 실제 제3자 공익 기부로 이어지는 시즌제 전략 SLG입니다.

- **명확한 전선 & 짧은 결판**: 지루한 1달짜리 외교 눈치싸움 대신 3라인 전선 + 72시간 결판.
- **3 고정 + 2 숨김 자유 연맹 배치**: 라인마다 연맹 1개는 고정 배치, 나머지 2개 자유 연맹의 배치 위치를 정찰로 찾아내고 대응하는 매크로 심리전.
- **평일 1일 연무전 + 주말 3일천하**: 평일에는 24시간 덱 대결(연무전)로 AI 군사 덱 실험·용병 스카우트·예측 마켓을 돌리고, 주말 72시간에 3라인 대규모 전쟁을 치르는 주간 리듬.
- **P2W 0% & 무과금 필수화**: 대장군급 공정 상한(+0% 직접 스탯 우위) + 관료(공병·보급·정찰·버프성 유지) 없이는 공성 자체가 불가능한 구조.

---

## 2. 주간 운영 리듬 (평일 1일 연무전 × 주말 3일천하)

| 구분 | 모드 | 시간 · 규모 | 핵심 플레이 & PosMul 연동 |
|---|---|---|---|
| **평일 (월~목)** | **1일 연무전** (MVP 1단계 선출시) | 24시간 · 16~200명 | AI 군사 3안 추천 덱 실전 검증, 블라인드 3인 1부대 덱 토너먼트, 선봉장/용병 스카우트 평점 산출, 경기 전 3분 승자 예측 마켓(PMP → PMC) 상시 가동 |
| **주말 (금~일)** | **3일천하** (3라인 전쟁) | 72시간 · 최대 2,000명 (200명×5연맹×2진영) | 탑·미드·바텀 3라인 성채 진출(5성→핵심성), 3번째 버프성 쟁탈, 관문전/연장전 시 연무 대결 발동, 핵심성 함락 시 기부 확정 |

---

## 3. 1000 × 1000 산맥 3라인 맵 & Sparse Grid 설계

### 3.1 지형 구조
- **전체 좌표계**: `1000 × 1000` (1,000,000 좌표), 단 70~80%는 이동·점령 불가 거대 산맥(`MOUNTAIN`)으로 구획.
- **3개 전략 라인(탑 · 미드 · 바텀)**: 산맥 사이로 뚫린 3개의 광폭 회랑(실효 플레이어블 영역 약 6~10만 타일).
- **산맥 샛길(로밍 관문)**: 2~3번째 성채 구간에서 인접 라인으로 넘어갈 수 있는 폭 3~5타일 협로. 소수 수비대가 길목을 틀어막거나, 자유 2연맹이 옆 라인으로 로밍(합류)하는 핵심 요충지.
- **양 진영 대칭 배치**: 남서(청진영 본진) ↔ 북동(홍진영 본진), 중앙 최심부에 최종 핵심성(낙양성) 배치.

### 3.2 MVP 활성 구역 스케일링 (콜드스타트 방어)
시즌 시작 전 라운지 사전등록 인원에 따라 동일 코드베이스에서 활성 구역만 자동 개방합니다.

| 리그 규모 프리셋 | 등록 인원 | 활성 맵 크기 | 연맹 구성 |
|---|---|---|---|
| **MVP 소규모 (대장군급 파일럿)** | 20 ~ 200명 | `120 × 120` (활성 코어) | 진영당 3~5연맹 (빈 슬롯 AI 연맹 자동 충원) |
| **중규모** | 201 ~ 800명 | `300 × 300` | 진영당 5연맹 (연맹당 40~80명) |
| **풀 스케일 (목표)** | 801 ~ 2,000명 | `1000 × 1000` (산맥 압축형) | 진영당 5연맹 (연맹당 100~200명) |

### 3.3 Sparse Grid & AOI 청크 기술 규칙 (Supabase DB 보호)
- **빈 타일 미저장 원칙**: 기본 지형(`MOUNTAIN`, `PLAIN`, 자원 종류/레벨, 라인 ID)은 `(seasonSeed, q, r)` 순수 결정론적 함수로 즉시 계산하고, `vertical_game.tiles` 테이블에는 유저가 점령하거나 축성한 활성 타일만 저장합니다.
- **AOI(Area of Interest) 청크 구독**: 맵을 `32 × 32` 타일 섹터로 분할하고, 클라이언트는 카메라 시야 기준 주변 `3 × 3` (최대 9개) 청크만 Realtime 구독합니다.
- **고속 거점 이동**: `1000 × 1000`에서 이동 피로도를 줄이기 위해, 아군이 점령한 성채(1~5차 성) 간에는 고속 도로 행군(1~2초/타일) 및 전방 막사 재배치를 허용합니다.

---

## 4. 3일천하(72시간) 진행 & 성채·버프성 시스템

### 4.1 72시간 타임라인
- **Day 1 (0~24h · 진출과 정찰)**: 토지 개척 및 라인 성채 진출(약 2시간당 성 1개 템포, 야간 공성 동결 구간 고려 시 Day 1에 3번째 버프성 전후까지 진출). 정찰을 통해 상대 자유 2연맹의 숨김 배치 파악.
- **Day 2 (24~48h · 전면전과 버프성 쟁탈)**: 3번째 버프성 및 4~5번째 성채를 둔 대규모 힘싸움, 산맥 샛길 로밍, 보급선 차단, 무훈 경쟁.
- **Day 3 (48~72h · 핵심성 공성과 기부 확정)**: 5개 성채를 돌파한 라인에서 핵심성(낙양성) 최종 공성. 함락 및 수성 확정 시 보상(PMP)과 제3자 공익기관 기부 확정.
- **교착 시 연장전**: 72시간 종료 시 핵심성 미함락이면 연무전(대표 덱 대결) + 버프성 효과 점증(시간당 +10% 중첩)으로 강제 결판.

### 4.2 라인별 5성 진출 & 3번째 '버프성' 규칙
- **라인 역할 비고정**: 탑·미드·바텀에 고정 역할을 강제하지 않고, 지형·자원·성채 배치에 따라 진영이 자유롭게 전략 수립.
- **3번째 성 = 버프성**:
  - 점령 시 진영 총사령관 또는 관료가 **공격 / 방어 / 자원 / 행군** 4종 버프 중 1종을 선택 활성화.
  - **전환 쿨다운**: 악용(전투 직전 무한 스왑) 방지를 위해 선택 후 **4시간 고정**.
  - **상실 시 즉시 해제**: 버프성을 상대 진영에 빼앗기면 해당 버프가 즉시 꺼짐.

---

## 5. '연무전(3인 1부대 덱 대결)' 시스템 (일기토 발전형)

1대1 일기토 대신, 기존 `battle-simulator.service.ts`(8라운드 3인 1부대 전투)와 `BattleReplayStage.tsx`를 그대로 활용하는 《삼국지 천하결전》식 연무전을 도입합니다.

- **진행 방식 (블라인드 덱 픽)**:
  - 양 진영 대표(선봉장 또는 1일 연무전 참가자)가 3인 1부대 덱 1~3개를 비공개 제출.
  - 마감 시 동시 공개 → 교전 시작 전 **3분간 승자 예측 마켓 오픈** (전 진영 유저 PMP 참여 → 적중 시 PMC).
  - 8라운드 자동 전투 리플레이 동시 관전 (3판 2선승 또는 5판 3선승).
- **3일천하 연계 효과**: 관문·핵심성 공성 전 연무전 승리 진영은 **사기 +15% · 공성 피해 +10%**, 패배 진영은 사기 하락 및 출전 무장 체력 감소.
- **1일 연무전(평일 독립 모드)**: 24시간 단위 스위스 라운드/토너먼트로 운영해, 소수 인원에서도 매일 덱 빌딩·카운터·예측 재미를 검증하고 주말 3일천하 선봉장 용병 스카우트 평점으로 연결.

---

## 6. 연맹(구단·용병제) & 대장군급 공정 매칭

### 6.1 연맹 4대 직책 (구단 운영 + 시즌 용병 계약)
- **총사령관 (1명)**: 진영 전체 오더, 자유 2연맹 숨김 배치 결정, 버프성 정책 승인, 연무전 오더.
- **군단장 (3명)**: 탑·미드·바텀 각 라인 집결 및 공성 지휘.
- **선봉장 (9명)**: 최전선 교전 및 연무전 대표 출전 (평일 1일 연무전 성적 기반 용병 영입 가능).
- **관료 (무과금 필수 인력)**: 공병(도로·성벽 파괴), 보급(충차·식량 운송 — 보급 끊기면 아군 사기·공격력 하락), 정찰(상대 자유 2연맹 탐색), 버프성 유지.

### 6.2 대장군급(MVP 단일 리그) & 공정 상한(+0% P2W)
- **등급 제한 매칭**: MVP는 대장군급 단일 리그로 매칭 성립 여부 검증 후 상위/하위 리그 확장. 과금으로 등급을 올려 하위 시즌을 학살하는 구조 원천 차단.
- **구독 & 치장 원칙**: 구독(사단장/연대장/소대장)은 직접 스탯 우위(+0%)가 아니라 덱 프리셋 슬롯, 무장 교체/치환 유연성, 연참/막사/무장 치장 스킨 중심.

---

## 7. AI 군사 (덱 빌딩 & 메타 다양성 엔진)

- **3안 추천 엔진 (`ai-strategist.service.ts`)**: 유저 보유 무장·전법·취향(속전속결/지구전/공성)을 입력받아 **① 정석 덱 ② 개성 덱 ③ 실험(카운터) 덱** 3안을 제안.
- **약점 & 카운터 명시**: 각 추천 덱의 취약 병종·취약 상태이상·추천 대응 덱을 함께 노출.
- **인기 덱 대응 보정 (0티어 복붙 억제)**: 서버 내 동일 3인 조합 점유율이 임계치(예: 20%)를 넘으면 해당 조합에 대한 대응 보정(받는 피해 +3~5% 또는 카운터 덱 보너스)이 자동 적용.
- **시즌 메타 설계**: 시즌마다 핵심 무장 1명을 중심으로 사전 설계된 카운터 덱 4종을 함께 배치.

---

## 8. 아트 · 명장면 스토리 · 음성 파이프라인

- **화풍 정본 (Style Bible)**: 현대적 신국풍(Modern Neo-Chinese Guofeng) 디지털 일러스트 — 밝고 드라마틱한 역광(노을·아침 햇살), 3/4 역동적 액션 포즈, 바람에 날리는 망토·비단 띠, 무장별 시그니처 컬러 & 역사적 명장면 배경.
- **일관성 유지 3원칙**:
  1. 카테고리별 골든 레퍼런스 3장(신국풍 무장 1 · 내성 배경 1 · 맵 프롭 1) 고정 첨부.
  2. 무장별 삼국지 역사 명장면 1컷 + 3~5초 시그니처 음성 대사 세트 제작 (예: 관우 온주참화웅 *"이 술잔이 식기 전에, 화웅의 목을 베어 돌아오겠소!"*).
  3. Antigravity 후처리 스크립트(`scripts/normalize-assets.mjs`)로 해상도·색온도·WebP/JPG 압축·MP3 변환 일괄 통일.

---

## 9. Antigravity IDE 아키텍처 & 단계별 구현 체크리스트

### 9.1 신규 도메인 모듈 배치 (`apps/game-slg/src/domain/services/`)
- `mountain-3lane-map.service.ts` — 1000×1000 산맥 3라인 + 5성 + 샛길 + 활성 구역 스케일링 순수 좌표 생성기 (Sparse Grid).
- `faction-lane-buff.service.ts` — 2진영 × 5연맹(3 고정 + 2 자유 숨김) 배치, 3번째 버프성 4택 1 및 4시간 쿨다운·상실 해제 순수 정책.
- `arena-tournament.service.ts` — 1일 연무전(24시간) 및 3일천하 관문 연무전 블라인드 덱 제출 · 3판 2선승 매칭 · 예측 마켓 훅 연동.
- `ai-strategist.service.ts` — 보유 무장 기반 정석/개성/실험 3안 추천 + 서버 점유율 기반 인기 덱 대응 보정 계산기.

### 9.2 핵심 TypeScript 계약 (초안)

```ts
export type LaneId = "TOP" | "MID" | "BOT";
export type FactionSide = "BLUE" | "RED";
export type BuffCityOption = "ATTACK" | "DEFENSE" | "RESOURCE" | "MARCH_SPEED";
export type AllianceRoleTitle = "SUPREME_COMMANDER" | "CORPS_LEADER" | "VANGUARD_CAPTAIN" | "OFFICER";

export interface BuffCityState {
  readonly cityId: string;
  readonly lane: LaneId;
  readonly ownerSide: FactionSide | null;
  readonly activeBuff: BuffCityOption | null;
  readonly lockedUntilIso: string | null; // 선택 후 4시간 고정
}

export interface FactionAllianceDeployment {
  readonly allianceId: string;
  readonly side: FactionSide;
  readonly slotType: "FIXED_LANE" | "FLEX_HIDDEN";
  readonly assignedLane: LaneId;
  readonly revealedToEnemy: boolean; // 정찰 또는 첫 교전 시 true
}

export interface ArenaMatchSubmission {
  readonly matchId: string;
  readonly playerId: string;
  readonly side: FactionSide;
  readonly blindDeckHash: string;
  readonly squadSnapshots: ReadonlyArray<{
    readonly troopType: string;
    readonly generalIds: readonly [string, string, string];
  }>;
  readonly predictionClosesAtIso: string; // 교전 3분 전 예측 마감
}
```

### 9.3 `vertical_game` DB 확장 대상 (마이그레이션 설계)
- `vertical_game.faction_deployments`: 진영별 5연맹 배치(`slot_type`, `assigned_lane`, `revealed_to_enemy`).
- `vertical_game.buff_cities`: 라인별 3번째 버프성 점령 상태 및 선택 버프·`locked_until`.
- `vertical_game.arena_matches` / `vertical_game.arena_submissions`: 1일 연무전 & 관문 연무전 블라인드 덱 제출, 리플레이 시드, 예측 게임 ID 연동.
- `vertical_game.player_generals`: `doctrine_code TEXT` 컬럼 추가 (Lv.20 병법 특성 영속화).
- 기존 `tiles` 테이블: 활성 점령/축성 타일만 Sparse 저장 + `(season_id, chunk_x, chunk_y)` 복합 인덱스로 32×32 AOI 청크 조회 최적화.

### 9.4 권장 개발 순서 (Sprint 로드맵)
- **Phase A (MVP 1단계 — 1일 연무전 + AI 군사)**: `arena-tournament.service.ts` + `ai-strategist.service.ts` + 연무전 관전/예측 UI → 소수 인원(16~100명)으로 매일 가동 검증.
- **Phase B (MVP 2단계 — 3라인 산맥 맵 + 버프성)**: `mountain-3lane-map.service.ts` (소규모 120×120 프리셋 우선) + `faction-lane-buff.service.ts` + LoL 3라인 미니맵.
- **Phase C (풀 스케일 — 2,000명 5대5 연맹전)**: 32×32 AOI 청크 구독 + 구단/용병 4대 직책 권한 + 1000×1000 산맥 풀맵 개방 + PosMul 예측/기부 원장 실연동.

### 9.5 필수 검증 명령 (`c:\G\posmul` 루트 기준 PowerShell)
```powershell
pnpm -F @posmul/game-slg type-check
pnpm -F @posmul/game-slg test -- --passWithNoTests
pnpm -F @posmul/game-slg lint
pnpm -F @posmul/game-slg build
```
