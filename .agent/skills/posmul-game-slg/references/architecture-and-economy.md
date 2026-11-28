# Game-SLG (`game.posmul.com`) — 아키텍처 · DB 설계 · PosMul 경제 연동 · 안티패턴

> 상위 헌법: [SKILL.md](../SKILL.md) · 마스터 문서: [GAME_SLG_MASTER_PLAN.md](file:///c:/G/posmul/docs/GAME_SLG_MASTER_PLAN.md)

---

## 1. 모노레포 허브 앤 스포크 구조 (`apps/game-slg`)

`apps/housing-pro`(`pro.posmul.com`)와 동일한 PosMul 수직 버티컬 패턴을 따릅니다.

* **독립 프론트엔드 앱 (Spoke):** `c:\G\posmul\apps\game-slg` (`game.posmul.com`, Vercel 독립 배포)
  * **렌더링 하이브리드**: HTML5 Canvas(육각 월드맵 줌/드래그, 뷰포트 컬링, 행군 경로, 전투 연출) + React/Tailwind UI(내정, 장수, 연맹, 기부 성채 현황, 예측 위젯)
  * **3단 책임 분리 (Tier 2 Clean Feature Slice)**:
    1. `src/domain/`: 순수 TypeScript 게임 엔진 (육각 좌표 `q, r`, 인접 연지 검증, 병종 상성·전법 전투 시뮬레이터, 지연 자원 계산식, 야간 보호/수성 판정 — 외부 의존성 0, 단위 테스트 필수)
    2. `src/app/actions/` & `src/app/api/`: 서버 인증(`supabase.auth.getUser()`) + Zod 검증 + PostgreSQL 원자 RPC 호출
    3. `src/components/` & `src/app/`: 500줄 이하 순수 UI 및 Canvas 컨트롤러 (`supabaseAdmin` 직접 import 금지)
* **공통 코어 SDK (Hub):** `packages/auth-economy-sdk`
  * Phase 1에서는 Auth 어댑터를 경유해 테스트 계정/게스트 진입을 지원하고, Phase 2에서 `@posmul/auth-economy-sdk` 쿠키 SSO(`posmul.com ↔ pro.posmul.com ↔ game.posmul.com`) 및 `PMP` 원자 지급 RPC를 스위치 ON 방식으로 결합합니다.

---

## 2. 데이터베이스 설계 원칙 (`vertical_game` 스키마 격리)

단일 PosMul Supabase 프로젝트(`fabyagohqqnusmnwekuc`) 내부에 **`vertical_game` 전용 스키마**를 신설합니다.

### 핵심 테이블 구성안
| 테이블 (`vertical_game.*`) | 역할 및 핵심 컬럼 |
| :--- | :--- |
| `seasons` | 시즌 메타 정보 (`speed_multiplier`, `hold_duration_seconds`, `night_shield_start_hour`, `night_shield_end_hour`, `status`). 테스트 시즌은 `10x` / 수성 `15분`, 정식 시즌은 `1x` / 수성 `12~24시간`으로 코드 변경 없이 제어 |
| `players` | 시즌별 군주 상태 (`user_id`, `nickname`, `faction_type` [USER/AI], `home_q`, `home_r`, `food/wood/iron/stone/gold`, `hourly_*_rate`, `last_synced_at`, `newbie_shield_until`, `fame_max_tiles`) |
| `alliances` / `alliance_members` | 연맹 정보, 직위, 연맹 누적 기부 명예 |
| `hex_tiles` | `(season_id, q, r)` PK. 지형(`terrain`), 자원지 등급(`level 1~10`), 소유자(`owner_player_id`, `owner_alliance_id`), 주둔군/방어력, 성채 연결(`city_id`) |
| `cities` | 중원 주요 성채 (낙양·허창·장안·업성 등). 성벽 내구도(`durability`), 보호막 해제 예정 시각(`siege_opens_at`), 현재 점령자/연맹, **수성 확정 예정 시각(`hold_confirmed_at`)** |
| `city_donation_bounties` | 성채에 걸린 기부물품 매핑 (`city_id`, `direct_donation_item_id` 또는 `institute_id`, `sponsor_name`, `estimated_value`, `status` [LOCKED/OPEN/HOLDING/DONATED], `winner_alliance_id`, `mvp_player_id`, `prediction_game_id`) |
| `generals` / `player_generals` | 삼국지 장수 마스터(20~30명 시작, 병종 적성·스탯·고유 전법) 및 유저 보유 장수(영구 자산 + 시즌 레벨 분리) |
| `squads` / `marches` | 3장수 1부대 편성(주장·부장1·부장2, 병력 수, 사기/체력) 및 타임스탬프 기반 행군 큐(`departed_at`, `arrives_at`, `action_type` [OCCUPY/SIEGE/REINFORCE/RETURN]) |
| `battle_reports` | 전투 로그 JSONB (턴별 전법 발동, 병력 손실, 공성 기여도, 승패 결과) |
| `eat_allocation_ledger` | Phase 3 게임 수익 `EAT` 정산 → `[성채 기부물품 풀]` / `[PosMul MoneyWave 풀]` 분배 원장 |

### 필수 서버 백엔드 패턴 (2대 생명선)
1. **지연 평가 자원 동기화 (Lazy Resource Evaluation)**
   - 매초 크론으로 유저 자원을 갱신하지 않습니다.
   - `now() - last_synced_at` 경과 시간 × `hourly_*_rate`로 창고 상한(`storage_cap`)까지 서버 RPC 내부에서 즉시 정산 후 행동을 처리합니다.
2. **행 잠금 기반 원자적 판정 RPC (`SELECT ... FOR UPDATE`)**
   - 두 부대가 같은 타일/성채에 동시 도착하거나 자원을 소비할 때 JS에서 Read-Modify-Write 하지 않고, 단일 PostgreSQL RPC 안에서 대상 행(`hex_tiles`, `cities`, `players`)에 `FOR UPDATE` 락을 걸고 전투·점령·수성 타이머 갱신을 원자적으로 커밋합니다.

---

## 3. PosMul 생태계 4대 연동 계약 (Phase 2~3)

| 연동 도메인 | 기존 라이브 DB 테이블 재활용 | 계약 및 가드레일 |
| :--- | :--- | :--- |
| **Economy (`PMP`)** | `economy.pmp_pmc_accounts`<br>`economy.pmp_pmc_transactions`<br>`economy.site_feature_flags` | 일일 게임 활동(출석·개척·공성 참여)은 오직 **`PMP`만 지급** (일일 Hard Cap 원자 RPC, `economy.vertical.game_slg` 플래그 통제). **`PMC` 직접 지급 전면 금지** |
| **Prediction (`PMC` 생성)** | `prediction.prediction_games` (`external_id`, `data_source = 'GAME_SLG'`, `prediction_type = 'RANKING'`) | 기부 성채 공성 예고(`siege_opens_at`) 시 *"누가 [성채명] 최종 수성에 성공할까?"* 예측 게임 생성 → 공성 개시 전 베팅 마감 → 참가자 타 세력 역베팅 차단 → 수성 확정 시 자동 오라클 정산(`PMC` 발행) |
| **Donation (기부 결실)** | `donation.direct_donation_items`<br>`donation.donation_institutes`<br>`donation.donations` | 12~24시간 수성 성공 시 `city_donation_bounties` 확정 → 점령 `[연맹명] + 공성 MVP` 명의로 실제 K-물품기부/기관기부 실행 및 인증서 발급 |
| **EAT 분배 & Ranking** | `economy.money_wave_history`<br>`ranking.user_scores` | 소프트 가챠·편의/치장 과금의 세후 순이익(`EAT`)을 `[성채 기부물품 풀]`과 `[PosMul MoneyWave 풀]`로 분리 적립. 점령/기부 명예를 PosMul 명예의 전당에 등재 |

---

## 4. 개발자 커뮤니케이션 가이드 (안티패턴 교정표)

| 흔한 잘못된 제안 (Anti-Pattern) | 참모의 교정 지침 (Architectural Guidance) |
| :--- | :--- |
| *"기부 성채를 점령하면 보상으로 유저에게 PMC를 바로 1,000씩 지급합시다."* | **절대 불가.** PosMul v3.0 경제 헌법 위반입니다. `PMC`는 오직 `Prediction` 예측 성공 보상으로만 발행됩니다. 성채 점령 보상은 **점령자 명의 실제 기부물품 전달 + 명예의 전당 훈장 + 일일 캡 내 PMP**로 설계하세요. |
| *"성채 마지막 1타(막타) 친 개인 유저 이름으로만 기부를 걸면 구현이 쉽습니다."* | **불가.** 연맹원들이 주둔군을 다 깎아놨는데 막타만 가로채는 분쟁이 발생합니다. 연맹 공성에서는 **`[연맹명] + 공성 기여도 1위(MVP)` 공동 명의**로 귀속하세요. (1단계 단독전에서만 개인 명의) |
| *"매 1분마다 Cron을 돌려 모든 유저의 식량·목재·철을 DB UPDATE 합시다."* | **불가.** 유저가 늘어나면 DB 쓰기 락과 I/O가 폭발합니다. `last_synced_at` 기반 **지연 평가(Lazy Evaluation)**로 유저 행동/조회 시점에 서버 RPC가 일괄 계산하세요. |
| *"행군 도착 처리를 프론트엔드 타이머가 끝나면 클라이언트가 전투 결과를 계산해 서버로 보내게 합시다."* | **절대 불가.** 명백한 클라이언트 치트 취약점입니다. 모든 전투 시뮬레이션·자원 차감·타일 점령은 **서버 RPC(`SELECT ... FOR UPDATE`)가 권위 있게 판정**하고 결과 리포트만 클라이언트에 반환하세요. |
| *"공성전 중간에도 실시간으로 예측 베팅을 열면 더 쫄깃하지 않을까요?"* | **불가 (승부조작 위험).** 공성 도중 당사자 연맹이 일부러 성을 내주고 역베팅해 `PMC`를 빼먹는 어뷰징이 발생합니다. 예측은 **공성 개시 전 마감**하고, **참가자의 타 세력 역베팅을 차단**하세요. |
| *"일단 `public` 스키마에 게임 테이블 만들고 나중에 옮기겠습니다."* | **불가.** PosMul 헌법상 `public` 스키마 신규 도메인 테이블은 전면 금지입니다. 처음부터 **`vertical_game` 스키마 + 전 테이블 RLS 활성화**로 생성하세요. |
