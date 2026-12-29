# PosMul SLG 레퍼런스 모듈 인덱스 (`docs/reference-modules/INDEX.md`)

> 게임 플레이 스샷·영상을 `posmul-slg-module-analyzer` 4단계 루프(① 팩트 분해+코드 실측 → ② 3인 미니 검증 회의 → ③ 대표님 확인 게이트 → ④ 문서 확정 후 별도 구현)로 정리한 단일 설계도(SSOT) 목록입니다.
> 새 대화에서 `"MOD-XX 구현해"` 또는 `"이 스샷/영상 모듈로 분석해"`라고 요청하면 이 인덱스를 기준으로 작업합니다.

| ID | 모듈명 | 레퍼런스 출처 | 상태 | 연결 주요 파일 |
| :--- | :--- | :--- | :--- | :--- |
| **MOD-01** | [하단 가로 부대 선택 & 예비군 충원 출정 도크](./MOD-01-dispatch-squad-dock.md) | 《삼국지: 천하결전》 토지 클릭→부대 선택→빠른 보충→출정 영상 (15초) | 구현 완료 (`5103cf1d`) | `DispatchSquadDock.tsx`, `smart-refill-plan.ts`, `GameViewportClient.tsx`, `EmptyTileQuickOverlay.tsx`, `command.use-cases.ts` |
| **MOD-02** | [전체화면 부대 편성실 (개별 병력·5×3 스왑·팝업 진형·하단 트레이)](./MOD-02-squad-editor-overhaul.md) | 《삼국지: 천하결전》 부대 편집 모드 영상 (78초) | 구현 중 (`deploy-408`) | `squad-member-troops-policy.ts`, `SquadBarracksModal.tsx`, `SquadFormationModal.tsx`, `SquadOverviewSwapModal.tsx`, `SquadGeneralPickerTray.tsx`, `SquadSynergyPopover.tsx` |

## 운영 규칙
1. **1 기능 흐름 = 1 모듈 문서** (`MOD-XX-<kebab-slug>.md`, 50~80줄 이내 핵심 유지).
2. **분석·회의·문서화**와 **코딩·배포**는 반드시 턴을 분리하고, 대표님 확인(OK) 전에는 코딩하지 않는다.
3. 구현 완료 및 `STATUS: SUCCESS` 배포 확인 후 이 인덱스의 `상태` 컬럼을 `구현 완료 (배포 커밋 해시)`로 갱신한다.
