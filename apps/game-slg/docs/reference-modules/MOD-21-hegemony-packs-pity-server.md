# MOD-21: S1 패업 한정 카드팩 6종 · 20회 5★ 천장 · 일일 무료/반값/단차/5연차 실서버 DB 영속화

## 1. 레퍼런스 근거
- **출처**: 《삼국지: 천하결전》 공식 가이드 — S1 패업 단계별 한정 카드팩 6종(`황건의 난`~`천하패업`), 20회 5★ 천장, 일일 무료(0금) → 반값(195금) → 단차(390금) / 5연차(1,950금), W2 시즌 감부 제외(밴) 장수 1명 + 전법 1개.
- **기존 문제**: `HegemonyGachaPacksPanel.tsx`가 클라이언트 `useState(pityCounter=14, rollSeq=1)` 목업으로만 동작해 황금 차감·일일 무료/반값 추적·천장 스택이 새로고침 시 초기화됨.

## 2. 실서버 DB 영속화 구조
- **저장 경로**: `vertical_game.players.buildings_json.hegemony_packs`
  - `pityCounter` (0~19), `rollSeq`, `dayKey` (KST `YYYY-MM-DD`), `dailyFreeUsed`, `dailyHalfUsed`, `totalRolls`, `totalFiveStars`, `recentFiveStars` (최근 12건)
- **실자원 연동**:
  - 황금(`vertical_game.players.gold`): 일일 무료 `0금` → 일일 반값 `195금` → 단차 `390금` / 5연차 `1,950금` 실시간 차감.
  - 전법점(`vertical_game.players.tactic_points`): 5★ `+120`, 4★ `+35`, 3★ `+12` 전법점 즉시 실지급.
  - KST 자정(`getKstDayKey`) 경과 시 `dailyFreeUsed`·`dailyHalfUsed` 자동 초기화, 천장 스택(`pityCounter`) 및 누적 기록은 영속 보존.

## 3. 연결 파일
- 도메인 정책: `src/domain/services/cheonha-hegemony-packs-policy.ts`
- 단위 테스트: `src/domain/services/__tests__/cheonha-hegemony-packs-policy.test.ts`
- 서버 액션: `src/app/actions/cheonha-mod21.actions.ts` (`rollHegemonyPackAction`)
- 엔티티/매퍼: `src/domain/entities/game-models.ts` (`PlayerEntity.hegemonyPacks`), `src/infrastructure/repositories/mappers.ts`
- 프레젠테이션: `src/presentation/components/HegemonyGachaPacksPanel.tsx`, `src/presentation/components/RecruitTavernModal.tsx`
