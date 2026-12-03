# 02. 프로덕트 · 도메인 명세 & UX 전략

> **버전**: `v2026.12` | **담당 참모**: `Prediction` · `Forum` · `Donation` · `Ranking` · `Growth`  
> **기준 실코드**: `apps/posmul-web/src/app/*`, `ThreeRowNavbar.tsx`

---

## 1. 최우선 집중 도메인: Prediction & Challenge (1단계 사실 판단 훈련)

> **통화 규칙**: 오직 `PMP`만 투입(실패 시 전액 소멸) → **예측 적중 시에만 유일하게 `PMC` 생성**

### 1.1 Prediction Market (`/prediction`) — `[LIVE]`
- **역할**: 플랫폼의 심장. 정답이 존재하는 미래 이슈에 대해 양쪽 균형 근거를 비교하고 자신의 판단 기준을 검증하는 메타인지 훈련장.
- **6대 카테고리 구조 (`[LIVE]`)**:
  - `경제(/prediction/economy)`: 주식, 기업 실적(`DART`/`SEC`), 거시지표(`KOSIS`/`FRED`), 디지털자산
  - `소비예측(/prediction/consume)`: 소비 트렌드·브랜드 예측
  - `스포츠(/prediction/sports)`: 축구·야구·농구·e스포츠 *(※ 법무 가이드라인에 따라 대외 피칭·전면 노출 수위 조절, `04_LEGAL` 참조)*
  - `엔터테인먼트(/prediction/entertainment)`: 영화(`KOBIS`), 방송, 음악, 시상식
  - `정치/정책(/prediction/politics)`: 정책 변화·제도 이슈 *(※ 공직선거 관련 사행성·선거법 리스크 관리)*
  - `시민 제안(/prediction/user-suggestions)`: 유저 직접 제안·AI 추천 주제
- **핵심 UX 원칙 (`[LIVE]` + `[NEXT]`)**:
  - **양쪽 균형 브리핑 의무 (`[LIVE]`)**: 한쪽 편향 없이 찬반 근거와 데이터를 함께 제공.
  - **공식 오라클 정산 (`[LIVE]`)**: AI 파이프라인(`/api/cron/feed-ingest`, `prediction-pipeline`, `prediction-settle`) 및 공인 데이터 소스 근거 기반 정산. 주관적 투표 정산 금지.
  - **사행성 용어 금지 (`[LIVE]` 원칙)**: UI에서 `베팅`, `배당`, `판돈` 대신 `예측 참여`, `예상 리워드`, `총 참여 PMP` 사용.
  - **메타인지 엔진 (`[LIVE]` 백엔드 90% 구현 / `[NEXT]` 성적표 UI)**: `collective-intelligence-engine.ts`·`prediction-learning-stats.service.ts`·`decision_telemetry`를 통해 Brier Score, Calibration Gap(과신/과소신뢰), 숙고 시간·브리핑 열람 효과가 이미 수집·계산되며 `/ranking` 배지에 반영 중. 유저가 예측 게임을 자연스럽게 즐기며 데이터가 누적되었을 때 마이페이지(`/dashboard`)에서 체감할 **메타인지 성적표 UI**로 확장 예정 (`07_RED_TEAM` RT-02 참조).

### 1.2 Challenge (`/challenge`) — `[LIVE · 킬링 콘텐츠 리디자인 NEXT]`
- **전략적 위상 (ADR-002)**: 단순 공적 예측을 넘어 지인·커뮤니티 간 10~30초 만에 대결을 만들고 SNS/단톡방으로 바이럴되는 **PosMul 핵심 킬링 콘텐츠(Killing Content)**.
- **현재 구현 상태 (`[LIVE]`)**:
  - 단독/꼬리내기(`linked_game_id`) 개설, 6대 일상 프리셋, `PMP` 에스크로 차감·합의 정산·이의제기 전액 환불 RPC 완비.
