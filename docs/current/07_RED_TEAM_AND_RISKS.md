# 07. 레드팀 방어 · 리스크 · 차기 고도화 장부 (Living Red-Team Ledger)

> **버전**: `v2026.12` | **담당**: 레드팀 방어 전담 · 이사회 비서실장  
> **목적**: 외부 레드팀·심사위원·내부 감사에서 적발된 치명적 리스크와 고도화 아이디어를 **잊지 않고 상태별로 영구 추적**합니다.  
> *(특히 지금 당장 코드 수정하지 않고 보류해 둔 **빈집털이 방지** 및 **Brier Score 도입**의 상세 수식과 실행안을 여기에 보관합니다.)*

---

## 상태 코드 정의
- **`RESOLVED`**: 코드 및 문서에 시정 반영 완료
- **`IN_DESIGN`**: 방향 확정, 다음 스프린트 착수 대기 (`[NEXT]`)
- **`BACKLOG (REMEMBER)`**: 대표님 인지 완료 — 현재는 기억·보관해 두고 본 격화 시점에 꺼내 적용
- **`ACCEPTED`**: 의도적으로 현재 구조 유지(트레이드오프 수용)

---

## 1. 레드팀 2026-12 라운드 전수 추적 보드

| ID | 영역 | 리스크 / 지적 요약 | 심각도 | 현재 상태 | 목표 시점 / 비고 |
| :---: | :--- | :--- | :---: | :---: | :--- |
| **RT-01** | 경제 수식 | **2인 빈집털이 취약점**: `참여자 >= 2 AND 패자풀 > 0`만 통과하면 20 PMP로 5,000+ PMC 풀 전액 탈취 가능 | 🔴 치명 | **`BACKLOG (REMEMBER)`** | 오픈 베타·실재원 MoneyWave 가동 전 반드시 SQL 패치 |
| **RT-02** | 예측 핵심 | **메타인지 성적표 UI & 정산 연동**: 백엔드 Brier·Calibration·Telemetry 엔진 + 마이페이지(`/dashboard`) `MetacognitionReportCard` UI 연동 완료 (`[LIVE]`). 정산 SQL 반영은 백로그 유지 | 🟠 높음 | **`RESOLVED` (성적표 UI) / `BACKLOG` (정산 수식)** | `/dashboard` 4블록 메타인지 성적표 실코드 연동 완료 (`2026-12-03`) |
| **RT-03** | 법무 · 제품 | **챌린지(`/challenge`) 사행성 워딩 & 3% 호스트 수수료**: "판돈·뺏어오기·3% 수수료"가 방미심위 차단 요건과 유사 | 🔴 치명 | **`RESOLVED` (앱 코드·수수료 0%)** | `/challenge` 전역 UI·OG·Action 정화 및 호스트 수수료 0% 적용 완료 (DB RPC 내부 3% 잔존 여부 추후 마이그레이션 점검) |
| **RT-04** | 경제 · 회계 | **초기 EAT Cold-Start 모순**: 초기 1~2년 적자 스타트업의 법인 `EAT`는 음수 → MoneyWave 재원 논리 취약 | 🟡 중간 | **`RESOLVED (문서)`** | `03_ECONOMY`에 Stage 1(상금·공헌이익 지정 에스크로) → Stage 2(EAT) 2단계 명문화 완료 |
| **RT-05** | 법무 · 세무 | **`/other/gift-aid` 개인 세액공제 자폭 콤보**: 세금 환급 = 재산상 이익 인정 + 법인세법 위반 | 🔴 치명 | **`RESOLVED`** | `v2026.12`에서 코드·링크·문구 100% 삭제 완료 (ADR-001) |
| **RT-06** | B2B 세일즈 | **IFRS S1 Social 오표기**: KSSB 제1호는 재무적 중요성 공시라 기업 ESG팀 미팅 즉시 컷 위험 | 🟠 높음 | **`RESOLVED (문서)`** | IFRS S1은 `[VISION]`으로 격리, 2027 B2B는 **KCGS(S)/GRI 413 + SROI**로 리포지셔닝 (ADR-004) |
| **RT-07** | 제품 · UX | **메뉴·도메인 복잡도(8개 서비스 동시 노출) & 네비게이션 칼질 권고** | 🟡 중간 | **`ACCEPTED`** | 대표님 결정: `ThreeRowNavbar` 구조 유지(ADR-003), 단 대외 피칭·실행 초점은 **예측 게임·챌린지**로 집중 |
| **RT-08** | 법무 · 카테고리 | **스포츠·정치(선거) 카테고리 전면 노출 리스크** (2026.08 폴리마켓 차단 선례) | 🟠 높음 | **`IN_DESIGN`** | 대외 피칭·모두의창업 시연은 **경제·정책·주거·생활** 중심, 스포츠/선거는 법무 검토 후 노출 수위 조절 |
| **RT-09** | 이론 · 백서 | **`why_PMP_Rf` CAPM 무위험자산($R_f$) 비유 공격 취약** | 🟢 낮음 | **`RESOLVED (문서)`** | 아카이브 격리 완료 (ADR-006) |
| **RT-10** | 기부 신뢰 | **외부 타 기관 중복 수령('어금니 아빠 리스크')** | 🟡 중간 | **`ACCEPTED (통제)`** | 개인 사연 모금 배제, 인가된 복지시설 **실물 K-물품 직배송**으로 리스크 구조적 완화 |
| **RT-11** | 수익 단가 | **트랙 A 일반 광고 단가 한계 & `1 PMC = 1원` 페깅 리스크** (2라운드 자문) | 🔴 치명 | **`RESOLVED (설계)`** | 트랙 A는 `PMP 자판기` 격하, **스폰서 예측·예측형 설문 3-in-1(200~300만 원) + Housing-Pro**로 주력 전환 & `1 PMC = 1원` 페깅 철회 (ADR-008) |
| **RT-12** | 개인정보 · 공정위 | **개인정보보호법 제23조(정치 성향 민감정보 타겟팅) & 뒷광고 리스크** (2라운드 자문) | 🔴 치명 | **`RESOLVED (설계)`** | 정치/아고라 로그 물리 분리(JOIN 금지), 문맥·제로파티·익명 통계 한정, `[스폰서 · 기부 후원 예측]` 앞광고 배지 의무화 (ADR-007) |

