# MOD-04: 정통 [전황] 전보함 & 하단 4탭 전투 분석 뷰어

- **영역**: `[전보/UI]`
- **레퍼런스 출처**: 《삼국지: 천하결전》 전황 인박스 & 4탭 상세 녹화 (`화면 녹화 중 2026-12-30 022639.mp4`, 00:08~01:17)
- **상태**: 구현 완료 (`deploy-20261230-413`)
- **연결 주요 파일**:
  - `src/domain/services/battle-report-inbox-policy.ts`
  - `src/domain/__tests__/battle-report-inbox-policy.test.ts`
  - `src/presentation/components/BattleReportModal.tsx`
  - `src/presentation/components/BattleReportInboxList.tsx`
  - `src/presentation/components/BattleWarReportView.tsx`
  - `src/presentation/components/BattleTwoColumnLogTab.tsx`
  - `src/presentation/components/BattleChartsTab.tsx`

## 1. 핵심 UX 구조 (레퍼런스 → PosMul SLG)
1. **2축 전보함 필터 (개인 중심 + 동맹 확장 준비)**
   - **1축 스코프**: `[개인]` / `[동맹]` (`allianceReports` optional prop으로 추후 연맹원 전보 연동 시 무수정 플러그인).
   - **2축 카테고리**: `[전체]` / `[개척]` (`defenderPlayerId === null`) / `[교전]` (`defenderPlayerId !== null`) / `[★ 즐겨찾기]`.
   - **좌표 드롭다운**: `전체 좌표` + 전보가 기록된 `(q, r)` 빈도순 필터 (`initialCoordFilter` prop으로 MOD-05 토지 미니 카드 `[전황]` 직행 지원).
2. **시간 기록 & 최신 시간순 정렬 (`sortBattleReportsChronologically`, `formatBattleReportTime`)**
   - 모든 전보 카드·연전 하위 경기(`제N경기`)·상세 교환비 스트립에 전투 시각(`MM-DD HH:mm:ss`)을 기록·표시하며, 인박스·필터·연전 그룹핑 전 구간에서 항상 **최신 전투 시간순(내림차순)**으로 정렬.
3. **연속 교전(연전) 아코디언 그룹핑**
   - 동일 `(targetQ, targetR)`에서 10분 이내 연속 발생한 전보를 자동 병합하여 `연속 교전 N경기 ▾` 토글로 접고 펼침 (`제N경기` ~ `제1경기`).
3. **즐겨찾기 500ms 쓰로틀**
   - 연속 클릭 시 500ms 쿨다운을 적용하고 `"조작이 너무 빈번합니다! 잠시 쉬었다가 다시 시도해 주세요."` 토스트 표시.
4. **하단 고정 4탭 바 + 좌표 이동 확인 팝업**
   - `BattleWarReportView` 하단에 `[전투 결과] [통계] [정보] [도표]` 4탭과 우측 `[다시 보기] [좌표 (q, r)] [★ 즐겨찾기]` 고정 배치.
   - `[좌표]` 클릭 시 `"좌표로 이동하시겠습니까? (q, r)"` 확인 팝업 → `[확인]` 시 모달 닫고 월드맵 카메라 이동.
5. **[정보] 탭 주요 전투 턴 컷인 배너**
   - 실전 회합 중 최고 피해/임팩트 스텝을 상단 컷인 배너(무장 초상화 + 회합 + 전법명 + `막대한 피해 N`)로 강조, 클릭 시 해당 회합으로 점프.
6. **[도표] 탭 5번째 차트 추가**
   - 기존 4종(병력 변화 / 가한 피해 / 받은 피해 / 치유)에 **`전법 시전 횟수 통계`** (`BattleTurnUnitPoint.skillsCast.length`) 추가 (DB 스키마 변경 0).

## 2. 향후 확장 포인트
- **동맹 전보 API 연동**: 서버에서 `allianceReports` 조회 후 `BattleReportModal`에 전달만 하면 `[동맹]` 탭이 즉시 활성화됨.
- **다시 보기 극장 고도화**: 별도 모듈에서 진행(현재 `[다시 보기]` 버튼은 기존 v3 극장/리플레이 스테이지에 연결 유지).
