# 05. 시스템 아키텍처 · 기술 스택 · 보안 감사 현황

> **버전**: `v2026.12` | **담당 참모**: `기술 총괄` · `Housing-Pro` · `Game-SLG`  
> **실측 근거**: 2026-11-19 전수 아키텍처·DDD·DB 정밀 감사 + Phase 0~3 하드닝 완료 반영

---

## 1. 모노레포 & 멀티 앱 구조 (`c:\G\posmul`)

PosMul은 **Turborepo + pnpm + Next.js 15 + React 19 + Supabase(PostgreSQL 17)** 기반의 모노레포로, 중앙 코어 경제 엔진을 공유하면서 전문 버티컬 앱을 수직 확장할 수 있게 설계되어 있습니다.

```text
c:\G\posmul\
├── apps\
│   ├── posmul-web\                ◀ [LIVE] PosMul 코어 플랫폼 (Next.js 15, ~106 pages)
│   │                                 예측·챌린지·라이브·포럼·소비·기부·랭킹·힐링룸·관리자
│   └── housing-pro\               ◀ [LIVE] 1호 전문직 버티컬 (주택관리사 수험 O2O + 소장 Pro)
│                                     69단원 기출·AI 종이책 스캔·망각곡선 O/X·스터디룸·타이머
├── packages\
│   └── auth-economy-sdk\          ◀ [LIVE] 중앙 통합 SSO & PMP 일일 상한(Cap) 경제 엔진 SDK
│                                     TypeScript strict: true 0 error · 최신 DB 타입 동기화
├── supabase\
│   ├── migrations\                ◀ Phase 0~3 보안/원자 원장/인덱스 마이그레이션
│   ├── baseline\                  ◀ DR 스키마 베이스라인 스냅샷 (2026-11-19, 293 KB)
│   └── functions\                 ◀ Edge Functions (moneywave v4, auto-settle — verify_jwt: true)
└── docs\
    ├── current\                   ◀ 유일한 최신 정본 8권 (SSOT)
    └── releases\                  ◀ 매달 1일 스냅샷 & 통합 번들
```

---

## 2. Supabase 데이터베이스 아키텍처 (Schema-per-Bounded-Context)

- **프로젝트**: `posmul` (`ap-northeast-2`, PostgreSQL 17.4)
- **스키마 격리 원칙**: 도메인별 독립 스키마 운영 — `economy`, `prediction`, `donation`, `forum`, `consume`, `user`, `oauth_provider`, `vertical_housing`, (추후 `vertical_game`).
- **핵심 원장 및 정산 RPC (`[LIVE]`)**:
  - `economy.pmp_pmc_accounts` & `economy.pmp_pmc_transactions`: 모든 `PMP`/`PMC` 변동은 단일 원자적 PostgreSQL RPC(`grant_forum_pmp_capped`, `grant_vertical_pmp_capped`, `execute_ledger_transaction`, `settle_prediction_game`)를 통해 잔액 검증과 원장 기록을 1트랜잭션으로 처리.
  - `prediction.prediction_games`, `prediction.predictions`, `prediction.ai_forecasts`, `prediction.decision_telemetry`: 예측 게임, 참여, AI 균형 브리핑, 의사결정 텔레메트리(`viewed_briefing`, `deliberation_sec`, `stake_conviction_ratio`) 저장.
  - **메타인지·집단지성 도메인 엔진 (`[LIVE]` 백엔드 90% 구현)**: `collective-intelligence-engine.ts` (`Brier Score`, `Log Loss`, `Calibration Gap`, `ExperienceBiasReport`, `Condorcet/Borda`) + `prediction-learning-stats.service.ts` + `api/ranking/route.ts` 배지 연동 완료. *(개인정보보호법 제23조 준수를 위해 `prediction(politics)` / `forum(agora)`와 `consume`/설문 타겟팅 간 JOIN 금지 원칙 적용 — ADR-007)*
  - `economy.money_wave_daily_snapshots`, `economy.money_wave_hourly_game_pools`, `economy.money_wave_history`: MoneyWave 재원 배분 원장.

---

## 3. 보안 · 원장 무결성 · 코드 품질 실측 성적표 (`2026-11-19` 감사 & 시정 완료)

2026년 11월 19일 모노레포 전수 감사 및 **Phase 0~3 긴급 하드닝**을 완료하여 프로덕션 수준의 보안·타입 안전성을 확보했습니다.

| 검증 항목 | 하드닝 이전 (Before) | 현재 실측 상태 (After, `[LIVE]`) |
| :--- | :---: | :---: |
| **RLS 미활성 앱 테이블** | 7건 | **0건** (전 테이블 RLS 활성화) |
| **무조건 허용(`always_true`) RLS** | 다수 노출 | **0건** (공짜 베팅·사후 조작·시리얼 유출 전면 차단) |
| **`anon` 실행 가능 금전 RPC** | 40건 | **3건** (공개 읽기 3종만 허용, 금전 RPC `service_role` 격리) |
| **TypeScript `strict: true`** | `posmul-web`/`SDK` 미적용 | **3개 패키지 100% `strict: true` · 0 error** |
| **DDD/CA 순환 의존 & 역참조** | 4대 순환/역참조 | **0건** (ESLint `no-restricted-imports` 기계적 가드 적용) |
| **고아 경제 계정 오염** | 101건 (통계 10배 왜곡) | **무손실 아카이브 이관 완료** (`archived_orphan_*`) |
| **단위 테스트 & 양대 앱 빌드** | 가짜 테스트 혼재 | **Jest 39 suites / 431 tests PASS · 양대 앱 `next build` PASS** |

---

## 4. AI 파이프라인 & 자동화 (`[LIVE]`)

1. **뉴스·데이터 수집 (`/api/cron/feed-ingest`)**: 공공기관 1차 RSS·보도자료 및 카테고리 피드 자동 수집.
2. **예측 게임 생성 & 균형 브리핑 (`/api/cron/prediction-pipeline`)**: 양쪽 찬반 근거가 포함된 예측 이슈 자동 생성 및 AI 초기 전망 기록.
3. **자동 정산 (`/api/cron/prediction-settle` + `auto-settle` Edge Function)**: 공인 오라클 근거 기반 결과 확정 및 `settle_prediction_game` 원자적 정산 호출.
4. **Housing-Pro 멀티모달 AI 스캔 (`/scan`, `parse-toc`)**: Gemini 멀티모달 3중 폴백 기반으로 종이 교재 목차·문제 스캔 및 69개 단원 자동 매핑(최근 2026-11~12 집중 고도화 완료).

---

## 5. 알려진 기술 부채 (차기 개선 목록)

- **Split-Brain 아키텍처 정리 (`[NEXT]`)**: `apps/posmul-web/src/app/api/*` 라우트 다수가 `bounded-contexts/` UseCase를 거치지 않고 `supabaseAdmin`에 직결되어 있음 → 핵심 예측·챌린지·원장 경로 중심으로 점진 통합.
- **실광고 정산 → MoneyWave DB 자동 집계 (`[NEXT]`)**: 현재 스냅샷 수동/설정 연동 → 실제 광고 수익 및 버티컬 마진 원장 자동 연계.
- **Supabase 대시보드 제어면 작업 (`[NEXT]`)**: Postgres 17.4 보안 패치 업그레이드 및 Auth Leaked Password Protection 활성화.
