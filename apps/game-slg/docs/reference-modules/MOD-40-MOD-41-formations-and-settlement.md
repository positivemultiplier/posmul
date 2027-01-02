# MOD-40 & MOD-41: 공식 가이드 시즌별 부대 조합 도감 & 시즌 결산·장비 계승 저장

> 기준 출처: `https://newslg-kr.biligames.com/gameguide/h5/` 브라우저 전수 감사 (2027-01-02)  
> 영속화 경로: `vertical_game.players.buildings_json.season_settlement`

## 1. MOD-40: 시즌별 공식 부대 조합 도감 (`S1 · S2 · W1 · W2 · W3`)
- `src/domain/services/cheonha-official-formations-catalog.ts`: 공식 가이드 기반 5개 시즌 15종 추천 조합, 무장명·태그·전법 검색, 보유 무장 매칭률(`보유 N/3`) 및 우선 정렬
- `src/presentation/components/OfficialFormationCodexPanel.tsx`: `ArenaAndStrategistModal` 내 AI 군사 탭 직결, 원클릭 덱 적용 지원

## 2. MOD-41: 시즌 결산 · 개인 시즌 점수 · 계승 장비 저장 (최대 2점)
- `src/domain/services/cheonha-season-settlement-policy.ts`: 무훈·영토·공성·동맹 기여 기반 개인 시즌 점수 산출 및 `패업 정원 / 축록 정원 / 개척 정원` 판정, 계승 장비 2점 저장/해제, 3단계 마일스톤 보상 멱등 수령
- `src/app/actions/cheonha-mod41.actions.ts`: `toggleSeasonHeirloomAction`, `claimSeasonSettlementMilestoneAction` (서버 권위 점수 산출 + 황금/전법점 실지급 + DB 영속화)
- `src/presentation/components/SeasonSettlementAndHeirloomPanel.tsx`: `ArenaAndStrategistModal` 마운트

## 3. 검증
- `src/domain/services/__tests__/cheonha-mod40-mod41-policy.test.ts` 단위 테스트
- `npx tsc --noEmit`, `npx eslint`, `npx jest --runInBand` 전체 통과
