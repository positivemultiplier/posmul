# 03. 경제 헌법 · 이중 화폐 · MoneyWave 설계

> **버전**: `v2026.12` | **담당 참모**: `Economy` · `Consume`  
> **핵심 원칙**: 적자 불가능한 폐쇄 루프(Closed-Loop Solvency) + 비사행성 이중 화폐

---

## 1. 이중 화폐 절대 헌법 (`PMP` vs `PMC`)

PosMul 경제의 모든 규칙은 아래 5대 불변 헌법(Never Break)을 따릅니다.

| 구분 | `PMP` (PosMul Point — 참여 티켓) | `PMC` (PosMul Coin — 공익 예산 지정권) |
| :--- | :--- | :--- |
| **법적·경제적 성격** | 무료 획득 참여 포인트 (**현금성 0원**, 환불·출금 불가) | **법인 공익 예산의 집행 지정권** (**현금화·개인 세액공제 불가**) |
| **획득 경로 (입구)** | ① `Forum` 활동·퀴즈·추천 (일일 상한 `1,000 PMP`)<br>② `Consume` Major 광고 참여<br>③ `Vertical(Housing-Pro)` 스캔·복습 (일일 상한 `300 PMP`) | **오직 `Prediction` 예측 적중 보상으로만 유일하게 생성** (`WELCOME_BONUS_PMC = 0`, 타 경로 전면 차단) |
| **소모 / 소멸 (출구)** | `Prediction` 참여 시 차감 → **실패 시 영구 소멸(PMP_BURN)** | `Donation` 기부 집행 시 실차감 (`pmc_balance` 원자적 차감) |
| **총량 통제** | 채널별 KST 자정 기준 **일일 상한(Hard Cap)** DB RPC 통제 | **MoneyWave 지정 재원 풀 한도** 안에서만 발행 (적자 발행 금지) |

### 5대 절대 금지선
1. 가입 보너스, 출석, 포럼, 광고, 버티컬, 소상공인(Phase 3 잠금) 등에서 **`PMC` 직접 지급 전면 금지**.
2. `PMP`·`PMC` 모두 현금 출금, 현금 환급, 개인 세액공제(기부금 영수증) 연계 **영구 금지**.
3. `EBIT`/`EBITDA` 기준 상금 풀 계산 금지 → 비용과 세금을 감안한 **가용 순재원 한도 내 발행** 원칙.
4. JS 레벨 `SELECT → UPDATE` 비원자 잔액 수정 금지 → 반드시 **단일 원자적 PostgreSQL RPC + `economy.pmp_pmc_transactions` 원장 동시 기록**.
5. 금전 `SECURITY DEFINER` RPC는 `service_role` 전용으로 엄격 제한 (`anon`/`authenticated` 호출 차단 완료).

---

## 2. MoneyWave 재원 모델 (초기 Cold-Start → 성장기 EAT 2단계)

초기 스타트업은 개발비·운영비로 인해 법인 회계상 세후 순이익(`EAT`)이 적자일 수 있다는 레드팀 지적(RT-04)을 반영하여, **실제 현금 흐름에 부합하는 2단계 재원 규칙**을 명문화합니다.

| 단계 | 시기 | MoneyWave `PMC` 발행 재원 정의 | 적자 방지 가드 |
| :---: | :--- | :--- | :--- |
| **Stage 1 (초기 마중물)** | 2026~2027 (BEP 이전) | **지정 공익 에스크로 풀(Designated Pool)**:<br>① **모두의창업 상금** 중 사전 배정 마중물<br>② **플랫폼 다각화 사업 수익**(광고 트랙 A/B, `Housing-Pro` 교재·구독 마진, 기업 캠페인 계약금)의 **채널별 공헌이익(Contribution Margin) 정률 적립분** | 사전 에스크로에 실제 입금된 잔액 한도 내에서만 일일/시간별 `MoneyWave` 풀 개방 (가상 발행 0원) |
| **Stage 2 (자생 성장기)** | BEP 돌파 이후 | **법인 세후 순이익(`EAT`) 정률 연동**:<br>$\text{EAT} = (\text{EBIT} - \text{Interest}) \times (1 - \text{TaxRate})$ | 연간/분기 `EAT` 확정치(`money_wave_daily_snapshots`) 한도 내 자동 배분 + `MoneyWave2`(휴면 `PMC` 재순환) + `MoneyWave3`(기업 ESG 전용 풀) |

