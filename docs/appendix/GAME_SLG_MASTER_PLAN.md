# PosMul Game-SLG (`game.posmul.com`) 마스터 기획 & 아키텍처 정본 (v1.0)

> **작성일**: 2026-11-28 · **상태**: 대표님 1:1 설계 인터뷰 확정본 (Phase 0 착수 직전)
> **담당 도메인 참모**: [posmul-game-slg SKILL](file:///c:/G/posmul/.agent/skills/posmul-game-slg/SKILL.md)
> **상위 헌법**: [PosMul 모노레포 헌법 (AGENTS.md)](file:///c:/G/posmul/AGENTS.md) · [POSMUL_WHITEPAPER.md](file:///c:/G/posmul/docs/POSMUL_WHITEPAPER.md) · [DOMAIN_FLOW_AND_DECISIONS.md](file:///c:/G/posmul/docs/DOMAIN_FLOW_AND_DECISIONS.md)

> [!IMPORTANT]
> **신규 작업자(개발자·기획자·AI 에이전트) 온보딩 가이드**
> 이 문서는 `game.posmul.com` 삼국지 SLG 수직 확장 프로젝트의 **단일 진실 원천(SSoT)**입니다. 코드를 작성하거나 기획을 확장하기 전에 반드시 본 문서와 [apps/game-slg/AGENTS.md](file:///c:/G/posmul/apps/game-slg/AGENTS.md), [posmul-game-slg SKILL](file:///c:/G/posmul/.agent/skills/posmul-game-slg/SKILL.md)을 먼저 읽어주세요.

---

## 1. 프로젝트 비전: 왜 PosMul이 삼국지 SLG를 만드는가?

`game.posmul.com`은 `pro.posmul.com`(`apps/housing-pro`)에 이은 PosMul 생태계의 **게임 수직 확장(Vertical) 엔진**입니다.
단순히 재미있는 웹 게임을 만드는 데 그치지 않고, 정통 삼국지 SLG의 핵심 재미(타일 개척·장수 조합·연맹 공성전)에 **PosMul의 2대 핵심 가치(예측 `Prediction` + 기부 `Donation`)**를 결합해 자생적인 `EAT`(세후 순이익)와 선한 영향력 순환을 만듭니다.

### 3대 핵심 킬러 컨셉
1. **기부물품이 걸린 성(城) 공성·수성전 (`SLG × Donation`)**
   - 중원 주요 성채(낙양·허창·장안 등)에 실제 **기부물품(K-물품기부 / 기관기부 / 기업 ESG 후원 물품)**이 걸립니다.
   - 성을 함락한 뒤 **12~24시간 수성 유지**에 성공하면, 최종 점령자/연맹(`[연맹명] + 공성 MVP`)의 이름으로 실제 기부물품이 수혜 기관에 전달되고 PosMul 명예의 전당에 영구 기록됩니다.
2. **"그 성을 차지할 자는?" 예측 게임 (`SLG × Prediction`)**
   - 기부 성채의 보호막 해제(공성전 개방)가 사전 예고되면, PosMul `Prediction` 마켓에 ***"누가 [낙양성]을 최종 점령·수성할 것인가?"*** 예측 게임이 열립니다.
   - 게임 플레이어와 PosMul 관전자들이 `PMP`로 판세를 예측하고, 수성 확정 시 서버 오라클이 자동 정산하여 적중자에게 **`PMC`를 발행**합니다.
3. **착한 과금(`EAT`) 양방향 선순환 (`SLG × Economy`)**
   - 무과금 천장이 있는 **소프트 가챠 + 편의/치장 과금**으로 핵과금 P2W를 억제하며, 세후 순이익(`EAT`)을 기준으로 **일정 비율은 성채 기부물품 재원 풀**, **일정 비율은 PosMul 플랫폼 `MoneyWave` 풀**로 자동 환류합니다.

---

## 2. 생태계 연동 아키텍처 (Mermaid)

```mermaid
flowchart LR
    subgraph GAME["game.posmul.com (apps/game-slg · vertical_game 스키마)"]
        MAP["육각(Hex) 타일 개척<br/>내정 · 장수 3인 부대"]
        SIEGE["기부 성채 공성전<br/>(보호막 해제 예고 → 12~24h 수성)"]
        BM["소프트 가챠 · 치장/편의 BM<br/>+ 기업 ESG 스폰서 성채"]
    end

    subgraph CORE["posmul.com 코어 (packages/auth-economy-sdk)"]
        ECON["Economy 원장<br/>(PMP Hard Cap · EAT 정산)"]
        PRED["Prediction 마켓<br/>'이 성을 먹을 자는?'"]
        DON["Donation · Ranking<br/>K-물품기부 · 명예의 전당"]
    end

    MAP -->|"일일 활동 → PMP 적립 (Cap)"| ECON
    ECON -->|"PMP 베팅 (공성 전 마감)"| PRED
    SIEGE -->|"공성 예고 출제 / 수성 확정 오라클"| PRED
    PRED -->|"적중 시 유일하게 PMC 발행"| ECON
    SIEGE -->|"수성 성공: [연맹+MVP] 명의 기부 확정"| DON
    BM -->|"EAT 일부 → 성채 기부물품 풀"| SIEGE
    BM -->|"EAT 일부 → MoneyWave 풀 이관"| ECON
```

---

## 3. 확정된 기술 스택 & 아키텍처 결정

| 항목 | 확정 스펙 | 결정 이유 |
| :--- | :--- | :--- |
| **앱 위치** | `c:\G\posmul\apps\game-slg` (`game.posmul.com`) | `apps/housing-pro`와 동일한 모노레포 독립 앱. 1단계 독립 검증 후 2단계에 `@posmul/auth-economy-sdk` 스위치 결합 |
| **DB 스키마** | Supabase 전용 **`vertical_game` 스키마** (1단계부터 구축) | 1단계부터 대표님·지인 멀티 동시 접속 테스트 가능. 기존 `posmul` DB에 잔여 게임 테이블 0건 확인 완료 |
| **진행 엔진** | 비동기 타임스탬프 + 시즌제 (`seasons.speed_multiplier`) | 상시 WebSocket 게임 서버 비용 없이 Next.js + Supabase로 안정 구동. 테스트(`10x`/수성 15분)와 실전(`1x`/수성 12~24h)을 DB 설정으로 전환 |
| **클라이언트 UI** | 모바일 우선(PC 반응형) + **HTML5 Canvas(육각 맵/행군/전투) & React/Tailwind UI** 하이브리드 | Canvas로 60fps 전술 지도 손맛 확보, React로 내정·장수·연맹·기부·예측 팝업 고속 개발 |
| **비주얼 톤** | 육각(Hex) 동양 수묵·청동 전술 지도 + AI 생성 장수(20~30명)·성채 아트워크 | 타 상용 게임 IP 침해 방지 + 초기부터 완성도 높은 게임 몰입감 확보 |
| **서버 무결성** | 지연 자원 계산(`last_synced_at`) + PostgreSQL 원자 RPC(`SELECT ... FOR UPDATE`) | DB 쓰기 부하 최소화 + 동시 타격 이중 점령·클라이언트 치트 원천 차단 |

---

## 4. 핵심 게임 규칙 & 필수 특이사항 요약

> 상세 공식 룰은 [slg-rules-and-roadmap.md](file:///c:/G/posmul/.agent/skills/posmul-game-slg/references/slg-rules-and-roadmap.md) 참조.

1. **정통 육각(Hex) 타일 개척**: 40×40 테스트 중원 맵(확장 가능), 인접 타일(연지) 점령, 명성 기반 영토 상한, 자원지 Lv.1~10, 4대 자원(식량·목재·철·석재) + 금화.
2. **장수 & 전투**: 3장수 1부대(주장·부장2), 4병종 상성(기병 > 방패병 > 궁병 > 창병 > 기병 + 공성 병기), 8라운드 턴제 자동 전투 시뮬레이터 및 상세 리포트.
3. **기부 성채 공성·수성 룰**:
   - **개방 예고제**: 공성 개시 전 사전 예고(예측 마켓 베팅 시간 확보).
   - **12~24시간 수성 확정**: 함락 후 카운트다운 시작, 중간 탈환 시 리셋, 끝까지 수성한 세력(`[연맹명] + 공성 MVP` / 개인전은 단독 명의)으로 기부 확정.
   - **승부조작 방어**: 공성 시작 전 예측 마감 + 참여자의 타 세력 역베팅 원천 차단.
4. **한국형 SLG 보호 & 시즌제**:
   - 신규 **48시간 초보자 보호막** + **야간 보호(00:00~08:00 KST)** 기본 탑재.
   - **시즌 리셋 경계**: 영토·건물·자원·병력·장수 레벨 초기화 / **보유 장수 카드·치장 스킨·기부 훈장·`PMP`/`PMC` 영구 보존**.
5. **경제 헌법 & 법적 가드레일**:
   - **`PMC` 직접 지급 절대 금지** (오직 `Prediction` 성공 보상), `PMP`/`PMC` 환금 불가.
   - 성채 기부물품은 점령자 개인 경품이 아닌 **제3자 공익기관(K-물품기부) 직접 전달**.
   - Phase 3 유료 소프트 가챠 오픈 전 **확률형 아이템 확률 공개** 및 **게임물관리위원회 등급분류** 필수.

---

## 5. 기존 PosMul DB 재활용 자산 (2026-11-28 실DB 점검 완료)

라이브 DB(`fabyagohqqnusmnwekuc`) 전수 점검 결과 충돌하는 기존 게임 테이블은 **0건**이며, Phase 2 결합 시 아래 테이블을 바로 연동합니다:
- **`donation.direct_donation_items`** / **`donation.donation_institutes`**: 성채 기부물품 매핑 원본.
- **`prediction.prediction_games`** (`external_id`, `data_source`, `prediction_type = 'RANKING'`): 성채 공성 예측 게임 자동 생성·정산 대상.
- **`economy.site_feature_flags`**: `economy.vertical.game_slg` 마스터 스위치 및 `users.auth.sso_subdomain` 쿠키 SSO 확장.

---

## 6. 단계별 실행 로드맵 (현재 상태: Phase 0~1.5 완료 · Phase 2 결합 준비)

- **[x] Phase 0 — 기반 스캐폴딩 & `vertical_game` DB 구축**: `apps/game-slg` Next.js 앱 생성(포트 3002), `vertical_game` 13개 테이블/RLS/원자적 RPC 7종/테스트 시즌(`10x`, 수성 15분) 마이그레이션 및 보안 검증 완료.
- **[x] Phase 1 & 1.5 — 플레이어블 육각 SLG 코어 + 비주얼/가챠/연맹/AI 고도화**:
  - 40×40 육각 Canvas 전술 지도(영토 외곽 국경선·산맥/강/관문/이중 성곽·금빛 기부 오라·행군 남은 초 배지·우측 상단 천하 미니맵·실시간 출진 HUD)
  - 연지 개척·영토 포기·지연 자원 내정·8라운드 결정론적 전투·참전 경험치 레벨업·기부 성채 공성 & 수성 카운트다운 확정 루프
  - 동양 수묵화 AI 장수 초상화 12종·명장 등용 주점(소프트 가챠·30회 5★ 천장·게임산업법 확률표 공개)·연맹 창설/가입(연지 공유)·AI 군웅 3세력 능동 확장 틱 구현 완료.
- **[ ] Phase 2 — PosMul 생태계 결합**: `@posmul/auth-economy-sdk` SSO·일일 `PMP` RPC, 성채 공성 → `Prediction` 자동 연동/오라클 정산(`PMC`), 수성 확정 → `Donation` K-물품기부 & `Ranking` 명예의 전당 연동.
- **[ ] Phase 3 — BM · `EAT` 환류 & 정식 시즌 1 런칭**: 소프트 가챠(유료 확장), 편의/치장 과금, 기업 ESG 스폰서 성채, `EAT` 양방향 분배 원장(기부 풀 / `MoneyWave`), 게임위 등급분류 확인 후 `game.posmul.com` 정식 오픈.
