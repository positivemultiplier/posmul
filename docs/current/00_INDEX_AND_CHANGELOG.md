# 00. PosMul 정본 인덱스 & 월간 변경 이력 (SSOT Index)

> **현재 버전**: `v2026.12` (최신 임시 이사회 반영: `v2026-12-ad-hoc-2`)  
> **기준일**: 2026-12-04  
> **문서 거버넌스**: Docs-as-Code + CalVer(`vYYYY.MM`) · 매달 1일 **정기 이사회** 스냅샷 봉인 / 수시 **임시 이사회** 반영  
> **담당 비서**: `posmul-board-secretary` (이사회 비서실장)

---

## 1. 이 폴더(`docs/current/`)만 읽으면 되는 이유

PosMul의 모든 최신 기획·경제·법무·기술·의사결정·리스크는 **오직 `docs/current/` 8권**에만 존재합니다.  
외부 심사위원, 투자자, 신규 협업자, AI 레드팀에게 프로젝트를 공유할 때는 개별 문서 대신 월간 자동 합본인 **`docs/releases/YYYY-MM/POSMUL_BUNDLE_YYYY-MM.md`** 1개 파일만 전달하면 100% 최신 현실을 기준으로 정확한 검토가 가능합니다.

### 시제(Status) 표기 규약 (전 문서 공통 의무)
모든 기능·전략·목표는 외부 오해를 막기 위해 반드시 아래 3가지 배지 중 하나로 구분합니다.

| 배지 | 의미 | 예시 |
| :---: | :--- | :--- |
| **`[LIVE]`** | 현재 프로덕션/개발 코드베이스에 실제 구현·작동 중 | PMP/PMC 원장, 예측 게임, K-물품 위시리스트, Housing-Pro |
| **`[NEXT]`** | 설계가 확정되어 다음 실행 스프린트/Phase에서 구현 예정 | 챌린지 비사행성 리디자인, 빈집털이 방지 캡, Brier Score 보정 |
| **`[VISION]`** | 장기적 비전·지향점 (현 시점 세일즈/구현 약속 아님) | IFRS S1 Social 지표 편입, 삼식부기·블록체인, 소상공인 Local League |

---

## 2. 정본 8권 구성 및 담당 참모(Owner)

| 번호 | 파일명 | 핵심 내용 | 담당 참모 (Owner) |
| :---: | :--- | :--- | :--- |
| **00** | [00_INDEX_AND_CHANGELOG.md](./00_INDEX_AND_CHANGELOG.md) | 정본 목차, 시제 규약, 월간 릴리즈 변경 이력 | 이사회 비서실장 |
| **01** | [01_VISION_AND_STORY.md](./01_VISION_AND_STORY.md) | 핵심 철학(AI 정보 홍수 속 메타인지 예측 → 자원 배분 기부), 2027 모두의창업 방향 | 대표님 · 총괄 |
| **02** | [02_PRODUCT_AND_DOMAINS.md](./02_PRODUCT_AND_DOMAINS.md) | 도메인별 실구현 현황, **예측 게임·챌린지(킬링 콘텐츠)** 집중 전략, UX/네비게이션 | Prediction · Forum · Donation · Ranking · Growth |
| **03** | [03_ECONOMY_AND_MONEYWAVE.md](./03_ECONOMY_AND_MONEYWAVE.md) | `PMP`/`PMC` 이중 화폐 헌법, MoneyWave 재원(상금·사업수익 → EAT), 정산 수식 | Economy · Consume |
| **04** | [04_LEGAL_AND_COMPLIANCE.md](./04_LEGAL_AND_COMPLIANCE.md) | 비사행성 방어 논리(공익 예산 집행 지정권), 세액공제 영구 배제, 챌린지 합법화, B2B 기준 | 법무 · Donation · Consume |
| **05** | [05_TECH_AND_ARCHITECTURE.md](./05_TECH_AND_ARCHITECTURE.md) | 모노레포(`posmul-web`, `housing-pro`, `auth-economy-sdk`), Supabase DB, 보안 감사 결과 | 기술 총괄 · Housing-Pro · Game-SLG |
| **06** | [06_DECISION_LOG_ADR.md](./06_DECISION_LOG_ADR.md) | 핵심 의사결정 기록(ADR-001~): 무엇을 버리고, 지키고, 미뤘는가 | 전 참모 합의 |
| **07** | [07_RED_TEAM_AND_RISKS.md](./07_RED_TEAM_AND_RISKS.md) | 레드팀 지적사항·기술/경제 부채 영구 추적 장부(빈집털이, Brier Score, 챌린지 정화 등) | 레드팀 방어 전담 |

---

## 3. 월간 릴리즈 & 이사회 변경 이력 (Changelog)

