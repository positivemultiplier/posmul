# MOD-01: 하단 가로 부대 선택 & 예비군 충원 출정 도크

- **상태**: 구현 완료 (`deploy-20261230-406`, 커밋 `5103cf1d` 라이브 배포 완료)
- **레퍼런스 출처**: 《삼국지: 천하결전》 실플레이 녹화 영상 (`화면 녹화 중 2026-12-30 001710.mp4`, 15초)
- **핵심 목표**: 출진 시 보이지 않는 자동 만충 대신, **토지 클릭 → 점령/행군 → 하단 가로 부대 선택 도크 → `[출정]` 바로 왼쪽 `[예비군 충원 / 빠른 보충]` 1클릭 → 즉시 만충 확인 후 `[출정]`**의 직관적 2클릭 통제 루프 구현.

## 1. 레퍼런스 팩트 분해 (타임스탬프 시퀀스)
1. **00:00~00:04 (타일 선택)**: 지도 위 타일 클릭 시 타일 옆에 세로 명령 메뉴(`점령` / `행군` / `부지` 등) 노출.
2. **00:05~00:07 (하단 부대 선택 도크 등장)**: 명령 클릭 시 타일 메뉴가 닫히고, 화면 하단에 **가로형 부대 초상화 카드 선택 바**가 열림.
   - 상단 헤더: `"출정할 부대를 선택하세요."` · 우측 `[편성]` 버튼.
   - 카드 표시: 상태 띠(`대기 중`/`주둔 중`/`행군 중`), 주장 초상화·레벨·병종 아이콘, 하단 `병력 N`.
   - 손실 부대(예: `17,320 / 30,000`) 선택 시 우측 **`[출정]` 버튼 바로 왼쪽에 `[🪖 13,000 빠른 보충]` 버튼**이 조건부 노출됨.
3. **00:08~00:10 (1클릭 보충 → 출정)**: `[빠른 보충]` 1클릭 즉시 부대 병력이 만충(`30,000`)으로 갱신되고 보충 버튼은 사라짐 → 우측 황금 `[출정]` 1클릭으로 즉시 행군선 출진.

## 2. 3인 미니 검증 회의 요약 (UX · CTO · 레드팀)
- **UX 이사**: 숨겨진 자동 만충보다 **유저가 눈으로 부족 병력을 보고 1클릭으로 채우는 통제감**이 훨씬 우수함. 상단 바에 보유 예비병·부상병 수, 예상 승률, `🔄 추천 병종 전환` 버튼까지 통합.
- **CTO**: 기존 실서버 `handleUnifiedSmartRefillSquad`가 자원 부족 시 `configureSquadAction(maxTroops)`를 그대로 호출해 `"예비병이 부족합니다"` 에러를 뱉던 버그와, `RecruitTroopsUseCase` 최소 징병 `100명` 강제 하한, `healWoundedAction` 미연동을 함께 정리.
- **레드팀 엣지 케이스 방어**:
  1. **자원 일부 부족 시 통째 실패 방지**: `planServerSmartRefill` 순수 함수로 `① 보유 예비병 무료 투입 → ② 부상병 치료(식량 1/명) → ③ 가용 자원 한도 내 최대 즉시 징병`을 계산해 **부분 충원**까지 에러 없이 처리.
  2. **예비병·자원 모두 0일 때 막다른 길 방지**: 버튼이 `[징병 필요 · 내성 징병 열기]`로 전환되어 즉시 내성/징병 모달로 연결.
  3. **예비병 상한 초과 방지**: 기존 예비병 + 신규 치료/징병량이 `maxReserveTroops`를 초과하면 기존 예비병을 먼저 부대에 투입해 공간을 확보한 뒤 치료/징병 실행.

## 3. PosMul SLG 적용 규칙 (서버·도메인)
- `planServerSmartRefill` 결과(`fromReserve + healWounded + recruitAmount`) 범위 내에서만 `configureSquadAction`의 `assignTroops`를 전달해 서버 `예비병 부족` 예외를 구조적으로 차단.
- `RecruitTroopsUseCase` 최소 징병 하한: `100 → 1`명.
- 기본 `autoRefillOnDispatch`: `false` (유저가 도크에서 `[예비군 충원 / 빠른 보충]`을 명시적으로 클릭).

## 4. 구현 매핑 & 검증 체크리스트
- **신규 파일**:
  - `apps/game-slg/src/domain/services/smart-refill-plan.ts`
  - `apps/game-slg/src/domain/__tests__/smart-refill-plan.test.ts` (단위 테스트 5건)
  - `apps/game-slg/src/presentation/components/DispatchSquadDock.tsx`
- **수정 파일**:
  - `apps/game-slg/src/application/use-cases/command.use-cases.ts`
  - `apps/game-slg/src/presentation/components/EmptyTileQuickOverlay.tsx`
  - `apps/game-slg/src/presentation/components/GameViewportClient.tsx`
- **반응형·회귀 확인**: 모바일 가로 스크롤 부대 카드 열 + 데스크톱 가로 1열 배치, `EmptyTileQuickOverlay` 점령 클릭 시 선차단 없이 도크 오픈.
