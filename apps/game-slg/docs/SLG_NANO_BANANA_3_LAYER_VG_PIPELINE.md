# 🎨 Nano Banana 3 레이어 분리 & VG(`svg_layering`) 그림자 파이프라인 보고서

> **수신**: 아트·시네마틱·UX 팀장 (`slg-art-ux-lead`), Flow 미디어 오퍼레이터 (`slg-media-flow-ops`)  
> **작성일**: 2026-12-10  
> **적용 대상**: `game.posmul.com` (`apps/game-slg`) — 보급형 스마트폰 60fps A안 2.5D AAA 엔진  
> **핵심 원칙**: **Google Flow 메인 양산(0크레딧 구독 활용) + Gemini API `svg_layering` 경량 샘플 검증 + 중간 정지/쿼터 소진 시 100% 무중단 폴백**

---

## 1. Google Nano Banana 3 공식 업데이트 핵심 스펙

### 1-1. Google Flow 네이티브 레이어 분리 (Layer Decomposition)
- **3~6개 풀-캔버스 RGBA 레이어 분해**: 평면 이미지를 `배경(BG)` · `중경(Mid)` · `전경 오브젝트(Subject)` · `이펙트/텍스트(FX)`로 자동 분리.
- **스마트 인페인팅(In-filling)**: 전경 무장·성채를 떼어낼 때 뒤쪽 가려진 배경(하늘·성벽·전장)을 AI가 자연스럽게 복원 → **2.5D 패럴랙스(Parallax) 이동 시 빈 구멍 0%**.
- **네이티브 투명 배경(RGBA)**: 흰 배경을 코드(BFS)로 억지 누끼 딸 때 생기는 깃발·지붕·나뭇잎 알파 톱니 제거.
- **직접 편집(Tap-to-Isolate)**: Flow UI에서 오브젝트 클릭 격리, 위치/크기/HEX 색상 정밀 수정 및 장면 반응형(Scene-Aware) 그림자·반사 유지.

### 1-2. Gemini API `svg_layering` (하이브리드 VG 벡터 + 동적 그림자)
- **엔드포인트 & 모델**: `v1beta` (`locations/global`), 모델 `"gemini-nano-banana-3"`.
- **필수 파라미터**:
  ```json
  {
    "generationConfig": {
      "responseModalities": ["TEXT", "IMAGE"],
      "imageConfig": { "task": "svg_layering", "imageSize": "1K" },
      "thinkingConfig": { "thinkingLevel": "MEDIUM" }
    }
  }
  ```
- **출력 구조**: 자체 완결형 `image/svg+xml` (+ 합성 PNG 프리뷰)
  - 시맨틱 `<g>` 오브젝트 그룹 + 라이브 편집 가능 `<text>` 노드 + 복잡한 회화 질감용 내장 base64 래스터 플레이트(≤ 2K) + **장면 조명 인지형 동적 그림자(Drop/Contact Shadow)**.
- **제약 사항**: 단일 턴(`single-turn`)만 지원, 멀티턴 미지원, 클라이언트 타임아웃 ≥ 300초 권장, 유료 API 쿼터 소모.

---

## 2. PosMul SLG 4대 적용 아키텍처 & 60fps 가드레일

| 적용 영역 | 제작 수단 | 런타임 출력 포맷 | 보급형 폰 60fps 가드레일 |
|---|---|---|---|
| **1. 월드맵 2.5D 태양광 실루엣 그림자** | 본체 RGBA + 실루엣 투영 그림자 텍스처 (`shadow-baker` / Flow 그림자 패스) | 경량 512px 알파 실루엣 텍스처 | 런타임 SVG 필터 0%, PixiJS `layerShadows` 단일 배치로 **`DAY / DUSK / NIGHT` 태양각(`skew.x`·`scale.y`·`tint`) 실시간 변형** |
| **2. 무장 2.5D Live 패럴랙스 (동태 스킨 BM)** | **Google Flow 레이어 분리** (`bg` / `subject` / `fx` 3~4층 RGBA) | 3~4장 경량 WebP/PNG (총 ≤ 400KB) | GPU `transform3d` 전용(리플로우 0), 레이어 미보유 무장은 기존 키아트/시네마틱으로 **100% 자동 폴백** |
| **3. 전법 아이콘·성채 배지·진영 문장** | **Gemini API `svg_layering`** (쿼터 세이프 경량 샘플) + 표준 VG 템플릿 | 정적 인라인/파일 SVG (5~20KB) | HEX 진영색 실시간 치환, 쿼터 초과/오류 시 내장 AAA VG 폴백 자산 즉시 사용 |
| **4. 19/7타일 성채 부품 동적 교체** | Flow 레이어 분리 (`성곽 본체` / `성문` / `군기`) | 분리 PNG 스프라이트 | 점령 세력 변경 시 깃발 레이어 틴트만 교체, 공성 파손 시 성문 오버레이만 교체 |

---

## 3. 쿼터 세이프 & 무중단(Resumable) 실행 규격

> **대표님 지시**: *"API는 쿼터에 걸릴 수 있으니 Flow 위주로 진행하고 API는 샘플만 살짝 시도. 중간에 정지돼도 잘 굴러가도록 지정해둘 것."*

1. **체크포인트 매니페스트 (`public/assets/layers/layer-manifest.json`)**:
   - 완료된 에셋만 매니페스트에 기록되며, 앱은 **매니페스트에 등록되고 실제 파일이 로드된 경우에만** 고급 레이어(2.5D Live 패럴랙스 / VG 배지)를 활성화합니다.
2. **API 쿼터 하드 캡 (`--max-calls=2`)**:
   - [scripts/generate-vg-shadow-sample.mjs](../scripts/generate-vg-shadow-sample.mjs)는 기본 최대 2회 호출만 허용하며, 이미 생성된 파일은 자동 스킵(멱등성)하고, `429 / RESOURCE_EXHAUSTED / NOT_FOUND / 키 미설정` 발생 시 예외 크래시 없이 상태를 `checkpoint`에 저장하고 내장 VG 폴백 배지로 정상 종료합니다.
3. **제로 브레이킹 폴백**:
   - 레이어 이미지가 누락되거나 로드 실패(`onError`)해도 즉시 기존 고해상도 키아트/시네마틱으로 자동 전환되어 화면 깨짐 0%를 보장합니다.