- **필수 다듬기 과제 (`[NEXT]` 최우선)**:
  - 현재 UI에 잔존한 사행성 워딩(*"판돈"*, *"뺏어오기"*, *"3% 호스트 수수료"*)을 전면 제거.
  - 유저 간 PMP 쟁탈·수수료 수취 대신 **"예측 정확도 명예 대결 / 챌린지 승리 배지 / 공익 풀 기여형 대결"** 구조로 리디자인하여 바이럴 재미는 극대화하되 법적 방패는 완벽히 유지 (`04_LEGAL`, `07_RED_TEAM` RT-03 참조).

### 1.3 Live 실시간 매치룸 (`/live`) — `[LIVE]`
- 빅매치·경제 지표 발표 등 실시간 이벤트 순간에 모여 응원·토론하며 즉시 예측에 참여하는 라이브 공간.

---

## 2. 유입 · 트래픽 · 재원 도메인 (`PMP` 단일 입구)

### 2.1 Forum (`/forum`) — `[LIVE]`
- **역할**: 체류시간과 트래픽을 만들고, 예측 실패(`PMP` 소멸) 유저에게 재도전 동력(`PMP`)을 공급하는 광장.
- **세부 기능**:
  - **AI 뉴스룸 (`/forum/news`)**: 전남·광주(5개구 실험실), AI·테크, 경제·정책, 스포츠 + 트랙 B 공공기관 1차 보도자료 RSS + 뉴스 이해도 퀴즈(`+PMP`).
  - **Budget (`/forum/budget`)**: 국가·지역 예산 및 재정 이슈 분해·감시 공론장.
  - **Agora (`/forum/agora`)**: 브레인스토밍(`50`), 토론(`30`), 질문(`20`), 댓글(`10`), 추천 수령(`+20`), 개념글 승격(추천 3+ 시 `+100 PMP`).
- **통제 규칙 (`[LIVE]`)**: KST 자정 기준 **일일 총 상한 `1,000 PMP`**, 자추·중복 추천 DB 레벨 차단(`grant_forum_pmp_capped`).

### 2.2 Consume (`/consume`) — `[LIVE: Major] / [NEXT: 스폰서 예측·예측형 설문] / [VISION: Minor·Cloud]`
- **Major League (`/consume/major-league`) `[LIVE]`**:
  - **트랙 A (일반 네트워크 광고 — `PMP 무료 자판기`)**: 예측 실패로 `PMP`가 소진된 유저가 무료로 참여권을 보충하는 보조 Faucet 역할(주력 현금 엔진 아님).
  - **트랙 B (주력 현금 엔진 — `[NEXT]` 스폰서 예측 & 예측형 설문 3-in-1)**:
    - **`TimeConsume` 스폰서 예측(착한 앞광고)**: 기업 신제품 광고 상단에 **`[스폰서 · 기부 후원 예측]`** 배지를 당당히 표기하고, 유저가 광고를 보며 **유튜브 공개 조회수 달성 여부·대중 선호 1위 기능** 등을 예측(공정위 뒷광고 이슈 0%, 유저 반감 0%).
    - **예측형 설문(Predictive Survey)**: 지루한 단순 설문이 아니라 `균형 브리핑 → 내 의견 1문항 → 대중 반응 예측 1문항` 포맷으로 묶어 체리피커를 차단하고 **흥행 예측 + 숙의 전/후 설득 효과(Persuasion Lift) + K-물품 기부 증빙**을 200~300만 원 라이트 파일럿 패키지로 제공.
- **Minor League & Cloud Funding (`[VISION]` Phase 3 잠금)**: 현재 API(`403 PHASE_3_LOCKED`) 및 UI 모두 잠금 상태 유지.

---

## 3. 결실 도메인: Donation & Ranking (2단계 가치 배분 훈련)

