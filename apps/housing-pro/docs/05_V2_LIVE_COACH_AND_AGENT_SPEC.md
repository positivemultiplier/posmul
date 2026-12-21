# [문서 5] `05_V2_LIVE_COACH_AND_AGENT_SPEC.md` — 주택관리사 AI 라이브 회독 코치 + 소장Pro (v2)

> **기준일**: 2026-12-22 | **대상 앱**: `apps/housing-pro` (`https://pro.posmul.com`)

## 1. 전략 전환 요약 (Zero-Base Refocus)
- **기존 문제**: 2.5D 정원 경영, YPT 열공방·랭킹, 범용 독서/루틴, BYO-LLM, `소장Pro`가 혼재되어 정체성과 수치 정합성이 흐려짐.
- **v2 핵심 방향**: **주택관리사 AI 라이브 회독 코치(수험생) + 소장Pro(현직 관리소장)**에 집중.
  - 킬러 루프: **종이책 비추기 → 고해상도 1장 정밀 채점(위장 정답 검출) → 음성 구두 복습 → 69단원 회독표 · 망각곡선 O/X · PMP 자동 기록**

## 2. 디자인 시스템 (Minimal Editorial)
- **라이트 기본(`#F7F8FA` / `#FFFFFF`) · 다크 전환(`#0B0F17` / `#121826`)**
- **브랜드 액센트**: 딥 인디고(`#4F46E5` / 다크 `#6366F1`)
- **상태색 3종**: `O` 에메랄드 · `★/위장정답` 앰버 · `X/과태료 경고` 로즈
- **원칙**: 장식용 이모지 배제(`lucide-react` 통일), 숫자 `tabular-nums`, 전역 플로팅 `+` 버튼 제거, 공용 프리미티브(`src/components/ui/primitives.tsx`) 재사용

## 3. 정보 구조 (수험생 4탭 / 소장Pro 5탭)
| 탭 | 경로 | 핵심 역할 |
| :--- | :--- | :--- |
| **오늘 코칭** | `/` | `AI 라이브 회독 코치` & `종이책 1장 빠른 스캔` CTA, 실시간 지표, 복습 우선순위 Top 3 |
| **회독·기출** | `/study/planner`, `/study/solve`, `/study/books` | 69단원 회독표(`1R~5R`), 기출 1,400제 실전 풀이 |
| **약점 O/X** | `/study/ox`, `/scan` | `★`/`X`·위장 정답 망각곡선 드릴 및 라이브 스캔·코칭 |
| **분석·연동** | `/study/stats`, `/study/graph`, `/ai-gardener` | 취약 ROI 통계, 지식 그래프, BYO-LLM/MCP JSON Export |

## 4. Agent-First Tool 계약 (Gemini Live 하이브리드)
실시간 저해상도 영상만으로는 작은 `★`/`X` 마킹 판독 정확도가 떨어지므로, **음성·대화 코칭(Gemini Live)**과 **고해상도 1장 스틸 채점(`/api/scan/vision`)**을 Tool Calling으로 결합한다.

1. `scan_and_grade_page`: 고해상도 1장 판독 → `option_mastery` 저장 + 위장 정답 검출 + PMP(일일 300 상한) 적립
2. `get_weak_options`: 단원별 `★`/`X` 선지 및 근거 조문 조회
3. `record_verbal_ox_result`: 구두 O/X 정답 여부로 `streak_count` / `next_review_at` 갱신
4. `get_today_review_queue`: 69단원 회독표 기반 오늘 복습 우선순위 반환

## 5. 다음 단계 (Phase 2)
- 서버 발급 Gemini Live Ephemeral Token 엔드포인트(`/api/live/token`) + 일일 무료 체험 캡(정품 교재 시리얼 인증 유저 확장)
- `/scan`의 `LiveCoachPanel`과 실제 Gemini Live WebSocket 세션 연결
- `/garden`, `/study-room` 등 레거시 미사용 라우트 단계적 정리(리다이렉트 후 삭제)
