# MOD-05: 토지 정보 미니 카드 다이어트 & [전황] 직행

- **영역**: `[토지/UI]`
- **레퍼런스 출처**: 《삼국지: 천하결전》 토지 클릭 정보 팝업 (`화면 녹화 중 2026-12-30 022639.mp4`, 00:00~00:08)
- **상태**: 구현 완료 (`deploy-20261230-414`)
- **연결 주요 파일**:
  - `src/presentation/components/EmptyTileQuickOverlay.tsx`
  - `src/presentation/components/GameViewportClient.tsx`
  - `src/presentation/components/GameModalLayer.tsx`
  - `src/presentation/components/BattleReportModal.tsx`

## 1. 구현된 핵심 UX 규약
1. **초경량 토지 정보 미니 카드 다이어트 (`EmptyTileQuickOverlay.tsx`)**
   - `MOD-01` 출정 도크(`DispatchSquadDock`)와 중복되던 부대 선택 바·전투 예측·만충·병종 전환 박스를 과감히 제거하여 942줄 → ~330줄로 경량화.
   - 토지 클릭 시 **토지명·레벨**, **좌표 `(q, r)`**, **수비군 병력(+`ⓘ 정보` 접이식)**, **시간당 산출량**만 콤팩트하게 노출해 웹게임 맵 시야 확보.
2. **원클릭 `[전황]` 직행 (MOD-04 연동)**
   - 미니 카드 상단 배너와 하단 원형 퀵 바에 `[전황]` 버튼 배치(해당 좌표 전보가 있으면 건수 배지 `N` 표시).
   - 클릭 시 `GameViewportClient` → `GameModalLayer` → `BattleReportModal`에 `initialCoordFilter={{ q, r }}`를 전달해 해당 토지의 개척·교전 전보만 최신 시간순으로 즉시 표시.
   - 모달 닫기 시 좌표 필터 자동 초기화.
3. **3단 명령 스택 & 상세 접근 유지**
   - 우측 `[⚔ 점령]` / `[🛡️ 행군]` / `[🔨 부지]` 3단 버튼과 `정찰 · 예약 공성 · 상세 보기` 진입점 유지.
