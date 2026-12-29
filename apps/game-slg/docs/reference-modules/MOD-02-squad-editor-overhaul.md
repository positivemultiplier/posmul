# MOD-02: 전체화면 부대 편성실 (장수별 개별 병력 · 5×3 스왑 · 팝업 진형 · 하단 트레이)

- **상태**: 구현 완료 (`deploy-20261230-408` `49e9c1e8` 라이브 + `deploy-20261230-409` UX 보완)
- **레퍼런스 출처**:
  - 《삼국지: 천하결전》 부대 편집 모드 영상 (`화면 녹화 중 2026-12-30 005257.mp4`, 78초)
  - 《삼국지: 천하결전》 빠른 분배 미리보기 · 드래그 편성 · 주성 대기 부대 팝오버 영상 (`화면 녹화 중 2026-12-30 012333.mp4`, 28초)
- **확정 설계 (대표님 결정)**: **장수별 개별 병력(B안)** + **초보자 기간 외 퇴진 시 예비병 미반환 · 징병 군량 80% 반환(B안)**

## 1. 레퍼런스 팩트 시퀀스
1. **1스크린 4구역 구조**: 좌측 `부대 1~5` 탭 + `[전체보기]`/`[추천 편성]`, 중앙 3인 2:3 풀카드 + 좌측 `[변경]`, 우측 컴팩트 진형 미니맵·병력·시너지 엠블럼 2종, 하단 `병력 분배 ↔ 무장 선택 트레이` 2모드 전환.
2. **정보의 팝업 분리**: 8대 진형 3×2 격자(`SquadFormationModal`)와 조합 보너스(`SquadSynergyPopover`)는 평소 컴팩트 카드로 접어두고 클릭 시에만 오버레이 오픈.
3. **`[전체보기 / 변경]` 5×3 일괄 스왑 보드**: `부대 1~5` 15명 장수와 진형을 한눈에 보고 드래그 앤 드롭 또는 클릭으로 즉시 맞교환(`MARCHING` 부대 잠금).
4. **장수별 개별 병력 & 2단계 분배 확정**:
   - **`[빠른 분배]` (미리보기 전용)**: 클릭 시 즉시 저장하지 않고, 보유 예비병 한도 내에서 3명에게 풀 분배될 예정치(`+N`)를 슬라이더와 카드 미리보기에만 표시.
   - **`[병력 분배]` (최종 확정)**: 사용자가 미리보기를 확인하고 클릭할 때만 서버에 저장·반영되며, 변경 예정이 있으면 황금 강조(`[병력 분배 확정]`)로 전환.
5. **퇴진 경고 (B안)**: 초보자 기간 외 무장 퇴진 시 `"예비병 미반환 · 징병 군량 80% 반환"` 확인 모달 노출.
6. **4축 필터 팝오버 + 가로 무장 트레이 드래그 배치**: 빈 슬롯(`+ 미출전`) 클릭 또는 퇴진 시 하단이 무장 트레이로 자동 전환, `등급·병종·진영·이름` 필터 + **클릭 및 상단 카드 슬롯 드래그 앤 드롭 배치** 동시 지원.
7. **사이드 부대 아이콘 주성 대기 팝오버**: `RightSquadsHud`에서 부대가 주성 대기(`IDLE`) 상태일 때 아이콘을 클릭하면 좌측에 빠른 설정 팝오버(`주성 이동` · `재편성` · 손실 시 `빠른 보충`)가 열림. 행군·주둔·교전 중에는 기존대로 실시간 좌표 포커스.

## 2. 3인 미니 검증 회의 & 레드팀 방어 규칙
- **UX 이사**: 55KB `SquadBarracksModal`의 세로 스크롤 지옥을 제거하고 1스크린 4구역 + 팝업 분리로 개편. 과금성 `[외형]`·`[방안으로 저장]`·중복 `보급품`은 제거하고 우리 게임 핵심(`병력·체력·병종 적성·육성 뱃지`)에 집중.
- **CTO**: `squads` 테이블 3컬럼(`commander_troops`, `vice1_troops`, `vice2_troops`) 마이그레이션 SQL을 추가하고 DB 미적용 환경에서도 무중단 동작하도록 Graceful Fallback 구현.
- **레드팀 방어**:
  1. **행군 중(`MARCHING`) 부대 스왑 차단**: 5×3 보드 행 잠금 + 서버 `status !== "IDLE"` 이중 차단.
  2. **부대 간 스왑 중 부분 실패·중복 방지**: `planCrossSquadGeneralSwap` 순수 계산 + 순차 저장 실패 시 서버 스냅샷 재동기화.
  3. **Zod 상한 선제 수정**: `ConfigureSquadSchema.assignTroops` `10,000 → 30,000`, `RecruitTroopsSchema` `100..2000 → 1..30000`, `players.buildings_json` 컬럼명 오타 수정.

## 3. PosMul SLG 적용 규칙 (도메인·서버)
- `resolveSquadMemberTroops`: 장수별 병력 합계 === `troopsCount` 불변식 보장 및 각 장수 `Lv×100 + 병영Lv×250` 상한 클램프.
- `evaluateSquadMemberTroopChange`: 초보자 기간 퇴진 시 예비병 100% 무료 반환 / 기간 외 퇴진 시 예비병 미반환·식량 `Math.floor(retiredTroops * 2 * 0.8)` 반환 / 부대 내 위치 이동은 퇴진 오판 차단.

## 4. 구현 파일 매핑
- **마이그레이션**: `docs/migrations/20261230_squad_member_troops.sql`
- **도메인·테스트**: `src/domain/services/squad-member-troops-policy.ts`, `src/domain/__tests__/squad-member-troops-policy.test.ts` (7건)
- **서버 계층**: `game-models.ts`, `repositories.ts`, `mappers-types.ts`, `mappers.ts`, `command.use-cases.ts`, `supabase-player.repository.ts`, `game.actions.ts`
- **UI 모듈**: `SquadFormationModal.tsx`, `SquadSynergyPopover.tsx`, `SquadOverviewSwapModal.tsx`, `SquadGeneralPickerTray.tsx`, `SquadEditorWorkspace.tsx`, `SquadBarracksModal.tsx`, `RightSquadsHud.tsx`, `GameModalLayer.tsx`, `GameViewportClient.tsx`
