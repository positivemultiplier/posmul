import { SQUARE_DIRECTIONS } from "@/domain/value-objects/hex-coord";

export interface ProvinceBiomeTint {
  readonly color: number;
  readonly alpha: number;
  readonly label: string;
}

export interface MountainPropVariant {
  readonly flipX: boolean;
  readonly widthMult: number;
  readonly groundOffsetRatio: number;
}

const PROVINCE_BIOME_TINTS: Readonly<Record<string, ProvinceBiomeTint>> = {
  // 북방(유주): 차가운 변방 냉기·고원 서리 톤
  youzhou: { color: 0xcbd5e1, alpha: 0.13, label: "북방 고원" },
  // 서북(량주): 황토·사막 변방 톤
  liangzhou: { color: 0xd4a373, alpha: 0.15, label: "서북 황토" },
  // 관중(옹주): 고원 황토 초원 톤
  yongzhou: { color: 0xc9a26b, alpha: 0.09, label: "관중 고원" },
  // 중앙(사예·낙양): 황실 비옥 중원 황금빛 초원
  sili: { color: 0xeab308, alpha: 0.06, label: "중원 황금평야" },
  // 강남(양주): 습윤하고 짙은 녹음 수향 톤
  yangzhou: { color: 0x15803d, alpha: 0.1, label: "강남 수향" },
  // 파촉(익주): 깊은 산림 비취 녹음 톤
  yizhou: { color: 0x166534, alpha: 0.09, label: "파촉 분지" },
  // 동해(청주·서주): 온화한 연안 초원
  qingzhou: { color: 0x0f766e, alpha: 0.05, label: "동해 연안" },
  xuzhou: { color: 0x4d7c0f, alpha: 0.05, label: "회수 평야" },
};

/**
 * 10주(州) 권역 ID에 대응하는 자연 대륙 바이옴 색조 반환
 * - 기주·예주 등 표준 중원 평야는 기본 초원 텍스처를 그대로 유지(null)
 */
export function resolveProvinceBiomeTint(provinceId: string): ProvinceBiomeTint | null {
  return PROVINCE_BIOME_TINTS[provinceId.toLowerCase()] ?? null;
}

/**
 * 강물(RIVER) 타일의 4방향 중 육지(비강물)와 맞닿은 외곽 호안 변 인덱스(0..3)만 반환
 * - 인접한 강물 타일끼리의 내부 변은 제외해 바둑판 격자선을 제거하고 연속된 대하(황하·장강)로 표현
 */
export function collectRiverShorelineEdgeIndices(
  q: number,
  r: number,
  riverKeySet: ReadonlySet<string>
): ReadonlyArray<number> {
  const edges: number[] = [];
  for (let dirIdx = 0; dirIdx < SQUARE_DIRECTIONS.length; dirIdx++) {
    const d = SQUARE_DIRECTIONS[dirIdx]!;
    const nKey = `${q + d.dq},${r + d.dr}`;
    if (!riverKeySet.has(nKey)) {
      edges.push(dirIdx);
    }
  }
  return edges;
}

/**
 * 산맥(MOUNTAIN) 타일 좌표 기반 결정론적 변형(좌우 반전·스케일·수직 오프셋) 반환
 * - 단일 산맥 스프라이트의 도장(복붙) 느낌을 깨고 자연스러운 연봉 실루엣을 구성
 */
export function resolveMountainPropVariant(q: number, r: number): MountainPropVariant {
  const hash = Math.abs(q * 37 + r * 73 + q * r * 11);
  const flipX = (hash & 1) === 1;
  const scaleStep = (hash >> 1) & 3; // 0..3
  const offsetStep = (hash >> 3) & 3; // 0..3
  return {
    flipX,
    widthMult: Number((0.91 + scaleStep * 0.065).toFixed(3)),
    groundOffsetRatio: Number((0.29 + offsetStep * 0.022).toFixed(3)),
  };
}
