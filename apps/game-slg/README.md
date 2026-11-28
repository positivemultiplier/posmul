# PosMul Game-SLG (`game.posmul.com`)

> PosMul 생태계의 게임 수직 확장 버티컬 — **삼국지 육각(Hex) 타일 개척 SLG × 기부 성채 수성전 × 예측 마켓 연동**

## 핵심 문서 (온보딩 필독)
- **마스터 기획 & 아키텍처 정본**: [GAME_SLG_MASTER_PLAN.md](file:///c:/G/posmul/docs/GAME_SLG_MASTER_PLAN.md)
- **담당 도메인 참모 스킬**: [posmul-game-slg SKILL](file:///c:/G/posmul/.agent/skills/posmul-game-slg/SKILL.md)
- **앱 전용 Agent 규칙**: [AGENTS.md](./AGENTS.md)

## DDD + Clean Architecture 4계층 구조
- `src/domain/` — 외부 프레임워크 의존성 0 순수 TypeScript 게임 엔진 (ESLint 강제 차단)
  - `value-objects/`: `HexCoord`, `ResourceBundle`, `TroopType`
  - `entities/`: 시즌·군주·타일·기부성채·장수·부대·행군·전투리포트 도메인 모델
  - `services/`: 연지/야간보호 정책, 지연 자원 동기화, 8라운드 결정론적 전투 시뮬레이터, 수성 확정 정책
  - `ports/`: Repository & Phase 2 PosMul 결합 포트(`IPosmulEconomyPort`, `IPredictionBridgePort`, `IDonationBridgePort`)
- `src/application/` — UseCase 6종 & DI Composition Root
- `src/infrastructure/` — Supabase `vertical_game` 스키마 리포지토리 & 원자적 RPC 어댑터
- `src/presentation/` & `src/app/` — HTML5 Canvas 육각 전술 지도 & 동양 수묵·청동 React UI (500줄 이하)

## 로컬 실행 & 검증 (PowerShell, 모노레포 루트 `c:\G\posmul` 기준)
```powershell
pnpm dev:game                     # http://localhost:3002 실행
pnpm -F @posmul/game-slg type-check
pnpm -F @posmul/game-slg test
pnpm -F @posmul/game-slg lint
pnpm -F @posmul/game-slg build
```
