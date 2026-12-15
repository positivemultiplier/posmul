# PosMul Game-SLG 마스터 DB 텍스트 Export & 정본(SSOT) 안내

> **기준일**: 2026-12-15 (시즌 정본 72시간 3일천하 확정 반영)  
> **원본 출처**: [`../POSMUL_SLG_MASTER_DB.xlsx`](../POSMUL_SLG_MASTER_DB.xlsx) (11개 시트 전량 무손실 Export)

## 1. 정본(SSOT) 및 파생 산출물 정책

GitHub 기반 **Muse(기획) ↔ Antigravity(구현)** 협업에서 바이너리(`.xlsx`) 파일은 PR Diff와 자동 검증이 불가능하므로, 아래 계층으로 정본을 확정합니다.

| 구분 | 경로 | 역할 | 편집 권한 / 방법 |
| :--- | :--- | :--- | :--- |
| **정본 (SSOT)** | `apps/game-slg/docs/master-db/POSMUL_SLG_MASTER_DB.json` | 모든 기획 수치·카탈로그의 단일 진실 원천 | Muse가 `docs/muse-*` 브랜치 PR에서 직접 수정 제안 |
| **파생 텍스트 (표 리뷰용)** | `apps/game-slg/docs/master-db/*.csv` (11개 파일) | 시트별 행 단위 Git Diff 및 빠른 열람 | JSON 변경 시 함께 갱신 (UTF-8, LF) |
| **파생 엑셀 (열람·보고용)** | `apps/game-slg/docs/POSMUL_SLG_MASTER_DB.xlsx` | 사람이 Excel에서 확인·공유하기 위한 뷰어 파일 | 정본(JSON) 변경이 `develop`에 머지된 뒤 동기화 |

> **충돌 시 판정 기준**: `.xlsx`와 `master-db/POSMUL_SLG_MASTER_DB.json`의 값이 다를 경우, **항상 `POSMUL_SLG_MASTER_DB.json`을 정본으로 간주**합니다.

## 2. 포함된 시트 목록 (11개)

| 번호 | CSV 파일명 | 컬럼 수 | 행 수 |
| :--- | :--- | :---: | :---: |
| 01 | `01_연대기_3일천하_로드맵.csv` | 10 | 11 |
| 02 | `02_무장_고유및키전법DB.csv` | 12 | 18 |
| 03 | `03_공용_콤보카운터_전법DB.csv` | 9 | 29 |
| 04 | `04_상태효과_키워드12종.csv` | 5 | 12 |
| 05 | `05_진형_진영_인연DB.csv` | 4 | 11 |
| 06 | `06_병종_상성_전투공식.csv` | 4 | 8 |
| 07 | `07_장비_보물_특기DB.csv` | 7 | 9 |
| 08 | `08_카드팩_확률_천장표.csv` | 7 | 8 |
| 09 | `09_추천_티어덱_조합표.csv` | 7 | 7 |
| 10 | `10_AI군단_가변배속_스케일표.csv` | 6 | 8 |
| 11 | `11_시네마틱_에셋_기부성채DB.csv` | 7 | 10 |
