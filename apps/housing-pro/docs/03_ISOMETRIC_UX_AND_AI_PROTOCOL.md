# [문서 3] `03_ISOMETRIC_UX_AND_AI_PROTOCOL.md` — 2.5D 아이소메트릭 & BYO-LLM 규격 (Housing-Pro 믹싱 정본 v1.0)

> **기준일**: 2026-11-30 | **렌더링 확정(1-A)**: 경량 **2.5D 아이소메트릭 SVG + Framer Motion** (본진 힐링룸 [IsometricMiniroomStage.tsx](../../../apps/posmul-web/src/app/healing-room/components/IsometricMiniroomStage.tsx)와 동일 비주얼 언어)

---

## 1. 2.5D 아이소메트릭 공간 및 렌더링 가이드

### 1.1 기술 선택 근거 (SVG + Framer Motion)
- 본진 `posmul.com` 힐링룸이 이미 SVG 기반 2.5D 아이소메트릭 미니룸으로 구현되어 있으므로, `pro.posmul.com`의 마당(정원)과 스터디룸도 동일한 감성 톤·팔레트·캐릭터 언어로 연결합니다.
- 추가 WebGL 번들 없이 모바일 440px 및 데스크톱 와이드 뷰 모두에서 선명한 벡터 렌더링, 즉각적인 타일 터치·키보드 접근성, Framer Motion 스프링 수확 애니메이션을 구현합니다.
- 모든 렌더링 컴포넌트는 UI 레이어(`src/components/garden/`, `src/components/study-room/`)에 격리하고 단일 파일 **500줄 이하**를 엄수합니다.

### 1.2 정원(홈) 3단 깊이감 레이어링 규칙 (`IsometricGardenStage.tsx`)
- **`Layer 0` (Sky & Atmosphere):** 실제 로컬 시각(새벽 04~07 / 아침 07~11 / 오후 11~17 / 노을 17~20 / 밤 20~04)에 따라 하늘 그라데이션·해/달·반짝이는 별이 자동 반응.
- **`Layer 1` (Background / 원경):** 부드러운 언덕 실루엣, 동시간대 집중 중인 이웃 오두막의 반짝이는 창문 불빛, **내 힐링룸 오두막**(클릭 시 `NEXT_PUBLIC_POSMUL_WEB_URL/healing-room` 포털 이동).
- **`Layer 2` (Midground / 중경):** **큰 나무(거목)** 4단계 진화 렌더링:
  - Stage 1 (씨앗~새싹) → Stage 2 (어린 묘목) → Stage 3 (풍성한 과수) → Stage 4 (거목·세계수).
  - 학습 상태 반영: 완료 시 가지 확장, 목표 달성 시 과일 생성, 초과 달성/고급 거름 시 **황금빛 발광 오라**, 전날 미완료 이월 시 잎 처짐 + **물방울(가뭄)** 표시.
  - 나무 아래 **우체통(PMP & 본진 예측 알림)** + 포스멀 프렌즈 정원 도우미 마스코트 배치.
- **`Layer 3` (Foreground / 근경):** **3×3(확장 4×4) 아이소메트릭 마름모 타일 밭**.
  - 타일 유형 시각화: 일반 작물(사과/포도/해바라기/라벤더), **잡초 타일**(취약 `★`/`X` 및 망각곡선 도래 단원), 전날 이월 타일.
  - 빙고 라인(가로·세로·대각선) 완성 시 황금빛 물뿌리개 궤적 & 1.5배 보너스 배지, 9칸 전체 수확 시 풍년 축제 파티클.

### 1.3 스터디룸 렌더링 규칙 (`IsometricStudyRoomStage.tsx`)
- 타이머 시작과 동시에 2.5D 아이소메트릭 스터디룸 진입 (룸 테마: 같은 나무 숲속 서재 / 심야 스탠드실 / 캠프파이어 벼락치기 / 조용한 온실 / 나만의 서재).
- 중앙에 **내 캐릭터 + 진화하는 책상 + 스탠드 조명**, 주변 좌석에 Supabase Realtime Presence로 연결된 동시간대 이웃 캐릭터 렌더링(최대 12석 표시 + 전체 인원 카운터).
- 비경쟁·비언어 인터랙션:
  - 랭킹/채팅 완전 배제 → *"지금 함께 깨어 있는 이웃 N명"* 표기.
  - 휴식 모드 시 이웃 클릭 → **반딧불이 보내기** 애니메이션.
  - 집중 종료 시 **이슬 방명록(나무 푯말)** 한 줄 남기기 (다음 날 아침 04:00 논리 일자 기준 자동 초기화) + **소크라테스식 1문장 회고(고급 거름)** 팝업.

---

## 2. BYO-LLM 연동 프로토콜 (`protocolVersion: "1.0"`)

### 2.1 핵심 원칙
- 모든 외부 LLM 응답은 엄격한 버전 관리(`protocolVersion: "1.0"`)와 **Zod 스키마 검증**(`src/domain/ai-gardener/protocol.ts`)을 거칩니다.
- Markdown 코드블록(`` ```json ... ``` ``)이 감싸져 있어도 자동 추출하며, 스키마 검증 실패 시 **어느 필드가 잘못되었는지 명시한 재요청 프롬프트**를 원클릭 복사할 수 있게 제공합니다.
- 액션 실행 로직은 순수 Application 유스케이스로 분리하여, Phase 4에서 MCP Server Tool / REST Webhook 어댑터만 얹으면 즉시 자동화되도록 설계합니다.

### 2.2 표준 4대 액션 타입
1. `IMPORT_TOC_SCHEDULE`: 스캔/텍스트 목차를 `SeedProject` + `StudyUnit[]` + 추천 일일 3×3 밭 배치로 변환.
2. `SYNC_DAILY_PROGRESS`: 자연어 학습 보고를 완료/이월/초과달성/`O·★·X` 취약 마킹 + 선택적 회고로 변환.
3. `SAVE_FRUIT_REFLECTION`: 타이머 종료 직후 정원사 AI와 나눈 1문장 사유를 `FruitMemory`(고급 거름)로 저장.
4. `REBALANCE_DAILY_FIELD`: 전날 이월 및 망각곡선 잡초를 반영해 오늘의 3×3 밭 슬롯을 재배치.

### 2.3 표준 페이로드 예시 (`SYNC_DAILY_PROGRESS`)
```json
{
  "protocolVersion": "1.0",
  "action": "SYNC_DAILY_PROGRESS",
  "timestamp": "2026-11-30T22:40:00+09:00",
  "payload": {
    "completedUnitIds": ["unit_101", "unit_102"],
    "carryoverUnitIds": ["unit_103"],
    "exceededGoal": true,
    "masteryUpdates": [
      { "unitId": "unit_102", "mark": "STAR" }
    ],
    "reflection": {
      "aiQuestion": "오늘 본 개념 중 가장 핵심이 되는 한 문장은?",
      "userAnswer": "장기수선충당금 적립 요율과 사용 절차를 구분해서 암기해야 한다.",
      "tags": ["핵심정리", "회독1회차"]
    },
    "gardenerMessage": "오늘 밤 2단원까지 끝내서 황금 사과가 열렸어! 3단원은 내일 1번 칸에 부드럽게 옮겨둘게."
  }
}
```