---

## 2. [영구 보관 설계안] RT-01: 2인 빈집털이 방지 정산 수식 (`BACKLOG`)

> **적용 대상 파일**: `supabase/migrations/20261113_fix_prediction_settlement_v3_moneywave_pure.sql` (`public.calculate_reward_amount`)  
> **현재 문제**: 참여자 2명이 각각 10 PMP씩 반대편에 걸어 `v_participant_cnt = 2, v_losing_pool = 10 > 0`을 통과하면, 누적 풀(`v_game_mw_pool`, 예: 5,000 PMC) 전액을 20 PMP로 확정 탈취 가능.

### 향후 적용할 SQL 보강 설계안 (유동성·참여자 연동 상한)
1. **유동성 비례 상한 (Liquidity-Scaled Cap)**:
   $$\text{EffectivePool} = \min\!\Big(\text{v\_game\_mw\_pool},\;\; \alpha \times \text{v\_total\_pool},\;\; \text{v\_game\_mw\_pool} \times \text{OpenRate}(N)\Big)$$
   - 예시 파라미터: $\alpha = 2.0$ (총 투입 PMP의 2배 초과 PMC 방출 금지), $\text{OpenRate}(N) = \min\!\left(1.0,\; \frac{\ln(\max(1, N))}{\ln(20)}\right)$ (20명 참여 시 100% 개방, 2명 참여 시 약 23% 이하 + 유동성 상한 동시 적용).
