# [문서 4] `04_HOUSING_PRO_MIGRATION_AND_ROADMAP.md` — `housing-pro` 전환 지침 및 마스터 로드맵 (믹싱 정본 v1.0)

> **기준일**: 2026-11-30 | **기반 프로젝트**: `apps/housing-pro` (`@posmul/housing-pro`)

---

## 1. 기존 `housing-pro` 전환 핵심 지침 (확정 A안 반영)

1. **기존 자산 100% 보존 및 프리셋 추상화:**
   - 주택관리사 69단원·1,400제 기출(`/study/solve`), `O/★/X` 스와이프(`/study/ox`), 종이책 AI 비전 스캔(`/scan`), 4단계 목차 파서(`/api/books/parse-toc`), 에빙하우스 망각곡선([forgetting-curve.ts](../src/lib/forgetting-curve.ts)), 기출 지식 그래프(`/study/graph`)는 절대 삭제하지 않는다.
   - 주택관리사를 `ProjectCategory = "EXAM_REVIEW"` 1호 버티컬 프리셋으로 편입하고, 독서(`READING`)·직장인 스킬업(`SKILL_WORK`)·습관 루틴(`ROUTINE`)과 동일한 코어 엔진 위에서 동작하게 한다.
   - 현직 관리소장 실무 워크스페이스 **`소장Pro`(`/pro/*`)**는 `Pro View` 원칙 그대로 보존하며, 기존처럼 소장 모드 저장 유저는 `/pro`로 자동 진입한다.
2. **하단 5대 탭 IA 재편 (결정 3-A):**
   - 학습/성장 모드 하단 5탭을 **`정원(/)` · `플래너(/planner)` · `스터디룸(/study-room)` · `AI 정원사(/ai-gardener)` · `아카이브(/archive)`**로 재편한다.
   - 기존 `/study/planner`는 `/planner`로 자연스럽게 연결·공존시키고, `/garden` 경로도 `/`와 동일한 정원 홈을 렌더링해 북마크·딥링크를 모두 지원한다.
3. **클린 아키텍처 & Strangler Fig:**
   - 기존 대형 파일(`study-curriculum-store.ts`, `ypt-focus-overlay.tsx`, `study/planner/page.tsx`)에 새 코드를 덧붙이지 않는다.
   - 순수 도메인(`src/domain/`), 서버 액션(`src/app/actions/`), 2.5D 아이소메트릭 SVG UI(`src/components/garden/`, `src/components/study-room/`)를 **파일당 500줄 이하**로 신규 구축한다.
4. **헌법·미결 항목(TBD) 처리 규칙:**
   - **경제 헌법:** `PMP`만 채굴(`economy.grant_vertical_pmp_capped`, 일일 300 PMP Hard Cap), `PMC` 직접 지급 전면 금지.
   - **수익 모델(BM) / 유료 게이팅:** `UserPlanCapabilities` 인터페이스 스텁만 두고 현재 전 기능 개방(`FREE_OPEN_BETA`).
   - **어뷰징 방지:** 가짜 타이머 감지 휴리스틱은 초기 보류하되, 서버 세션 인증·IDOR 차단·일일 300 PMP Hard Cap은 상시 유지.
   - **환경 격리:** 본진 링크(`posmul.com/healing-room`, `posmul.com/prediction`)는 `NEXT_PUBLIC_POSMUL_WEB_URL` 기반으로 구성하며 `localhost:3000` 하드코딩 금지.

---

## 2. 전체 마스터 로드맵 (Phase 1 ~ Phase 4)

| Phase | 목표 | 핵심 산출물 |
| :--- | :--- | :--- |
| **Phase 1: Core Loop & Isometric Base** *(현재 착수)* | 1호 유저 실전 검증 가능한 수직 슬라이스 완성 | • `vertical_housing` 범용 테이블 7종 DB 마이그레이션 + RLS/보안 검증<br>• 순수 도메인 엔진 (`garden-rules`, `presets`, `BYO-LLM v1.0 Zod 프로토콜`)<br>• 하단 5탭 개편 + 2.5D 아이소메트릭 SVG 정원 (`/`·`/garden`: 3×3 밭, 4단계 큰 나무, 원경 힐링룸 오두막, 잡초·빙고·이월)<br>• 플래너 (`/planner`: 범용 씨앗 + 주택관리사 프리셋 + 3×3 밭 배치 + 아침 자기 예측)<br>• 스터디룸 (`/study-room`: 타이머 즉시 입장 + 2.5D 스터디룸 + Supabase Realtime 프레즌스 + 반딧불이 + 이슬 방명록 + 종료 회고)<br>• AI 정원사 (`/ai-gardener`: Stage 1 표준 프롬프트 복사 & JSON 붙여넣기 반영)<br>• 아카이브 (`/archive`: 열매 아카이브 + Markdown/JSON Export + 기존 통계·지식그래프 연결) |
| **Phase 2: Anti-Loneliness & Study Depth** | 외로움 해소 소셜 고도화 & 목차 생태계 | • 룸별 실시간 매칭 필터 고도화 & 이웃 오두막 썸네일 프리뷰<br>• 목차 템플릿 공유소 (`is_public_template = true` 원클릭 복제)<br>• 잡초-선지 `option_mastery` 실시간 DB 양방향 동기화<br>• 빙고/풍년/자기 예측 밸런스 튜닝 및 주간 정원사 편지 자동 집계 |
| **Phase 3: PosMul Ecosystem Sync** | 본진(`posmul.com`)과 완전한 양방향 통합 | • `posmul.com` 힐링룸 AI 음악 DB 조회 → 스터디룸 BGM 직접 스트리밍<br>• 스터디룸 공동 집중 시간 → 마을의 비 버프 & 공동 기부 트리거<br>• 이웃 힐링룸 파도타기 & 포스멀 프렌즈 정원 도우미 인터랙션 |
| **Phase 4: Automation & Viral Scale** | 에이전트 자동화, 바이럴 및 수익화 | • BYO-LLM Stage 2 (`pro.posmul.com` MCP 서버 & 개인 Webhook)<br>• 4×4 밭 확장, 실시간 날씨 API, 책상 커스터마이징<br>• 30일/100일 타임랩스 & 공개 노력 증명서(`pro.posmul.com/@handle`)<br>• BM(유료 Pro 플랜) 활성화 |
