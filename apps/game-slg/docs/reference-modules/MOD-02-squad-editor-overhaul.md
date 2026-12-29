# MOD-02: 전체화면 부대 편성실 (장수별 개별 병력 · 5×3 스왑 · 팝업 진형 · 하단 트레이)

- **상태**: 구현 진행 중 (`deploy-20261230-408` 예정)
- **레퍼런스 출처**: 《삼국지: 천하결전》 부대 편집 모드 실플레이 녹화 영상 (`화면 녹화 중 2026-12-30 005257.mp4`, 78초)
- **확정 설계 (대표님 결정)**: **장수별 개별 병력(B안)** + **초보자 기간 외 퇴진 시 예비병 미반환 · 징병 군량 80% 반환(B안)**

## 1. 레퍼런스 팩트 시퀀스
1. **1스크린 4구역 구조**: 좌측 `부대 1~5` 탭 + `[전체보기]`/`[추천 편성]`, 중앙 3인 2:3 풀카드 + 좌측 `[변경]`, 우측 컴팩트 진형 미니맵·병력·시너지 엠블럼 2종, 하단 `병력 분배 ↔ 무장 선택 트레이` 2모드 전환.
2. **정보의 팝업 분리**: 8대 진형 3×2 격자(`SquadFormationModal`)와 조합 보너스(`SquadSynergyPopover`)는 평소 컴팩트 카드로 접어두고 클릭 시에만 오버레이 오픈.
3. **`[전체보기 / 변경]` 5×3 일괄 스왑 보드**: `부대 1~5` 15명 장수와 진형을 한눈에 보고 드래그 앤 드롭 또는 클릭으로 즉시 맞교환(`MARCHING` 부대 잠금).
4. **장수별 개별 병력 & 퇴진 경고**: 하단 3명 개별 슬라이더 + `[빠른 분배]` + `[병력 분배]` + `귀환 시 자동 보충 ☑`. 초보자 기간 외 무장 퇴진 시 `"예비병 미반환 · 징병 군량 80% 반환"` 확인 모달 노출.
5. **4축 필터 팝오버 + 가로 무장 트레이**: 빈 슬롯(`+ 미출전`) 클릭 또는 퇴진 시 하단이 무장 트레이로 자동 전환, `등급·병종·진영·이름` 필터 지원.

## 2. 3인 미니 검증 회의 & 레드팀 방어 규칙
- **UX 이사**: 55KB `SquadBarracksModal`의 세로 스크롤 지옥을 제거하고 1스크린 4구역 + 팝업 분리로 전면 개편. 과금성 `[외형]`·`[방안으로 저장]`·중복 `보급품`은 제거하고 우리 게임 핵심(`병력·체력·병종 적성·육성 뱃지`)에 집중.
- **CTO**: 기존 `FormationStagePanel`·`cheongyeol-rules`·`troop-capacity-policy`·`configureSquadAction`을 최대한 재사용하되, `squads` 테이블 3컬럼(`commander_troops`, `vice1_troops`, `vice2_troops`) 마이그레이션 SQL을 추가하고 DB 미적용 환경에서도 무중단 동작하도록 Graceful Fallback을 구현.
- **레드팀 방어**:
  1. **행군 중(`MARCHING`) 부대 스왑 차단**: 5×3 보드에서 행군 부대 행 잠금 및 서버 `status !== "IDLE"` 이중 차단.
  2. **부대 간 스왑 중 부분 실패·중복 방지**: `planCrossSquadGeneralSwap` 순수 계산 + 순차 저장 실패 시 서버 스냅샷 재동기화.
  3. **Zod 상한 버그 선제 수정**: `ConfigureSquadSchema.assignTroops` 상한 `10,000 → 30,000`, `RecruitTroopsSchema` 범위 `100..2000 → 1..30000`, `players.buildings_json` 컬럼명 오타 동시 수정.

## 3. PosMul SLG 적용 규칙 (도메인·서버)
- `resolveSquadMemberTroops`: 장수별 병력 합계 === `troopsCount` 불변식 보장 및 각 장수 `Lv×100 + 병영Lv×250` 상한 클램프.
- `evaluateSquadMemberTroopChange`:
  - 초보자 기간(`now < newbieShieldUntil`) 퇴진/감소 → 예비병 **100% 무료 반환**.
  - 초보자 기간 이후 퇴진(장수 제거/교체) → 퇴진 장수 병력은 예비병 미반환, **군량(식량) `Math.floor(retiredTroops * 2 * 0.8)` 반환**.
  - 유지된 장수의 병력만 수동 감소 → 예비병 **100% 반환** (병력 재배분 자유 보장).

## 4. 구현 파일 매핑
- **마이그레이션**: `docs/migrations/20261230_squad_member_troops.sql`
- **도메인·테스트**: `src/domain/services/squad-member-troops-policy.ts`, `src/domain/__tests__/squad-member-troops-policy.test.ts`
- **서버 계층**: `game-models.ts`, `repositories.ts`, `mappers-types.ts`, `mappers.ts`, `command.use-cases.ts`, `supabase-player.repository.ts`, `game.actions.ts`
- **UI 모듈**: `SquadFormationModal.tsx`, `SquadSynergyPopover.tsx`, `SquadOverviewSwapModal.tsx`, `SquadGeneralPickerTray.tsx`, `SquadBarracksModal.tsx`, `GameModalLayer.tsx`, `GameViewportClient.tsx`