### 3.1 Donation (`/donation`) — `[LIVE: Phase 1] / [VISION: Phase 2]`
- **역할**: 예측으로 얻은 `PMC`(법인 공익 예산 집행 지정권)를 행사하여 투명하고 즐거운 기부 의사결정을 훈련.
- **Phase 1 가동 중 (`[LIVE]`)**:
  - **K-물품 직접기부 & 위시리스트 (`/donation/direct`, `/donation/direct/wishlist`)**: 국내 제조사 실물 제품(가전·신발·식품 등)을 검증된 복지시설에 직배송(국내 경제 승수효과). 실제 `pmc_balance` 차감 + 원장 기록 완료.
  - **마일스톤 검증 NGO 기관기부 (`/donation/institute`)**: 3단계(30% → 40% → 30%) 분할 집행 및 영수증·현장 검증 모델.
- **Phase 2 확장 (`[VISION]` 서버 API 잠금 중)**:
  - **오피니언 리더 팔로잉 기부 (`/donation/opinion-leader`)**: 유동적 민주주의(Liquid Democracy) 위임형 기부.
  - **미래꿈기부 (콩도르세·보르다 투표)**: 정답이 없는 다수의 꿈 프로젝트에 사회선택 투표제(`analyzeSocialChoiceAggregation` 이미 구현·테스트 완료) 적용.

### 3.2 Ranking (`/ranking`) & Other (`/other`) — `[LIVE]`
- **Ranking (`/ranking`) `[LIVE]`**: 5대 카테고리(`예측 명사수`, `종합`, `공론`, `소비`, `나눔`) × 전국·시도·시군구·읍면동 풀뿌리 랭킹.
- **Other (`/other`) `[LIVE]`**:
  - **Accounting & Tax (`/other/tax`)**: `PMP`/`PMC` 전체 거래 원장 및 투명 명세서 조회.
  - *(※ `/other/gift-aid` 개인 세액공제 기능은 `v2026.12`에서 영구 삭제 완료, ADR-001)*
  - **Support & Settings**: 고객지원 및 계정 설정.

---

## 4. 확장 버티컬 & 세계관 (에코시스템 자산)

| 영역 | 상태 | 역할 및 PosMul 본체와의 관계 |
| :--- | :---: | :--- |
| **Housing-Pro (`apps/housing-pro`)** | **`[LIVE]`** | 1호 전문직 수험·실무 버티컬(주택관리사 69단원 O2O, 종이책 AI 스캔, 망각곡선 O/X, 소장 Pro). `@posmul/auth-economy-sdk` SSO 연동(일일 상한 `300 PMP`) + 독립 캐시카우. **`Pro View`(업무 화면) 비침범 원칙 하에 자발적 Opt-in 실태조사(업계 벤치마크 리포트 맞교환)**로 고단가 B2B 리서치 재원 공급 가능. |
| **Healing Room & Friends 7인** | **`[LIVE]`** | 아이소메트릭 미니룸·비상업 AI 창작 아틀리에(`/healing-room`) 및 캐릭터 도감(`/characters`). 리텐션·세계관 보조 자산. |
| **Game Vertical (`game.posmul.com`)** | **`[VISION]`** | 삼국지 육각 타일 SLG × 기부 성채 공성전 × PosMul 예측 연동(`vertical_game` 격리). Phase 1 이후 확장 예정. |

---

## 5. 전역 네비게이션 및 리텐션 전략

- **전역 네비게이션 (`ThreeRowNavbar`) `[LIVE · 유지 확정, ADR-003]`**:
  - 1단 핵심 도메인(`예측 · 기부 · 포럼` + `기타` 드롭다운) → 2단 카테고리 → 3단 서브카테고리 구조 유지.
  - `other` 영역에서 삭제된 `Gift Aid` 항목만 정리 완료.
- **그로스·리텐션 포트폴리오 (`posmul-growth` 참모)**:
  - 경제 헌법(`PMP` 입구 단일화, `PMC` 유일 생성, 재원 한도)을 절대 침해하지 않는 선에서, **바쁜 전문가용 30초 모닝 브리핑 원탭 예측**, **프라임 웨이브(피크타임 집중 풀)**, **얼리버드·Brier 랭킹** 등을 실험·가지치기(Pruning)하며 운영.
