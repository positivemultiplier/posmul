"use server";

import { resolveAuthenticatedUser } from "@/lib/auth-provision";
import type { DeskStageFilter } from "@/domain/desk/desk-types";
import { buildDeskMriReport, type DeskMriReport } from "@/domain/stats/desk-mri-policy";
import { loadDeskMriFromDb } from "@/lib/study-mri-loader";

export interface FetchDeskMriResult {
  success: boolean;
  report: DeskMriReport;
  error?: string;
}

/**
 * 본인 인증 기반으로 태블릿 스터디 데스크 「내 학습 MRI」 6대 시각화 데이터를 조회합니다.
 */
export async function fetchDeskMriAction(
  stage: DeskStageFilter = "2차"
): Promise<FetchDeskMriResult> {
  try {
    const user = await resolveAuthenticatedUser();
    const safeStage: DeskStageFilter =
      stage === "1차" || stage === "ALL" ? stage : "2차";
    const report = await loadDeskMriFromDb({
      userId: user?.id ?? null,
      stage: safeStage,
    });
    return { success: true, report };
  } catch (err) {
    return {
      success: false,
      report: buildDeskMriReport({
        isAuthenticated: false,
        stage: "2차",
        totalCatalogCount: 0,
        events: [],
        chapters: [],
      }),
      error: err instanceof Error ? err.message : "학습 MRI 데이터를 불러오지 못했습니다.",
    };
  }
}
