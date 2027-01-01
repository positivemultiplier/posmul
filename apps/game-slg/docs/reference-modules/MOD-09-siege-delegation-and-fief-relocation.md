# MOD-09: 예약 공성·부대/징병 위탁 & 동맹 성지 6칸 천도·봉읍·녹와 기부 & 외성 개발 상한

- **영역**: `[공성/천도/토지/실서버]`
- **레퍼런스 출처**: 《삼국지: 천하결전》 공식 가이드 — 예약 공성(`2033896493082238977`), 연맹 성지 천도(`2056300064986685442`), 외성 토지 개발(`2034282331418943489`)
- **상태**: 구현 진행 중 (`deploy-20270102-006`)

## 1. 핵심 규약 (재구현 SSOT)
1. **예약 공성(60분 전 자동 출진) & 부대/징병 위탁**
   - 공성 개시 `60분` 전까지 예약 등록 시 자동 출진 시각(`rallyAt - 60m`) 산출 및 카운트다운 종료 시 자동 공성 대상 등록.
   - `garrisonDelegated`(부대 위탁: 공성 대영 주둔·공성 자동 참전) 및 `recruitDelegated`(징병 위탁: 손실 병력 예비군 자동 보충) 옵션을 `players.buildings_json.siege_delegation`에 DB 영속화.
2. **동맹 성지 6칸 내 천도(30분 건설) · 봉읍(封邑) 해금 · 녹와(綠瓦) 기부**
   - 소속 동맹이 점령한 성지 중심 좌표에서 체비쇼프 거리 `≤ 6`칸 이내 좌표로 천도 가능(`30분` 건설, 배속 반영).
   - 천도 완료 시 `봉읍(封邑)` 해금(`players.home_q/home_r` 갱신 + `buildings_json.fief_relocation` DB 영속화).
   - 봉읍 해금 상태에서 일 최대 `5회` **녹와(綠瓦) 기부** 가능: 동전 `500` 소모 → 개인 전공 `+120` + 동맹 기여도 `+200` 즉시 반영.
3. **외성 토지 개발 보유 상한 (기본 15칸 · 병참 23칸) & 5분 자동 개발**
   - 대상: 보유 외성 `Lv.2~5` 자원지 (`Lv.2~3 → Lv.7 수비군`, `Lv.4~5 → Lv.8 수비군`), `5분` 자동 개발 타이머.
   - 개발 토지 상한: 기본 `15칸`, 병참(LOGISTICS) 직업 선택 시 `+8칸` = `23칸`.

## 2. 연결 파일 맵 (재구축 체크리스트)
- **SSOT**: `src/domain/services/cheonha-siege-and-fief-policy.ts`
- **실서버 DB 모델/매퍼**: `src/domain/entities/game-models.ts` (`PlayerSiegeDelegationState`, `PlayerFiefRelocationState`), `src/infrastructure/repositories/mappers.ts`
- **실서버 액션**: `src/app/actions/cheonha-mod09.actions.ts` (`saveSiegeDelegationAction`, `cancelSiegeDelegationAction`, `relocateToAllianceCityFiefAction`, `donateFiefGreenTileAction`)
- **UI**: `SiegeDelegationPanel.tsx` (`DonationSiegeModal.tsx` 연동), `AllianceFiefRelocationSection.tsx` (`CastleRelocationModal.tsx` 연동), `GameViewportClient.tsx`, `GameModalLayer.tsx`
- **테스트**: `src/domain/__tests__/cheonha-siege-and-fief-policy.test.ts`
