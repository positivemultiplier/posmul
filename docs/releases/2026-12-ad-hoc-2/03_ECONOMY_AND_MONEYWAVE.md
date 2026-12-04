# 03. 경제 헌법 · 이중 화폐 · MoneyWave 설계

> **버전**: `v2026-12-ad-hoc-2` | **담당 참모**: `Economy` · `Consume`  
> **핵심 원칙**: 적자 불가능한 폐쇄 루프(Closed-Loop Solvency) + 비사행성 이중 화폐

---

## 1. 이중 화폐 절대 헌법 (`PMP` vs `PMC`)

PosMul 경제의 모든 규칙은 아래 5대 불변 헌법(Never Break)을 따릅니다.

| 구분 | `PMP` (PosMul Point — 참여 티켓) | `PMC` (PosMul Coin — 공익 예산 지정권) |
| :--- | :--- | :--- |
| **법적·경제적 성격** | 무료 획득 참여 포인트 (**현금성 0원**, 환불·출금 불가) | **법인 공익 예산의 집행 지정권** (**현금화·개인 세액공제 불가**) |
| **획득 경로 (입구)** | ① `Forum` 활동·퀴즈·추천 (일일 상한 `1,000 PMP`)<br>② `Consume` Major 광고 참여<br>③ `Vertical(Housing-Pro)` 스캔·복습 (일일 상한 `300 PMP`)<br>④ `카테고리별 승강제 리그` (`[NEXT]` 라운드·시즌 `PMP` 보상, 공식 AI 스파링 봇 보상 `0원`)<br>⑤ *(Phase 2 `[VISION]`)* 분신 몰트봇 리그 `PMB → PMP` (일일 `100~150 PMP` Hard Cap · 1인 1봇 · 주인 7일 활성 잠금) | **오직 `Prediction` 예측 적중 보상으로만 유일하게 생성** (`WELCOME_BONUS_PMC = 0`, 타 경로 전면 차단) |
| **소모 / 소멸 (출구)** | `Prediction` 참여 시 차감 → **실패 시 영구 소멸(PMP_BURN)** | `Donation` 기부 집행 시 실차감 (`pmc_balance` 원자적 차감) |
| **총량 통제** | 채널별 KST 자정 기준 **일일 상한(Hard Cap)** DB RPC 통제 | **MoneyWave 지정 재원 풀 한도** 안에서만 발행 (적자 발행 금지) |

### 5대 절대 금지선
1. 가입 보너스, 출석, 포럼, 광고, 버티컬, **시즌 승강제 리그·몰트봇 리그**, 소상공인(Phase 3 잠금) 등에서 **`PMC` 직접 지급 전면 금지**.
2. `PMP`·`PMC` 모두 현금 출금, 현금 환급, 개인 세액공제(기부금 영수증) 연계 **영구 금지**.
3. `EBIT`/`EBITDA` 기준 상금 풀 계산 금지 → 비용과 세금을 감안한 **가용 순재원 한도 내 발행** 원칙.
4. JS 레벨 `SELECT → UPDATE` 비원자 잔액 수정 금지 → 반드시 **단일 원자적 PostgreSQL RPC + `economy.pmp_pmc_transactions` 원장 동시 기록**.
5. 금전 `SECURITY DEFINER` RPC는 `service_role` 전용으로 엄격 제한 (`anon`/`authenticated` 호출 차단 완료).

---

## 2. MoneyWave 재원 모델 (초기 Cold-Start → 성장기 EAT 2단계)

초기 스타트업은 개발비·운영비로 인해 법인 회계상 세후 순이익(`EAT`)이 적자일 수 있다는 레드팀 지적(RT-04)을 반영하여, **실제 현금 흐름에 부합하는 2단계 재원 규칙**을 명문화합니다.

