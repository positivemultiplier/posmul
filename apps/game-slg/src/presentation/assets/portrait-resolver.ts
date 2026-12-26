import type { GeneralEntity } from "@/domain/entities/game-models";

/**
 * AAA 현대 SLG 세미-리얼리스틱 3:4 키아트 v2 우선 매핑
 * - generals-v2/에 완성된 무장은 게임 전역(주점·부대·HUD·전투·도감·가챠)에서 자동 업그레이드 표시
 */
export const AAA_GENERAL_PORTRAITS_V2: Readonly<Record<string, string>> = {
  CAO_CAO: "/assets/generals-v2/CAO_CAO.jpg",
  LIU_BEI: "/assets/generals-v2/LIU_BEI.jpg",
  SUN_QUAN: "/assets/generals-v2/SUN_QUAN.jpg",
  GUAN_YU: "/assets/generals-v2/GUAN_YU.jpg",
  ZHAO_YUN: "/assets/generals-v2/ZHAO_YUN.jpg",
  GUO_JIA: "/assets/generals-v2/GUO_JIA.jpg",
  SUN_SHANGXIANG: "/assets/generals-v2/SUN_SHANGXIANG.jpg",
  LU_BU: "/assets/generals-v2/LU_BU.jpg",
  ZHUGE_LIANG: "/assets/generals-v2/ZHUGE_LIANG.jpg",
  ZHANG_FEI: "/assets/generals-v2/ZHANG_FEI.jpg?v=2",
  ZHOU_YU: "/assets/generals-v2/ZHOU_YU.jpg",
  SIMA_YI: "/assets/generals-v2/SIMA_YI.jpg",
  DIAO_CHAN: "/assets/generals-v2/DIAO_CHAN.jpg",
  ZHANG_JIAO: "/assets/generals-v2/ZHANG_JIAO.jpg",
  SUN_JIAN: "/assets/generals-v2/SUN_JIAN.jpg",
  YUAN_SHAO: "/assets/generals-v2/YUAN_SHAO.jpg",
  DONG_ZHUO: "/assets/generals-v2/DONG_ZHUO.jpg",
  LORD_HERO_M: "/assets/generals-v2/LORD_HERO_M.jpg",
  LORD_HERO_F: "/assets/generals-v2/LORD_HERO_F.jpg",
  ZHANG_LIAO: "/assets/generals-v2/ZHANG_LIAO.jpg",
  XIAHOU_DUN: "/assets/generals-v2/XIAHOU_DUN.jpg",
  LU_XUN: "/assets/generals-v2/LU_XUN.jpg",
  GAN_NING: "/assets/generals-v2/GAN_NING.jpg",
  HUA_TUO: "/assets/generals-v2/HUA_TUO.jpg",
  TAISHI_CI: "/assets/generals-v2/TAISHI_CI.jpg",
  HUANG_ZHONG: "/assets/generals-v2/HUANG_ZHONG.jpg",
  XU_CHU: "/assets/generals-v2/XU_CHU.jpg",
  CHEN_GONG: "/assets/generals-v2/CHEN_GONG.jpg",
  DIAN_WEI: "/assets/generals-v2/DIAN_WEI.jpg",
  CAO_REN: "/assets/generals-v2/CAO_REN.jpg",
  MA_CHAO: "/assets/generals-v2/MA_CHAO.jpg",
  GONGSUN_ZAN: "/assets/generals-v2/GONGSUN_ZAN.jpg",
};

/** 무장 대기(Idle) 심리스 루프 동태 스킨 MP4 */
export const AAA_GENERAL_MOTION_VIDEOS: Readonly<Record<string, string>> = {
  LU_BU: "/assets/generals-motion/LU_BU.mp4",
};

/**
 * 무장 화려한 등장·각성 시네마틱 클립 체인 (Start→Climax, Climax→End)
 * - 배열 순서대로 1.4x 박력 속도로 무끊김 릴레이 재생 후 최종 일러스트/대기 루프로 안착
 */
export const AAA_GENERAL_ENTRANCE_CLIPS: Readonly<Record<string, ReadonlyArray<string>>> = {
  LU_BU: [
    "/assets/generals-motion/LU_BU_PART1.mp4",
    "/assets/generals-motion/LU_BU_PART2.mp4",
  ],
  ZHANG_JIAO: [
    "/assets/generals-motion/ZHANG_JIAO_PART1.mp4",
    "/assets/generals-motion/ZHANG_JIAO_PART2.mp4",
  ],
  ZHOU_YU: ["/assets/generals-motion/ZHOU_YU_FULL.mp4"],
};

export function resolveGeneralPortraitUrl(general: Pick<GeneralEntity, "code" | "portraitUrl">): string | null {
  return AAA_GENERAL_PORTRAITS_V2[general.code] ?? general.portraitUrl ?? null;
}

export function resolveGeneralMotionVideoUrl(general: Pick<GeneralEntity, "code">): string | null {
  return AAA_GENERAL_MOTION_VIDEOS[general.code] ?? null;
}

export function resolveGeneralEntranceClips(general: Pick<GeneralEntity, "code">): ReadonlyArray<string> {
  return AAA_GENERAL_ENTRANCE_CLIPS[general.code] ?? [];
}
