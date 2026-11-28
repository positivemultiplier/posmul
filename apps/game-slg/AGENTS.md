# `@posmul/game-slg` 전용 Agent 규칙

> PosMul 게임 수직 확장 버티컬 앱(`apps/game-slg`, `game.posmul.com`) 전용 규칙입니다. 상세 기획·규칙·로드맵은 [GAME_SLG_MASTER_PLAN.md](file:///c:/G/posmul/docs/GAME_SLG_MASTER_PLAN.md) 및 [posmul-game-slg SKILL](file:///c:/G/posmul/.agent/skills/posmul-game-slg/SKILL.md)을 참조합니다.

## 1. 아키텍처 (Tier 2 Clean Feature Slice)
- **3단 책임 분리**:
  1. **순수 게임 엔진 (`src/domain/`)**: 육각(Hex) 좌표 계산, 인접 연지 판정, 8라운드 전투 시뮬레이터, 병종 상성, 지연 자원 계산식, 야간 보호/수성 규칙 등 외부 의존성 0 (단위 테스트 필수).
  2. **서버 액션/API (`src/app/actions/`, `src/app/api/`)**: 서버 인증(`supabase.auth.getUser()`) + Zod 검증 + 원자적 PostgreSQL RPC 호출 (`SELECT ... FOR UPDATE`).
  3. **UI & Canvas (`src/components/`, `src/app/**/page.tsx`)**: **500줄 이하** 순수 UI 및 HTML5 Canvas 렌더러 (`supabaseAdmin` 직접 import 금지, `lucide-react` 아이콘 사용).

## 2. 도메인 · 보안 · 경제 가드레일 (Never Break)
- **스키마 격리**: 모든 테이블·RPC는 **`vertical_game` 스키마 전용** (`public` 스키마 신규 테이블 금지, 전 테이블 RLS ON).
- **서버 권위 & 동시성**: 자원 생산은 `last_synced_at` 지연 평가(Lazy Evaluation)로 계산하며, 타일 점령·전투·성채 수성 판정은 **클라이언트 연산 신뢰 금지 → 단일 PostgreSQL 원자 RPC (`FOR UPDATE`)**로만 커밋합니다.
- **경제 헌법 준수**:
  - 활동 보상은 오직 **`PMP`만 지급** (Phase 2 `@posmul/auth-economy-sdk` 일일 Hard Cap 적용).
  - **`PMC` 직접 지급 및 환금 전면 금지** (`PMC`는 오직 *"그 성을 차지할 자는?"* `Prediction` 예측 성공 보상으로만 발행).
  - 예측 승부조작 차단: 성채 공성 예측은 **공성 개시 전 마감**, 참가자의 **타 세력 역베팅 차단**.
- **인증 & IDOR 차단**: 모든 쓰기 Server Action/API는 서버 인증 필수 (`params.userId` 폴백, `DEMO_USER_ID` 하드코딩, `any` 타입 금지).
- **IP & 법적 준수**: 삼국지연의·정사 기반 자체 AI 아트·고유 전법명만 사용(타 상용 게임 에셋·고유 스킬명 복제 금지). 성채 기부물품은 개인 경품이 아닌 **제3자 공익기관 기부**로 명시.
- **환경 하드코딩 금지**: 프로덕션 링크에 `http://localhost:*` 하드코딩 금지.

## 3. 검증 명령 (`c:\G\posmul` 루트 기준 PowerShell)
```powershell
pnpm -F @posmul/game-slg type-check
pnpm -F @posmul/game-slg test -- --passWithNoTests
pnpm -F @posmul/game-slg lint
pnpm -F @posmul/game-slg build
```
