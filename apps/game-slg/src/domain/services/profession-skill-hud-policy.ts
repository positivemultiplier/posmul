/**
 * 6대 직업 전장 스킬 실시간 쿨타임·시전 가능 배지 SSOT (`profession-skill-hud-policy.ts`)
 * - 월드맵 퀵바("직업 시전") 알약에 시전 가능 개수(예: 2/2) 또는 최단 잔여 쿨타임(예: 35초)을 실시간 표시
 * - 순수 TypeScript 도메인 서비스
 */
import type { ProfessionFieldSkillSpec } from "./profession-field-skills";

export interface ProfessionFieldSkillHudSummary {
  readonly totalCount: number;
  readonly readyCount: number;
  readonly shortestCooldownSec: number;
  readonly hasAnyCooldown: boolean;
  readonly pillBadgeText: string | null;
  readonly remainSecById: Readonly<Record<string, number>>;
}

export function summarizeProfessionFieldSkillHud(params: {
  readonly fieldSkills: ReadonlyArray<ProfessionFieldSkillSpec>;
  readonly cooldowns: Readonly<Record<string, number>>;
  readonly nowMs: number;
}): ProfessionFieldSkillHudSummary {
  const { fieldSkills, cooldowns, nowMs } = params;
  if (fieldSkills.length === 0) {
    return {
      totalCount: 0,
      readyCount: 0,
      shortestCooldownSec: 0,
      hasAnyCooldown: false,
      pillBadgeText: null,
      remainSecById: {},
    };
  }

  const remainSecById: Record<string, number> = {};
  let readyCount = 0;
  let shortestCooldownSec = Number.POSITIVE_INFINITY;
  let hasAnyCooldown = false;

  for (const sk of fieldSkills) {
    const lastMs = cooldowns[sk.id] ?? 0;
    const remainSec =
      lastMs > 0 ? Math.max(0, Math.ceil((lastMs + sk.cooldownSec * 1000 - nowMs) / 1000)) : 0;
    remainSecById[sk.id] = remainSec;
    if (remainSec === 0) {
      readyCount += 1;
    } else {
      hasAnyCooldown = true;
      if (remainSec < shortestCooldownSec) {
        shortestCooldownSec = remainSec;
      }
    }
  }

  const normalizedShortest = Number.isFinite(shortestCooldownSec) ? shortestCooldownSec : 0;
  const pillBadgeText =
    readyCount > 0
      ? `${readyCount}/${fieldSkills.length}`
      : normalizedShortest >= 60
        ? `${Math.ceil(normalizedShortest / 60)}분`
        : `${normalizedShortest}초`;

  return {
    totalCount: fieldSkills.length,
    readyCount,
    shortestCooldownSec: normalizedShortest,
    hasAnyCooldown,
    pillBadgeText,
    remainSecById,
  };
}