> **가치 기준(`1 PMC` 페깅)**: `K-물품` 실물 구매 원가 기준으로 `1 PMC = 1원` 상당의 공익 집행 지정 가치를 목표로 하며, 실제 집행 시점의 에스크로 현금 잔고와 1:1 대사합니다 (`[NEXT]` 유닛 이코노믹스 대시보드 자동화 예정).

---

## 3. 예측 정산 수식 현황 (`[LIVE]` vs `[NEXT]`)

### 3.1 현재 라이브 정산 수식 (`[LIVE]`)
- **파일**: `supabase/migrations/20261113_fix_prediction_settlement_v3_moneywave_pure.sql` (`calculate_reward_amount`)
- **무경쟁 가드**: 참여자 수 $\ge 2$명 **AND** 승리 풀 $> 0$ **AND** 패자 풀 $> 0$ 일 때만 발행.
- **배분 수식**:
  $$\text{Reward}_i = \text{ROUND}\!\left(\frac{\text{Bet}_i}{\text{WinningPool}} \times \min\!\left(20{,}000,\; \sum \text{Pool}_h\right),\; 2\right)$$
- **알려진 취약점 (레드팀 RT-01 · RT-02)**:
  - 참여자 2명만 채우면 단돈 `20 PMP`로 누적 풀 전액을 탈취하는 **2인 빈집털이** 가능성 존재.
  - 단순 O/X 베팅 지분 비례 구조라 **메타인지 정확도(Brier Score)**와 **조기 예측 기여**가 아직 정산에 미반영.

### 3.2 차기 정산 고도화 설계 (`[NEXT]` — 상세 설계는 `07_RED_TEAM_AND_RISKS.md` 보관)
1. **유동성 연동 상한(Liquidity-Scaled Cap)**:
   - 실제 방출 풀을 $\min(\text{MoneyWavePool},\; \alpha \times \text{유효총참여PMP},\; \text{참여자수 개방률})$로 제한하고, 미방출 잔여 풀은 다음 회차·인기 마켓으로 롤오버.
2. **확률 입력 + Brier Score × 조기 예측 가중치**:
   - 유저가 발생 확률 $p \in [0.01, 0.99]$를 입력 → 정확도 점수 $S = 1 - (p - y)^2$ 및 마감 잔여시간 가중치 기반으로 `MoneyWave` 배분 + 개인 **과신/과소 보정 리포트(Calibration Report)** 제공.

---

## 4. 광고 2트랙 수익 구조 (`Consume`)

- **트랙 A (일반 네트워크 광고 — `[LIVE]`)**: 광장·뉴스룸·예측 커뮤니티 트래픽 기반 `CPC/CPV/CPA` 현금 연료 공급. (기업별 임팩트 리포트 미발급)
- **트랙 B (기업 직접 의뢰 캠페인 — `[NEXT]`)**: 기업이 마케팅/ESG 예산으로 캠페인을 의뢰하면, 시민 고관여 브리핑·예측 참여 + K-물품 복지시설 직배송 + **KCGS(S)/GRI 413 정량 임팩트 리포트**를 패키지로 납품.
- *(참고: 구 `why_PMP_Rf_2027.md`의 CAPM 무위험자산($R_f$) 학술 비유는 내부 연구 참고용으로 아카이브하고, 대외 백서에서는 **Zero-Cash-Loss Calibration**과 **Earned Tied-Aid Allocation** 2대 메커니즘으로 명확히 설명합니다.)*
