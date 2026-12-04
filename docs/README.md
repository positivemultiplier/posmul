# PosMul 공식 문서 체계 (SSOT 8권 · 월간 이사회 거버넌스)

> **현재 최신 버전**: `v2026-12-ad-hoc-2` (2026-12-04 제2차 긴급 임시 이사회 반영)  
> **담당 비서 스킬**: `posmul-board-secretary` (정기 이사회 · 임시 이사회 총괄)

---

## 1. 딱 10초 만에 프로젝트 파악하기

- **최신 정본 (유일한 SSOT)**: 👉 **[docs/current/00_INDEX_AND_CHANGELOG.md](./current/00_INDEX_AND_CHANGELOG.md)**
- **외부 심사위원 · 투자자 · AI 레드팀 전달용 1파일 합본 (최신)**: 👉 **[docs/releases/2026-12-ad-hoc-2/POSMUL_BUNDLE_2026-12-ad-hoc-2.md](./releases/2026-12-ad-hoc-2/POSMUL_BUNDLE_2026-12-ad-hoc-2.md)**

---

## 2. 디렉터리 구조

| 폴더 | 역할 | 수정 규칙 |
| :--- | :--- | :--- |
| **`current/`** | **유일한 최신 정본 8권 (`00`~`07`)** — 철학·제품·경제·법무·기술·ADR·레드팀 장부 | 정기/임시 이사회 합의 시 갱신 |
| **`releases/`** | **매달 1일 정기 이사회 스냅샷 & 통합 번들(`YYYY-MM/`)** | 봉인(Read-Only 타임캡슐) |
| **`scripts/`** | 월간 스냅샷 & 1파일 번들 자동 생성 PowerShell 스크립트 | `build-monthly-release.ps1` |
| **`appendix/`** | 세부 전문 부록 (아키텍처 감사 보고서, 리텐션 전략, 힐링룸, SLG, Git/협업 가이드) | 도메인별 필요 시 참고·갱신 |
| **`archive/`** | 과거 버전 격리 (`2026-12-pre-ssot/`, `2026-11-pre-v3/`, `2025-2026-history/`) | 참조·복구 전용 (대외 공유 금지) |

---

## 3. 정본 8권 빠른 이동 (`docs/current/`)

| # | 문서 | 핵심 주제 |
| :---: | :--- | :--- |
| **00** | [00_INDEX_AND_CHANGELOG.md](./current/00_INDEX_AND_CHANGELOG.md) | 목차, 시제 규약(`[LIVE]`/`[NEXT]`/`[VISION]`), 월간 변경 이력 |
| **01** | [01_VISION_AND_STORY.md](./current/01_VISION_AND_STORY.md) | AI 정보 홍수 속 메타인지 예측 → 기부 철학, 2027 모두의창업 서사 |
| **02** | [02_PRODUCT_AND_DOMAINS.md](./current/02_PRODUCT_AND_DOMAINS.md) | 예측 게임·챌린지(킬링 콘텐츠) 집중 전략 및 전 도메인 실구현 |
| **03** | [03_ECONOMY_AND_MONEYWAVE.md](./current/03_ECONOMY_AND_MONEYWAVE.md) | `PMP`/`PMC` 이중 화폐 헌법, MoneyWave 2단계 재원, 정산 수식 |
| **04** | [04_LEGAL_AND_COMPLIANCE.md](./current/04_LEGAL_AND_COMPLIANCE.md) | 비사행성 논리(공익 예산 지정권), 세액공제 배제, 챌린지 합법화, B2B 기준 |
| **05** | [05_TECH_AND_ARCHITECTURE.md](./current/05_TECH_AND_ARCHITECTURE.md) | 모노레포·Supabase 스키마·보안 감사 성적표·AI 파이프라인 |
| **06** | [06_DECISION_LOG_ADR.md](./current/06_DECISION_LOG_ADR.md) | 핵심 의사결정 기록부 (ADR-001 ~ ADR-009) |
| **07** | [07_RED_TEAM_AND_RISKS.md](./current/07_RED_TEAM_AND_RISKS.md) | 레드팀 지적·리스크 추적 장부 (빈집털이 방지, Brier Score 등 보관) |

---

## 4. 월간 정본 릴리즈 실행 명령 (PowerShell)

```powershell
# 매달 1일 정기 이사회 스냅샷 + 1파일 번들 생성
powershell -ExecutionPolicy Bypass -File "c:\G\posmul\docs\scripts\build-monthly-release.ps1" -Version "2027-01"

# 임시 이사회 긴급 스냅샷 생성
powershell -ExecutionPolicy Bypass -File "c:\G\posmul\docs\scripts\build-monthly-release.ps1" -Version "2026-12" -Tag "ad-hoc-1"
```
