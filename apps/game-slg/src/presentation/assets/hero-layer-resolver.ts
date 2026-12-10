import type { GeneralEntity } from "@/domain/entities/game-models";

export interface HeroParallaxLayerSpec {
  readonly code: string;
  readonly bgUrl: string;
  readonly subjectUrl: string;
  readonly fxTone: "FIRE" | "GOLD" | "THUNDER" | "JADE";
  readonly source: "GOOGLE_FLOW_NANO_BANANA_3";
  readonly label: string;
}

/**
 * Google Flow Nano Banana 3 네이티브 레이어 분리(추출/삭제) 완료 무장 레지스트리
 * - 등록되지 않은 무장이나 파일 로드 실패 시 기존 키아트/3D 시네마틱으로 100% 무중단 자동 폴백
 */
const HERO_PARALLAX_LAYERS: Readonly<Record<string, HeroParallaxLayerSpec>> = {
  ZHOU_YU: {
    code: "ZHOU_YU",
    bgUrl: "/assets/layers/heroes/ZHOU_YU_BG.webp?v=1",
    subjectUrl: "/assets/layers/heroes/ZHOU_YU_SUBJECT.webp?v=1",
    fxTone: "FIRE",
    source: "GOOGLE_FLOW_NANO_BANANA_3",
    label: "Flow 4층 레이어 · 적벽 화공 Live",
  },
};

/** Gemini API `svg_layering` 쿼터 세이프 샘플 및 내장 AAA VG 동적 그림자 문장 */
export const VG_SHADOW_CRESTS = {
  IMPERIAL_SEAL: "/assets/layers/vg/imperial_seal_crest.svg?v=1",
  HALBERD_MUSOU: "/assets/layers/vg/halberd_musou_crest.svg?v=1",
} as const;

export function resolveHeroParallaxLayers(
  general: Pick<GeneralEntity, "code"> | null | undefined
): HeroParallaxLayerSpec | null {
  if (!general?.code) return null;
  return HERO_PARALLAX_LAYERS[general.code.toUpperCase()] ?? null;
}

export function listRegisteredParallaxHeroCodes(): ReadonlyArray<string> {
  return Object.keys(HERO_PARALLAX_LAYERS);
}
