# MOD-39: 시즌 신규 메타 전법 7종 카탈로그 등재(`35 → 42종`) · 6대 특수 훅 실전 장착 & UI 배지

> 기준 출처: `CHEONHA_BENCHMARK_DEV_SPEC.md` Section 4 (신규 전법 7종 & 6대 전투 훅)  
> 연동 대상: `tactics-catalog.ts` · `cheonha-season-tactic-hooks.ts` · `TacticsCodexModal.tsx` · `GeneralTacticSlotsCard.tsx`

## 1. 구현 범위
- **전법 카탈로그 확장 (`src/domain/services/tactics-catalog.ts`, `35 → 42종`)**:
  - `검소한 소복` · `사생결의` (누적피해 트리거 훅)
  - `자오의 묘책` (출혈결산 훅)
  - `권력의 상징` · `남방의 칼날` (속성탈취 훅)
  - `용맹한 약진` · `맹호의 걸음` (연타·피신추격 훅)
  - 기존 `심연의 잠룡`(후반폭딜) · `선봉의 사수`(전열수호) · `천군돌파`(연타추격)와 합쳐 **6대 시즌 전투 훅 전체가 실서버 무장 장착(`equipGeneralTacticsAction`) 및 전법 도감에서 100% 접근·발동 가능**
- **UI 시즌 훅 배지 직결**:
  - `getSeasonHookBadgesForTacticName` 신설 (`cheonha-season-tactic-hooks.ts`)
  - `TacticsCodexModal.tsx` 상세 패널 및 `GeneralTacticSlotsCard.tsx` 슬롯 1/2에 `⚡ 시즌 훅: ...` 배지 자동 표기

## 2. 검증
- `cheonha-season-tactic-hooks.test.ts` · `slg-sprint10-studio-gdd.test.ts` 검증
- `npx tsc --noEmit`, `npx eslint`, `npx jest --runInBand` 전체 통과
