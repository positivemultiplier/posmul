# MOD-16: 무장 1~5홍성 돌파 · 역사 인연 12종 판정 · 공식 선공(70차 확정선행) 실서버 DB 영속화

## 1. 목적 및 레퍼런스 출처
- **출처**: 《삼국지: 천하결전》 공식 게임가이드(`newslg-kr.biligames.com`) — 무장 돌파(1~5홍성), Lv.20 각성, 역사 인연(연분) 12종, 선공 차이 70 초과 확정 선행 규칙.
- **목표**: 기존에 도메인 엔진(`cheongyeol-bonds-and-breakthrough.ts`)에만 존재하던 1~5홍성 돌파 및 역사 인연 12종·선공 판정을 **Supabase `vertical_game.player_generals.stars` 실서버 DB** 및 무장 육성 패널(`GeneralTrainingPanel`)에 직결한다.

## 2. 핵심 규칙 (SSOT: `cheonha-general-growth-policy.ts`)
1. **1~5홍성 돌파**:
   - 단계별 비용: `1성(금1,500·전법200)` → `2성(금2,500·전법350)` → `3성(금4,000·전법500)` → `4성(금6,000·전법700)` → `5성(금8,500·전법1,000)`.
   - 보너스: 1홍성당 자유 속성 `+10` (`getGeneralStatPoints` 자동 연동), 입히는 피해 `+2%`, 받는 피해 `-2%`.
2. **역사 인연(연분) 12종 실시간 보유 판정**:
   - 도원결의·오호대장군·위나라 오자양장·강동 대도독·동오 패업·난세의 미인·위나라 모사단·비장 군웅·촉한 지략·서량 철기·적벽 동맹·한실 충신.
   - 보유 무장 목록과 대조해 발동 가능(`isUnlocked`) / 미보유 구성원을 즉시 표시.
3. **공식 선공 70차 확정 선행**:
   - 무장 최종 선공(기본+장비+배점) 기준 동급(100) 대비 선행 확률 및 `+70 초과 시 100% 확정 선행` 지표 표시.

## 3. 실서버 데이터 흐름
- **액션**: `apps/game-slg/src/app/actions/cheonha-mod16.actions.ts` (`breakthroughGeneralAction`)
- **DB 영속화**: `vertical_game.player_generals.stars` + `vertical_game.players.(gold, tactic_points)` 갱신 후 최신 `WorldSnapshotDto` 반환.
- **UI**: `GeneralBreakthroughAndBondsSection.tsx` → `GeneralTrainingPanel.tsx` 직결.
