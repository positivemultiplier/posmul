# MOD-10: 도적 토벌(6회 누적 충전) & 6대 직업 전장 스킬 실서버 DB 영속화

- **영역**: `[토벌/직업/실서버]`
- **레퍼런스 출처**: 《삼국지: 천하결전》 공식 가이드 — 도적 토벌 6회 누적(`2033564878792208386`), 6대 직업(진군·병참·기좌·천공·신행·청낭) 전장 스킬
- **상태**: 구현 중 (`deploy-20270102-007`)

## 1. 핵심 규약 (재구현 SSOT)
1. **도적 토벌 6회 누적 충전 (Zero-Burnout)**
   - 매일 `+2회` 자동 충전되며 최대 **`6회`**까지 누적 보관 가능 (`BANDIT_MAX_ACCUMULATED_CHARGES = 6`).
   - 난이도 5단계(Lv.1 황건 잔당 ~ Lv.5 흑산적 정예), 출진 체력 `15` 소모.
   - 토벌 성공 시 실서버 DB에 자원(식량·목재·철광·석재) · 동전 · 전공 · 참전 무장 경험치 즉시 영속 지급 (`buildings_json.bandit_subjugation`).
2. **6대 직업 전장 스킬 실서버 DB 영속화**
   - 기존 클라이언트 목 상태(`setFieldSkillCooldowns` / `setLoopResourceDelta`) 전면 제거.
   - `castProfessionFieldSkillAction`이 실서버 DB 자원(`players.food/wood/iron/stone`), 쿨타임(`buildings_json.profession_state.cooldowns`), 병력 보너스(`squads.troops_count`), 야전 구조물(`buildings_json.profession_state.structures`)을 원자적으로 갱신 후 최신 `WorldSnapshotDto` 반환.

## 2. 연결 파일 맵 (재구축 체크리스트)
- **SSOT**: `src/domain/services/cheonha-bandit-and-profession-policy.ts`, `src/domain/services/profession-field-skills.ts`
- **실서버 DB 모델/매퍼**: `src/domain/entities/game-models.ts` (`PlayerBanditSubjugationState`, `PlayerProfessionServerState`), `src/infrastructure/repositories/mappers.ts`
- **실서버 액션**: `src/app/actions/cheonha-mod10.actions.ts` (`executeBanditSubjugationAction`, `castProfessionFieldSkillAction`)
- **UI**: `BanditSubjugationPanel.tsx` (`ExpeditionModal.tsx` 연동), `GameModalLayer.tsx`, `GameViewportClient.tsx`
- **테스트**: `src/domain/__tests__/cheonha-bandit-and-profession-policy.test.ts`