| 단계 | 시기 | MoneyWave `PMC` 발행 재원 정의 | 적자 방지 가드 |
| :---: | :--- | :--- | :--- |
| **Stage 1 (초기 마중물)** | 2026~2027 (BEP 이전) | **지정 공익 에스크로 풀(Designated Pool)**:<br>① **모두의창업 상금** 중 사전 배정 마중물<br>② **고단가 B2B 주력 수익원** — `TimeConsume` 스폰서 예측 · 예측형 설문 3-in-1 라이트 파일럿(200~300만 원) · `Housing-Pro` 교재/구독 및 Opt-in 업계 벤치마크 리서치 · (2027 하반기) 지자체 주민참여예산 숙의 리서치의 **채널별 공헌이익(Contribution Margin) 정률 적립분** | 사전 에스크로에 실제 입금된 잔액 한도 내에서만 일일/시간별 `MoneyWave` 풀 개방 (가상 발행 0원) |
| **Stage 2 (자생 성장기)** | BEP 돌파 이후 | **법인 세후 순이익(`EAT`) 정률 연동**:<br>$\text{EAT} = (\text{EBIT} - \text{Interest}) \times (1 - \text{TaxRate})$ | 연간/분기 `EAT` 확정치(`money_wave_daily_snapshots`) 한도 내 자동 배분 + `MoneyWave2`(휴면 `PMC` 재순환) + `MoneyWave3`(기업 ESG 전용 풀) |

> **발행 담보 원칙 (`1 PMC = 1원` 고정 페깅 철회 — ADR-008)**: 부가세·배송비·물가 변동에 따른 회계 괴리와 유사 화폐(재산상 이익) 오해를 원천 차단하기 위해 `1 PMC = 1원` 고정 환산 약속을 두지 않습니다. 대신 발행 시점에 **"이번 회차 확정된 실제 기부 물품 구매 예산(순구매가 기준)"에 100% 현금 담보로 대응하는 공익 물품 배분 티켓(Allocation Point)**으로만 `MoneyWave PMC`를 발행합니다.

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

## 4. 수익 엔진 포트폴리오 재정의 (`Consume` & 의사결정 데이터 사업화)

단가 현실성(일반 보상형 광고 1회 수익 15~45원 vs B2B 타겟 설문 1건 500~50,000원)을 반영해 수익 엔진의 우선순위를 재정렬합니다 (ADR-008).

1. **주력 현금 엔진 ① — 트랙 B 스폰서 예측(`TimeConsume`) & 예측형 설문 3-in-1 (`[NEXT]`)**:
   - **200~300만 원 라이트 파일럿 패키지**: `[기업 신제품/이슈 균형 브리핑 + 300~500명 스폰서 예측·예측형 설문(흥행 예측 + 숙의 전/후 의견 변화 리포트) + 수익 일부로 K-물품 복지시설 직배송 + GRI 413 증빙]`.
   - 기업 ESG팀뿐 아니라 결재가 빠른 **마케팅팀·신사업팀·브랜드팀** 예산으로 즉시 집행 가능.
   - *(헌법 준수)* 설문·스폰서 예측 참여 유저에게는 오직 **`PMP`만 지급**하고, 기업 의뢰비 공헌이익 정률분만 `MoneyWave` 에스크로에 적립.
2. **주력 현금 엔진 ② — `Housing-Pro` 버티컬 & Opt-in 업계 벤치마크 리서치 (`[LIVE]` + `[NEXT]`)**:
   - 수험 교재·구독 수익 + 현직 관리소장/수험생 자발적 Opt-in 실태조사(보상: `PMP` + 익명 업계 벤치마크 리포트 열람권)로 프롭테크·시설관리·자재 기업 B2B 리서치 수주.
3. **확장 현금 엔진 ③ — B2G 지자체 숙의 리서치 & 의사결정 데이터 상품 (`[NEXT]` ~ `[VISION]`)**:
   - 광주 5개구 실험실(`/forum/news`, `/forum/budget`)과 연계한 지자체 주민참여예산·정책 인지도 숙의 조사.
   - 중장기: 상위 보정 예측가(Superforecaster) 컨센서스 리포트, 익명 집계 추론 벤치마크 데이터.
4. **보조 엔진 — 트랙 A 일반 네트워크 광고 (`[LIVE]`)**:
   - `MoneyWave` 주력 재원이 아니라, 예측 실패로 `PMP`가 소진된 유저가 무료로 참여권을 보충하는 **`PMP 무료 자판기(Faucet)`** 역할로 운영.
- *(참고: 구 `why_PMP_Rf_2027.md`의 CAPM 무위험자산($R_f$) 학술 비유는 내부 연구 참고용으로 아카이브하고, 대외 백서에서는 **Zero-Cash-Loss Calibration**과 **Earned Tied-Aid Allocation** 2대 메커니즘으로 명확히 설명합니다.)*
