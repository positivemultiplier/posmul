/**
 * PosMul SLG v1 Core vs Phase 2 Feature Flags (SLG_MODULES.md Step 2)
 * - Phase 2 보류 패널(3라인 전장, 3일천하, 연무·군사, 이벤트, 구독·치장 등)을
 *   코드 삭제 없이 메인 HUD/더보기 서랍에서 숨겨 핵심 3대 기둥(진입·내성·외성 전투)에 집중합니다.
 */
export const SLG_FEATURE_FLAGS = {
  ENABLE_PHASE2_PANELS: false,
} as const;