2. **미방출 풀 자동 롤오버(Rollover)**:
   - `v_game_mw_pool - EffectivePool` 잔여액은 소멸시키지 않고 다음 회차/인기 마켓 MoneyWave 풀로 이월 기록.
3. **사전 검증 필수**:
   - SQL 배포 전 Python 시뮬레이션(일반 유저 800명 + 빈집털이·다계정 어뷰저 200명, 90일 시뮬레이션)으로 어뷰저 기대수익이 음수/미미함을 검증 후 반영.

---

## 3. [실코드 기반 고도화 설계안] RT-02: 메타인지 성적표 UI & Brier Score 정산 연동

> **실코드 현황 (`[LIVE]` 90% 이미 구현됨)**:
> - `collective-intelligence-engine.ts` (`Brier Score`, `Log Loss`, `Calibration Gap`, `ExperienceBiasReport`)
> - `prediction-learning-stats.service.ts` (유저별 `brierHistory`, `calibrationStatus`, `skillWeight` 집계·DB 동기화)
> - `prediction.decision_telemetry` (`viewed_briefing`, `deliberation_sec`, `stake_conviction_ratio` 수집)
> - `api/ranking/route.ts` (`초정밀 예측가`, `브라이어 우수` 배지 반영)

### 단계별 확장 설계 (억지 온보딩 없이 자연스러운 플레이 누적 기반)
1. **1단계 (`[NEXT]` — 마이페이지 메타인지 성적표 UI)**:
   - 기존 엔진 데이터를 그대로 연결해 `/dashboard`에 **4블록 성적표**(의사결정 유형 타이틀 · 메타인지 정밀도 점수 · 확신 vs 실제 적중 오차 · `viewed_briefing` 기반 브리핑 열람 시 적중률 상승 효과 · `brierHistory` 추이) 시각화.
   - 예측 참여 화면에 직관적 확신도(%) 선택 칩 연결.
2. **2단계 (`[BACKLOG]` — 정산 수식 Brier Score × 조기 예측 가중치 연동)**:
   - 실제 결과 $y \in \{0, 1\}$에 대해 개별 정확도 점수 $\text{BrierAccuracy}_i = 1 - (p_i - y)^2 \in [0, 1]$ 및 마감 잔여시간 가중치 $w_{\text{time}}$를 `EffectivePool` 분배 가중치로 점진 연동.

---

## 4. [다음 실행 대기] RT-03: 챌린지(`/challenge`) 비사행성 리디자인 체크리스트 (`IN_DESIGN`)

- [ ] [apps/posmul-web/src/app/challenge/page.tsx](file:///c:/G/posmul/apps/posmul-web/src/app/challenge/page.tsx) 내 `"판돈"`, `"뺏어오고"`, `"내기"`, `"3% 호스트 수수료"` 문구 전면 교체
- [ ] `deduct_challenge_pmp` / `finalize_challenge_settlement` RPC에서 호스트 3% 수수료 차감 로직 제거 → 호스트 개설 보상(일일 Cap 내 활동 `PMP` 또는 명예 배지)으로 전환 검토
- [ ] 챌린지 승리 결과 화면을 **'정확도 스코어 · 전적 카드 · SNS 공유용 메타인지 승부 인증서'** 중심으로 고도화

---

## 5. [다음 실행 마일스톤] Real-Money End-to-End 1회 완주 (2027 모두의창업 필승 증거)

- [ ] 테스트 시드가 아닌 **실제 외부 재원(초기 자금 또는 파일럿 스폰서 1건)**으로 실유저 50~100명 예측 참여
- [ ] 적중 유저들의 `PMC` 집행 지정권 행사 → 실제 복지시설 1곳에 국산 K-물품 직배송
- [ ] **구매 영수증 + 설치 현장 사진 + 수혜기관 감사 확인서**가 타임라인에 올라간 1호 실제 케이스(Case Study #1) 확보