### `v2026-12-ad-hoc-2` (2026-12-04 — 제2차 긴급 임시 이사회 · PosMul Decision Manager 2단계 분할 & 시즌 리그 vs 전체 랭킹 분리)
- **시즌 승강제 리그 vs 전체 누적 랭킹 역할 완전 분리 (ADR-009)**: **`/ranking`**은 전국·읍면동·직업군 기반 **누적 명예의 전당(장기 평판·Brier·선한 영향력)**으로 고정하고, **카테고리별 승강제 리그**는 소그룹(8~12인)이 매 라운드 1:1 대결로 승강을 겨루는 **단기 시즌제 `PMP` 획득처**로 명확히 분리.
- **2단계 분할 개발 전략 확정 (ADR-009)**:
  - **Phase 1 (`[NEXT]` · 프로토타입 `/prediction/league-lab` 구현 완료)**: 3대 핵심 카테고리 리그(`증시·경제` · `문화·예술·소비` · `주거·생활경제`) + 투명한 공식 `[🤖 AI 스파링 봇]`(콜드스타트 빈자리 자동 채우기, 보상 `0원`, 인간 유입 시 자동 교체) + 경량 `league` 4테이블 + 조별 라커룸(`/forum` 연계) + 우승·승격 시 대한민국 온기 지도(`/donation/map`) 명패 연계. `주거·생활경제` 리그는 40~60대 전문가 톤 유지(캐릭터 UI 분리).
  - **Phase 2 (`[VISION]` / 후속 확장)**: 다마고치 분신 몰트봇(포스멀 프렌즈 연동 · API 0원 2층 시그널 엔진 · `PMB → PMP` 일일 `100~150 PMP` Hard Cap · 1인 1봇 · 주인 7일 활성 잠금) + 친구 프라이빗 리그(FPL 방식) + `game.posmul.com` 군주 스탯 연동(상한 +5~10%).
- **핵심 프로토타입 확장 반영**: `/dashboard` 메타인지 성적표·FM 6각형 24스탯(`IDEA-001`), `/donation/map` 대한민국 온기 지도·QR 디지털 명패(`IDEA-002`), `/prediction/ai-guide-lab` 흐린 AI 점선 가이드(`IDEA-003`), `/prediction/league-lab` 카테고리별 승강제 리그(`IDEA-006`) 프로토타입을 `develop` 코드베이스에 반영.

### `v2026-12-ad-hoc-1` (2026-12-03 — 제1차 긴급 임시 이사회 · 수익 엔진 & 개인정보 방화벽 확정)
- **주력 수익 엔진 대전환 (ADR-008)**: 단가가 낮은 트랙 A 일반 광고를 `PMP 무료 자판기(Faucet)`로 재정의하고, **`TimeConsume` 스폰서 예측(착한 앞광고 배지) + 예측형 설문 3-in-1 라이트 파일럿(200~300만 원) + `Housing-Pro` Opt-in 벤치마크 리서치**를 초기 주력 현금 엔진으로 승격.
- **`1 PMC = 1원` 페깅 문구 철회 (ADR-008)**: 회계·법무 방어를 위해 고정 환산 표기를 폐기하고 **"확정 실물 기부 예산 100% 현금 담보 발행(공익 물품 배분 티켓)"**으로 명문화.
- **개인정보보호법 제23조 민감정보 하드 방화벽 & 앞광고 의무 신설 (ADR-007)**: `prediction(politics)` / `forum(agora)` 로그와 광고·설문 타겟팅 DB 물리적 분리(JOIN 금지), 행태 타겟팅 폐기(문맥·제로파티만 허용), 익명 집계 통계 납품, 스폰서 예측 앞광고 배지 표기 의무 확정.
- **Brier Score & Telemetry 실코드 팩트 교정**: 백엔드 엔진(`collective-intelligence-engine.ts`, `prediction-learning-stats.service.ts`, `decision_telemetry`, `api/ranking`)이 이미 `[LIVE]` 90% 구현되어 있음을 반영하고, 마이페이지 메타인지 성적표 UI는 플레이가 누적되며 자연스럽게 체감하는 `[NEXT]` 콘텐츠로 정리.

### `v2026.12` (2026-12-03 — 제1차 정기 이사회 · SSOT 8권 체계 출범)
- **문서 거버넌스 전면 개편**: `docs/` 루트, `docs/v2/`, `docs/2027/`로 분산되어 있던 문서를 모두 `docs/archive/2026-12-legacy/`로 아카이브하고 **`docs/current/` 8권 단일 정본 체계** 및 **월간 통합 번들(`POSMUL_BUNDLE_YYYY-MM.md`)** 자동화 구축.
- **핵심 포커스 재정립**: AI 정보 홍수 속 메타인지 훈련(**1단계 정답 있는 예측 게임 집중** → **2단계 정답 없는 기부 의사결정**)을 최상위 북극성으로 명문화.
- **법무 Kill-Switch 즉시 제거 (`[LIVE]` 반영 완료)**: `/other/gift-aid` 페이지 및 전역 개인 세액공제·기부금 영수증 문구 전면 삭제 (ADR-001). PMC의 법적 정의를 **"법인 공익예산의 집행 지정권"**으로 확정.
- **챌린지(`/challenge`) 전략 확정**: 킬링 콘텐츠로 유지하되, 사행성 용어('판돈', '뺏어오기', '3% 호스트 수수료') 제거 및 합법적 메타인지 대결 리디자인을 `[NEXT]` 최우선 과제로 등록 (ADR-002).
- **네비게이션(`ThreeRowNavbar`) 유지 확정**: 3단 도메인 네비게이션 구조 유지 (ADR-003).
- **레드팀 장부 신설 (`07_RED_TEAM_AND_RISKS.md`)**: 빈집털이 방지(유동성 연동 상한), 확률 입력 + Brier Score 보정 리포트, 초기 MoneyWave Cold-Start 회계 표현, B2B KCGS/GRI 413 리포지셔닝을 추적 항목으로 영구 기록.
- **IFRS S1 시제 격리**: `[LIVE]`/`2027 주력` 표기를 철회하고 **`[VISION]`(장기 지향점)**으로 명확히 분리 (ADR-004).
